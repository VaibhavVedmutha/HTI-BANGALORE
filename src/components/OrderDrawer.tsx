import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CartItem, StorefrontSettings } from '../types';
import { formatCurrency } from '../lib/catalogData';
import { signInWithGoogle } from '../lib/firebase';
import { submitWholesaleOrder } from '../lib/firestoreService';
import { ProductImage } from './ProductImage';

interface OrderDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: StorefrontSettings;
  user: User | null;
  customerMobile?: string;
  isLiveCatalog: boolean;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
}

export function OrderDrawer({
  open,
  onClose,
  items,
  settings,
  user,
  customerMobile,
  isLiveCatalog,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: OrderDrawerProps) {
  const [firmName, setFirmName] = useState('');
  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState(customerMobile || user?.phoneNumber || '');
  const [city, setCity] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    totalPieces: number;
    totalAmount: number;
    firmName: string;
  } | null>(null);

  useEffect(() => {
    if (customerMobile && !phone) {
      setPhone(customerMobile);
    }
  }, [customerMobile, phone]);

  if (!open) return null;

  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = items.reduce(
    (sum, item) => sum + item.quantity * item.product.wholesalePrice,
    0
  );

  const buildOrderSummaryText = () => {
    const lines = [
      `*${settings.shopName} — Wholesale Order Sheet*`,
      firmName ? `Firm: ${firmName}` : null,
      buyerName ? `Contact: ${buyerName}` : null,
      phone ? `Phone: ${phone}` : null,
      city ? `City: ${city}` : null,
      gstNumber ? `GST: ${gstNumber}` : null,
      '--------------------------------',
      ...items.map(
        (item, idx) =>
          `${idx + 1}. ${item.product.name} (${item.product.sku}) — ${item.quantity} pcs @ ${formatCurrency(item.product.wholesalePrice, settings.currencySymbol)} = ${formatCurrency(item.quantity * item.product.wholesalePrice, settings.currencySymbol)}`
      ),
      '--------------------------------',
      `Total Quantity: ${totalPieces} pcs`,
      `Estimated Wholesale Value: ${formatCurrency(totalAmount, settings.currencySymbol)}`,
      notes ? `Notes: ${notes}` : null,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildOrderSummaryText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Unable to copy to clipboard in this browser.');
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (items.length === 0) {
      setError('Add at least one SKU to your order sheet.');
      return;
    }
    if (!firmName.trim() || !buyerName.trim() || phone.trim().length < 6 || !city.trim()) {
      setError('Please enter Firm Name, Buyer Name, valid Phone number, and City.');
      return;
    }

    setSubmitting(true);
    try {
      let activeUser = user;
      if (!activeUser) {
        activeUser = await signInWithGoogle();
      }
      if (!activeUser) {
        setError('Sign-in is required to submit an order directly to the portal.');
        setSubmitting(false);
        return;
      }

      if (!isLiveCatalog) {
        setError(
          'Catalog is in preview mode until the store admin initializes live inventory. Use Copy Summary to share via WhatsApp.'
        );
        setSubmitting(false);
        return;
      }

      const result = await submitWholesaleOrder({
        buyerUid: activeUser.uid,
        buyerEmail: activeUser.email ?? '',
        firmName: firmName.trim(),
        buyerName: buyerName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        gstNumber: gstNumber.trim(),
        notes: notes.trim(),
        items,
      });

      setConfirmedOrder({
        orderNumber: result.orderNumber,
        totalPieces,
        totalAmount,
        firmName: firmName.trim(),
      });
      onClearCart();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Order submission failed.';
      setError(msg.includes('popup-closed') ? 'Sign-in cancelled.' : 'Could not submit order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Wholesale Order Sheet"
    >
      <div className="w-full max-w-xl bg-white h-full flex flex-col border-l border-slate-200">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Wholesale Order Sheet</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {items.length} SKUs · {totalPieces} pieces selected
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Close order sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {confirmedOrder ? (
            <div className="py-10 text-center space-y-5">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-mono text-emerald-700 font-semibold">
                  Order #{confirmedOrder.orderNumber} Confirmed
                </p>
                <h3 className="text-xl font-bold text-slate-900 mt-1">
                  Order Received by {settings.shopName}
                </h3>
                <p className="text-sm text-slate-600 mt-2 max-w-sm mx-auto leading-relaxed">
                  Prepared for {confirmedOrder.firmName}. Our dispatch team will confirm transport bilty and final lot allocation shortly.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 max-w-sm mx-auto text-left space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Order Reference</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {confirmedOrder.orderNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Quantity</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {confirmedOrder.totalPieces} pcs
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200">
                  <span className="text-slate-700 font-medium">Wholesale Total</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatCurrency(confirmedOrder.totalAmount, settings.currencySymbol)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors cursor-pointer"
              >
                Continue Browsing Catalog
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
              <h3 className="text-base font-semibold text-slate-900">
                Your order sheet is empty
              </h3>
              <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
                Select quantities on any jacket, cardigan, or sweater lot to build a wholesale purchase sheet.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {items.map(({ product, quantity }) => {
                  const availableOptions = product.qtyOptions.filter(
                    (opt) => opt <= product.stockQty
                  );
                  return (
                    <div key={product.id} className="p-4 bg-white flex gap-4">
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.name}
                        sku={product.sku}
                        className="w-20 h-16 rounded-md shrink-0 border border-slate-200"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-mono text-slate-500">
                              {product.sku} · {product.categoryName}
                            </p>
                            <h4 className="text-sm font-semibold text-slate-900 truncate">
                              {product.name}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded transition-colors cursor-pointer"
                            aria-label={`Remove ${product.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            {availableOptions.length > 0 ? (
                              <select
                                aria-label={`Quantity for ${product.name}`}
                                value={quantity}
                                onChange={(e) =>
                                  onUpdateQty(product.id, Number(e.target.value))
                                }
                                className="text-xs font-mono border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-[#0F4C81]"
                              >
                                {!availableOptions.includes(quantity) && (
                                  <option value={quantity}>{quantity} pcs</option>
                                )}
                                {availableOptions.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt} pcs ({Math.max(1, Math.round(opt / product.packSize))} set)
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <div className="inline-flex items-center border border-slate-300 rounded-md">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQty(
                                      product.id,
                                      Math.max(product.minOrderQty, quantity - product.packSize)
                                    )
                                  }
                                  className="p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-2.5 text-xs font-mono font-medium tabular-nums">
                                  {quantity} pcs
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQty(
                                      product.id,
                                      Math.min(product.stockQty, quantity + product.packSize)
                                    )
                                  }
                                  className="p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="text-right">
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {formatCurrency(product.wholesalePrice, settings.currencySymbol)} / pc
                            </p>
                            <p className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(
                                quantity * product.wholesalePrice,
                                settings.currencySymbol
                              )}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Total Pieces</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {totalPieces} pcs
                  </span>
                </div>
                <div className="flex justify-between text-slate-900 font-semibold text-base pt-2 border-t border-slate-200">
                  <span>Wholesale Estimate (Ex-GST)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(totalAmount, settings.currencySymbol)}
                  </span>
                </div>
                {settings.dispatchNote && (
                  <p className="text-xs text-slate-500 pt-1">{settings.dispatchNote}</p>
                )}
              </div>

              <form onSubmit={handleSubmitOrder} className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Dealer Dispatch Details
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Shop / Firm Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={firmName}
                      onChange={(e) => setFirmName(e.target.value)}
                      placeholder="e.g. Sharma Wool House"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Buyer Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Contact person"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Phone / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      City / Transport Hub *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Jaipur, Delhi, Pune"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                      placeholder="22AAAAA0000A1Z5"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Transport / Color Notes
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Preferred transport or color mix"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? 'Submitting Order...'
                      : user
                        ? 'Submit Wholesale Order'
                        : 'Sign in & Submit Order'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="w-4 h-4" />
                        Copy Summary
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
