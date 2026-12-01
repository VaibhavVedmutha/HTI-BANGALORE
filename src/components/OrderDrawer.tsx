import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  Eye,
  EyeOff,
  ImageDown,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { AuthSession, CartItem, StorefrontSettings } from '../types';
import { submitOrderApi } from '../lib/apiClient';
import { formatCurrency } from '../lib/catalogData';
import {
  buildWhatsAppOrderText,
  buildWhatsAppOrderUrl,
  downloadOrderSheetImage,
  generateOrderSheetImage,
  type OrderSheetLineItem,
  type OrderSheetPayload,
} from '../lib/orderSheetImage';
import { ProductImage } from './ProductImage';

interface OrderDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: StorefrontSettings;
  session: AuthSession;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onOrderSubmitted: () => void;
}

interface ConfirmedOrderSnapshot {
  orderNumber: string;
  totalPieces: number;
  totalAmount: number;
  firmName: string;
  payload: OrderSheetPayload;
}

export function OrderDrawer({
  open,
  onClose,
  items,
  settings,
  session,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderSubmitted,
}: OrderDrawerProps) {
  const [firmName, setFirmName] = useState(session.firmName || '');
  const [buyerName, setBuyerName] = useState(session.customerName || '');
  const [phone, setPhone] = useState(session.mobile || '');
  const [city, setCity] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloadingImage, setDownloadingImage] = useState(false);
  const [imageSavedToast, setImageSavedToast] = useState('');
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderSnapshot | null>(null);

  useEffect(() => {
    if (session.mobile && !phone) setPhone(session.mobile);
    if (session.customerName && !buyerName) setBuyerName(session.customerName);
    if (session.firmName && !firmName) setFirmName(session.firmName);
  }, [session, phone, buyerName, firmName]);

  useEffect(() => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
        const testFile = new File([''], 'order.png', { type: 'image/png' });
        setCanShareFiles(navigator.canShare({ files: [testFile] }));
      }
    } catch {
      setCanShareFiles(false);
    }
  }, []);

  const totalPieces = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const totalAmount = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + item.quantity * item.product.wholesalePrice,
        0
      ),
    [items]
  );

  const liveOrderPayload = useMemo<OrderSheetPayload>(() => {
    const lineItems: OrderSheetLineItem[] = items.map(({ product, quantity }) => ({
      sku: product.sku,
      productName: product.name,
      categoryName: product.categoryName,
      packSize: product.packSize,
      quantity,
      unitPrice: product.wholesalePrice,
      lineTotal: quantity * product.wholesalePrice,
      imageUrl: product.imageUrl,
    }));

    return {
      firmName: firmName.trim(),
      buyerName: buyerName.trim(),
      phone: phone.trim(),
      city: city.trim(),
      gstNumber: gstNumber.trim(),
      notes: notes.trim(),
      items: lineItems,
      settings,
    };
  }, [items, firmName, buyerName, phone, city, gstNumber, notes, settings]);

  const activePayload = confirmedOrder ? confirmedOrder.payload : liveOrderPayload;

  const whatsAppUrl = useMemo(() => {
    if (activePayload.items.length === 0) return '#';
    const message = buildWhatsAppOrderText(activePayload);
    return buildWhatsAppOrderUrl(settings.contactPhone, message);
  }, [activePayload, settings.contactPhone]);

  useEffect(() => {
    if (!open || !showImagePreview || activePayload.items.length === 0) {
      return;
    }
    let cancelled = false;
    setGeneratingPreview(true);
    generateOrderSheetImage(activePayload)
      .then(({ dataUrl }) => {
        if (!cancelled) setPreviewDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setPreviewDataUrl(null);
      })
      .finally(() => {
        if (!cancelled) setGeneratingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, showImagePreview, activePayload]);

  if (!open) return null;

  const contactHeaderLine = [
    settings.location,
    settings.contactPhone ? `Mob: ${settings.contactPhone}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsAppOrderText(activePayload));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Unable to copy to clipboard in this browser.');
    }
  };

  const handleDownloadImage = async (payload: OrderSheetPayload) => {
    if (payload.items.length === 0) return;
    setError('');
    setDownloadingImage(true);
    try {
      const filename = await downloadOrderSheetImage(payload);
      setImageSavedToast(`Saved ${filename} — attach directly in WhatsApp.`);
      window.setTimeout(() => setImageSavedToast(''), 3500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not generate order sheet image.'
      );
    } finally {
      setDownloadingImage(false);
    }
  };

  const handleShareImage = async (payload: OrderSheetPayload) => {
    if (payload.items.length === 0) return;
    setError('');
    setDownloadingImage(true);
    try {
      const { blob, filename } = await generateOrderSheetImage(payload);
      const file = new File([blob], filename, { type: 'image/png' });
      await navigator.share({
        title: `${settings.shopName} — Wholesale Order Sheet`,
        text: buildWhatsAppOrderText(payload),
        files: [file],
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      // Fallback to download if share sheet fails
      await handleDownloadImage(payload);
    } finally {
      setDownloadingImage(false);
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
      const result = await submitOrderApi(session.token, {
        firmName: firmName.trim(),
        buyerName: buyerName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        gstNumber: gstNumber.trim(),
        notes: notes.trim(),
        items: items.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
      });

      const snapshotPayload: OrderSheetPayload = {
        ...liveOrderPayload,
        orderNumber: result.orderNumber,
      };

      setConfirmedOrder({
        orderNumber: result.orderNumber,
        totalPieces,
        totalAmount,
        firmName: firmName.trim(),
        payload: snapshotPayload,
      });
      setShowImagePreview(true);
      onClearCart();
      onOrderSubmitted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not submit order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Wholesale Order Sheet"
    >
      <div className="w-full max-w-2xl bg-white h-full flex flex-col border-l border-slate-200">
        {/* Clean Corporate Header */}
        <div className="px-6 py-4 bg-[#0F4C81] text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-base font-bold tracking-tight">Wholesale Order Sheet</h2>
              <span className="text-xs text-white/75 font-mono">
                {settings.shopName}
              </span>
            </div>
            <p className="text-xs text-white/80 mt-0.5 font-mono tabular-nums">
              {confirmedOrder
                ? `Order #${confirmedOrder.orderNumber} · ${confirmedOrder.totalPieces} pcs`
                : `${items.length} SKUs · ${totalPieces} pcs`}
              {contactHeaderLine ? ` · ${contactHeaderLine}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              setShowImagePreview(false);
              setPreviewDataUrl(null);
              onClose();
            }}
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            aria-label="Close order sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {imageSavedToast && (
            <div className="mb-4 px-3.5 py-2.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{imageSavedToast}</span>
            </div>
          )}

          {confirmedOrder ? (
            <div className="py-4 space-y-6">
              <div className="text-center space-y-2.5">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="text-xs font-mono text-emerald-700 font-semibold">
                  Order #{confirmedOrder.orderNumber} Submitted
                </p>
                <h3 className="text-xl font-bold text-slate-900">
                  Order Received by {settings.shopName}
                </h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  Prepared for {confirmedOrder.firmName}. Download your Order Sheet Image with product photos or send your order directly on WhatsApp.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Order Reference</span>
                  <span className="font-mono font-semibold text-slate-900">
                    #{confirmedOrder.orderNumber}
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
                  <span className="font-mono font-bold text-[#0F4C81] tabular-nums">
                    {formatCurrency(confirmedOrder.totalAmount, settings.currencySymbol)}
                  </span>
                </div>
              </div>

              {/* Primary WhatsApp + Order Sheet Image Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  Place Order on WhatsApp
                </a>
                <button
                  type="button"
                  disabled={downloadingImage}
                  onClick={() => void handleDownloadImage(confirmedOrder.payload)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <ImageDown className="w-4 h-4 shrink-0" />
                  {downloadingImage ? 'Generating Image...' : 'Download Order Sheet Image'}
                </button>
              </div>

              {/* Visual Order Sheet PNG Preview */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Order Sheet with Product Images
                  </span>
                  {canShareFiles && (
                    <button
                      type="button"
                      disabled={downloadingImage}
                      onClick={() => void handleShareImage(confirmedOrder.payload)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C81] hover:underline cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share Image
                    </button>
                  )}
                </div>
                <div className="p-3">
                  {generatingPreview ? (
                    <div className="h-48 flex items-center justify-center text-xs text-slate-500">
                      Rendering Order Sheet with product images...
                    </div>
                  ) : previewDataUrl ? (
                    <img
                      src={previewDataUrl}
                      alt={`Wholesale Order Sheet #${confirmedOrder.orderNumber}`}
                      className="w-full h-auto rounded-lg border border-slate-200 bg-white"
                    />
                  ) : null}
                </div>
              </div>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    setShowImagePreview(false);
                    setPreviewDataUrl(null);
                    onClose();
                  }}
                  className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  Continue Browsing Catalog
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
              <h3 className="text-base font-semibold text-slate-900">
                Your order sheet is empty
              </h3>
              <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
                Select quantities on any jacket, cardigan, or sweater lot to build a wholesale order sheet with product images.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Visual Order Sheet Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <p className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                  Selected Lots ({items.length})
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImagePreview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    {showImagePreview ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide Image Sheet
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Preview Order Sheet Image
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={downloadingImage}
                    onClick={() => void handleDownloadImage(liveOrderPayload)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/10 hover:bg-[#0F4C81]/15 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    {downloadingImage ? 'Preparing PNG...' : 'Download Image (PNG)'}
                  </button>
                </div>
              </div>

              {/* Live Preview of Order Sheet PNG with Product Photos */}
              {showImagePreview && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                  <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Order Sheet Image Preview (Ready for WhatsApp / Print)
                    </span>
                    <div className="flex items-center gap-3">
                      {canShareFiles && (
                        <button
                          type="button"
                          disabled={downloadingImage}
                          onClick={() => void handleShareImage(liveOrderPayload)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={downloadingImage}
                        onClick={() => void handleDownloadImage(liveOrderPayload)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:underline cursor-pointer"
                      >
                        <ImageDown className="w-3.5 h-3.5" />
                        Save PNG
                      </button>
                    </div>
                  </div>
                  <div className="p-3">
                    {generatingPreview ? (
                      <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                        Generating high-resolution order sheet with garment photos...
                      </div>
                    ) : previewDataUrl ? (
                      <img
                        src={previewDataUrl}
                        alt="Wholesale Order Sheet Preview with Product Images"
                        className="w-full h-auto rounded-lg border border-slate-200 bg-white"
                      />
                    ) : (
                      <p className="text-xs text-slate-500 text-center py-6">
                        Preview unavailable. Use Download Image (PNG) to save the order sheet.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Itemized Lots with Garment Photos */}
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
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
                        className="w-20 h-16 rounded-lg shrink-0 border border-slate-200"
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

              {/* Totals Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Total Pieces</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {totalPieces} pcs
                  </span>
                </div>
                <div className="flex justify-between text-slate-900 font-semibold text-base pt-2 border-t border-slate-200">
                  <span>Wholesale Estimate (Ex-GST)</span>
                  <span className="font-mono text-[#0F4C81] tabular-nums">
                    {formatCurrency(totalAmount, settings.currencySymbol)}
                  </span>
                </div>
                {settings.dispatchNote && (
                  <p className="text-xs text-slate-500 pt-1">{settings.dispatchNote}</p>
                )}
              </div>

              {/* Buyer Dispatch Form & Order Actions */}
              <form onSubmit={handleSubmitOrder} className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Buyer & Dispatch Details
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
                      placeholder="Enter shop or firm name"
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
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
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
                      placeholder="Enter city / transport hub"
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
                      placeholder="15-character GSTIN"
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

                {/* Primary CTAs: Place Order on WhatsApp + Submit Order */}
                <div className="space-y-2.5 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      Place Order on WhatsApp
                    </a>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Submitting Order...' : 'Submit Wholesale Order'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={downloadingImage}
                      onClick={() => void handleDownloadImage(liveOrderPayload)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <ImageDown className="w-4 h-4 text-[#0F4C81]" />
                      {downloadingImage
                        ? 'Generating Image...'
                        : 'Download Order Sheet Image (PNG)'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-700" />
                          Copied Order Text
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-4 h-4" />
                          Copy Order Text
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
