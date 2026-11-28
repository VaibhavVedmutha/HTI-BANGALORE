import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Phone, ShieldCheck } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import type { StorefrontSettings } from '../types';
import { normalizePhoneInput } from '../lib/catalogData';
import {
  ADMIN_MOBILE_DIGITS,
  ADMIN_MOBILE_E164,
  ADMIN_MOBILE_LOCAL,
  clearRecaptcha,
  sendPhoneOtp,
  signInWithGoogle,
} from '../lib/firebase';
import { checkCustomerMobilePermitted } from '../lib/firestoreService';

export interface PermittedCustomerSession {
  local10: string;
  digits: string;
  e164: string;
  phoneHash: string;
}

interface MobileAccessGateProps {
  settings: StorefrontSettings;
  initialTab?: 'customer' | 'admin';
  onCustomerGranted: (session: PermittedCustomerSession) => void;
  onAdminAuthenticated: () => void;
}

export function MobileAccessGate({
  settings,
  initialTab = 'customer',
  onCustomerGranted,
  onAdminAuthenticated,
}: MobileAccessGateProps) {
  const [activeTab, setActiveTab] = useState<'customer' | 'admin'>(initialTab);

  // Customer mobile access state
  const [customerPhone, setCustomerPhone] = useState('');
  const [checkingCustomer, setCheckingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState('');

  // Admin mobile + OTP state
  const [adminPhone, setAdminPhone] = useState(ADMIN_MOBILE_LOCAL);
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminInfo, setAdminInfo] = useState('');

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, []);

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomerError('');

    const normalized = normalizePhoneInput(customerPhone);
    if (!normalized) {
      setCustomerError('Enter a valid 10-digit mobile number.');
      return;
    }

    // If admin enters admin mobile on customer tab, route cleanly to Admin OTP tab
    if (normalized.digits === ADMIN_MOBILE_DIGITS) {
      setAdminPhone(ADMIN_MOBILE_LOCAL);
      setActiveTab('admin');
      setAdminInfo('Admin mobile detected. Verify with OTP to open the Admin Panel.');
      return;
    }

    setCheckingCustomer(true);
    try {
      const result = await checkCustomerMobilePermitted(customerPhone);
      if (result.permitted) {
        onCustomerGranted({
          local10: result.local10,
          digits: result.digits,
          e164: result.e164,
          phoneHash: result.phoneHash,
        });
      } else {
        setCustomerError(
          `Mobile number ${normalized.local10} is not permitted. Please contact ${settings.shopName}, ${settings.location} (Mob: ${settings.contactPhone}) to authorize your mobile number.`
        );
      }
    } catch {
      setCustomerError('Unable to verify mobile access right now. Please try again.');
    } finally {
      setCheckingCustomer(false);
    }
  };

  const handleSendAdminOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    setAdminInfo('');

    const normalized = normalizePhoneInput(adminPhone);
    if (!normalized || normalized.digits !== ADMIN_MOBILE_DIGITS) {
      setAdminError(`Only the authorized admin mobile (${ADMIN_MOBILE_LOCAL}) can sign into the Admin Panel.`);
      return;
    }

    setSendingOtp(true);
    try {
      const result = await sendPhoneOtp(ADMIN_MOBILE_E164, 'hti-admin-recaptcha');
      setConfirmationResult(result);
      setAdminInfo(`OTP sent to +91 ${ADMIN_MOBILE_LOCAL}. Enter the 6-digit code below.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (
        message.includes('auth/operation-not-allowed') ||
        message.includes('auth/billing-not-enabled') ||
        message.includes('auth/configuration-not-found')
      ) {
        setAdminError(
          'Firebase Phone OTP provider is not enabled yet in your Firebase Console (Authentication → Sign-in method → Phone). Enable Phone Auth there, or use Owner Google Sign-In below.'
        );
      } else if (message.includes('auth/too-many-requests')) {
        setAdminError('Too many OTP requests. Wait a moment or use Owner Google Sign-In.');
      } else {
        setAdminError(`Could not send OTP: ${message}`);
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyAdminOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setAdminError('');

    const cleanedOtp = otpCode.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setAdminError('Enter the 6-digit OTP sent to your mobile.');
      return;
    }

    setVerifyingOtp(true);
    try {
      await confirmationResult.confirm(cleanedOtp);
      onAdminAuthenticated();
    } catch {
      setAdminError('Invalid or expired OTP code. Please try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleGoogleFallback = async () => {
    setAdminError('');
    try {
      await signInWithGoogle();
      onAdminAuthenticated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed')) {
        setAdminError('Google sign-in failed. Please try again.');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <div className="text-center pb-6 border-b border-slate-200">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {settings.shopName}
          </h1>
          <p className="text-xs text-slate-500 mt-1.5 font-mono">
            {settings.location} · Mob: {settings.contactPhone}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mt-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('customer');
              setAdminError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'customer'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer Access
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('admin');
              setCustomerError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              activeTab === 'admin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin OTP Login
          </button>
        </div>

        {activeTab === 'customer' ? (
          <form onSubmit={handleCustomerSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="customer-mobile-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Permitted Customer Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="customer-mobile-input"
                  type="tel"
                  inputMode="numeric"
                  autoFocus
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    if (customerError) setCustomerError('');
                  }}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20 focus:border-[#0F4C81]"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Access is granted only to mobile numbers permitted in the Admin Panel.
              </p>
            </div>

            {customerError && (
              <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 leading-relaxed">
                {customerError}
              </p>
            )}

            <button
              type="submit"
              disabled={checkingCustomer}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{checkingCustomer ? 'Checking Access...' : 'Enter Wholesale Catalog'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            {!confirmationResult ? (
              <form onSubmit={handleSendAdminOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-mobile-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Admin Mobile Number (+91)
                  </label>
                  <div className="relative">
                    <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-mobile-input"
                      type="tel"
                      inputMode="numeric"
                      value={adminPhone}
                      onChange={(e) => {
                        setAdminPhone(e.target.value);
                        if (adminError) setAdminError('');
                      }}
                      placeholder={ADMIN_MOBILE_LOCAL}
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                {adminInfo && (
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    {adminInfo}
                  </p>
                )}

                {adminError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 leading-relaxed">
                    {adminError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={sendingOtp}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <span>{sendingOtp ? 'Sending OTP...' : 'Send Admin OTP'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyAdminOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-otp-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Enter 6-Digit OTP
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-otp-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoFocus
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value);
                        if (adminError) setAdminError('');
                      }}
                      placeholder="123456"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20 focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                {adminInfo && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {adminInfo}
                  </p>
                )}

                {adminError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 leading-relaxed">
                    {adminError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmationResult(null);
                      setOtpCode('');
                      setAdminError('');
                    }}
                    className="px-3.5 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={verifyingOtp}
                    className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {verifyingOtp ? 'Verifying...' : 'Verify OTP & Open Admin'}
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-slate-200 text-center">
              <button
                type="button"
                onClick={handleGoogleFallback}
                className="text-xs font-medium text-slate-600 hover:text-[#0F4C81] transition-colors cursor-pointer"
              >
                Or sign in as Owner with Google
              </button>
            </div>
          </div>
        )}

        <div id="hti-admin-recaptcha" />
      </div>
    </div>
  );
}
