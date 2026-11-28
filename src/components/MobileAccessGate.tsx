import React, { useState } from 'react';
import { ArrowRight, KeyRound, Phone, ShieldCheck } from 'lucide-react';
import type { AuthSession, StorefrontSettings } from '../types';
import {
  ApiError,
  loginAdminWithPin,
  loginCustomerWithMobile,
  setupAdminPin,
} from '../lib/apiClient';
import { normalizePhoneInput } from '../lib/catalogData';

interface MobileAccessGateProps {
  settings: StorefrontSettings;
  pinConfigured: boolean;
  notice?: string;
  initialTab?: 'customer' | 'admin';
  onAuthenticated: (session: AuthSession) => void;
  onPinConfigured: () => void;
}

export function MobileAccessGate({
  settings,
  pinConfigured,
  notice = '',
  initialTab = 'customer',
  onAuthenticated,
  onPinConfigured,
}: MobileAccessGateProps) {
  const [activeTab, setActiveTab] = useState<'customer' | 'admin'>(initialTab);
  const [isSetupMode, setIsSetupMode] = useState(!pinConfigured);

  // Customer mobile state
  const [customerPhone, setCustomerPhone] = useState('');
  const [checkingCustomer, setCheckingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState('');

  // Admin mobile + PIN state
  const [adminPhone, setAdminPhone] = useState('8722263556');
  const [adminPin, setAdminPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [submittingAdmin, setSubmittingAdmin] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminInfo, setAdminInfo] = useState('');

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomerError('');

    const normalized = normalizePhoneInput(customerPhone);
    if (!normalized) {
      setCustomerError('Enter a valid 10-digit mobile number.');
      return;
    }

    setCheckingCustomer(true);
    try {
      const session = await loginCustomerWithMobile(normalized.local10);
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiError && err.data?.isAdminMobile) {
        setAdminPhone(normalized.local10);
        setActiveTab('admin');
        setAdminInfo('Admin mobile detected. Enter your 6-digit PIN to open the Admin Panel.');
        return;
      }
      setCustomerError(
        err instanceof Error
          ? err.message
          : 'Unable to verify mobile access right now. Please try again.'
      );
    } finally {
      setCheckingCustomer(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError('');
    setAdminInfo('');

    const normalized = normalizePhoneInput(adminPhone);
    if (!normalized) {
      setAdminError('Enter a valid 10-digit admin mobile number.');
      return;
    }

    const cleanedPin = adminPin.replace(/\D/g, '');
    if (cleanedPin.length !== 6) {
      setAdminError('Enter your 6-digit Admin PIN.');
      return;
    }

    if (isSetupMode) {
      if (confirmPin.replace(/\D/g, '') !== cleanedPin) {
        setAdminError('PIN confirmation does not match. Please re-enter both fields.');
        return;
      }
    }

    setSubmittingAdmin(true);
    try {
      const session = isSetupMode
        ? await setupAdminPin(normalized.local10, cleanedPin)
        : await loginAdminWithPin(normalized.local10, cleanedPin);

      if (isSetupMode) {
        onPinConfigured();
        setIsSetupMode(false);
      }
      setAdminPin('');
      setConfirmPin('');
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiError && err.data?.needsSetup) {
        setIsSetupMode(true);
        setAdminInfo('Set your 6-digit Admin PIN below to activate PIN login.');
        return;
      }
      setAdminError(
        err instanceof Error ? err.message : 'Invalid admin mobile number or PIN.'
      );
    } finally {
      setSubmittingAdmin(false);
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

        {notice && (
          <p className="mt-5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 leading-relaxed">
            {notice}
          </p>
        )}

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mt-6">
          <button
            type="button"
            onClick={() => {
              setActiveTab('customer');
              setAdminError('');
              setAdminInfo('');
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
            Admin Login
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
          <form onSubmit={handleAdminSubmit} className="mt-6 space-y-4">
            {isSetupMode && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                <p className="font-semibold text-slate-900">First-Time Admin PIN Setup</p>
                <p className="mt-0.5">
                  Set your 6-digit Admin PIN once to lock access to the Admin Panel.
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-mobile-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Admin Mobile Number
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-mobile-input"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={adminPhone}
                  onChange={(e) => {
                    setAdminPhone(e.target.value);
                    if (adminError) setAdminError('');
                  }}
                  placeholder="Enter 10-digit admin mobile"
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20 focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                {isSetupMode ? 'Create 6-Digit Admin PIN' : '6-Digit Admin PIN'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  required
                  value={adminPin}
                  onChange={(e) => {
                    setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (adminError) setAdminError('');
                  }}
                  placeholder="••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tracking-[0.25em] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20 focus:border-[#0F4C81]"
                />
              </div>
            </div>

            {isSetupMode && (
              <div>
                <label
                  htmlFor="admin-pin-confirm-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Confirm 6-Digit Admin PIN
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-pin-confirm-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (adminError) setAdminError('');
                    }}
                    placeholder="••••••"
                    className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tracking-[0.25em] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/20 focus:border-[#0F4C81]"
                  />
                </div>
              </div>
            )}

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
              disabled={submittingAdmin}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>
                {submittingAdmin
                  ? isSetupMode
                    ? 'Saving Admin PIN...'
                    : 'Signing In...'
                  : isSetupMode
                    ? 'Set PIN & Open Admin Panel'
                    : 'Sign In to Admin Panel'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
