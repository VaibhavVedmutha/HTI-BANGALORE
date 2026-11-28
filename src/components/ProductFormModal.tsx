import React, { useState } from 'react';
import { Plus, Upload, X } from 'lucide-react';
import type { Category, Product } from '../types';
import {
  compressImageFileToDataUrl,
  sanitizeQtyOptions,
  STANDARD_QTY_CHOICES,
  STUDIO_IMAGE_PRESETS,
} from '../lib/catalogData';
import type { ProductInput } from '../lib/firestoreService';
import { ProductImage } from './ProductImage';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  editingProduct: Product | null;
  currencySymbol: string;
  onSave: (input: ProductInput, existingId?: string) => Promise<void>;
}

export function ProductFormModal({
  open,
  onClose,
  categories,
  editingProduct,
  currencySymbol,
  onSave,
}: ProductFormModalProps) {
  const defaultCat = categories[0];

  const [sku, setSku] = useState(editingProduct?.sku ?? '');
  const [name, setName] = useState(editingProduct?.name ?? '');
  const [categoryId, setCategoryId] = useState(
    editingProduct?.categoryId ?? defaultCat?.id ?? ''
  );
  const [description, setDescription] = useState(editingProduct?.description ?? '');
  const [fabric, setFabric] = useState(editingProduct?.fabric ?? '');
  const [sizeRange, setSizeRange] = useState(
    editingProduct?.sizeRange ?? 'M, L, XL, XXL (Assorted Set)'
  );
  const [colorsText, setColorsText] = useState(
    editingProduct?.colors.join(', ') ?? 'Navy, Charcoal, Olive'
  );
  const [wholesalePrice, setWholesalePrice] = useState(
    String(editingProduct?.wholesalePrice ?? 680)
  );
  const [mrp, setMrp] = useState(String(editingProduct?.mrp ?? 1599));
  const [packSize, setPackSize] = useState(String(editingProduct?.packSize ?? 6));
  const [minOrderQty, setMinOrderQty] = useState(
    String(editingProduct?.minOrderQty ?? 6)
  );
  const [stockQty, setStockQty] = useState(String(editingProduct?.stockQty ?? 120));
  const [qtyOptions, setQtyOptions] = useState<number[]>(
    editingProduct?.qtyOptions ?? [6, 12, 24, 48]
  );
  const [customQtyInput, setCustomQtyInput] = useState('');
  const [showStockQty, setShowStockQty] = useState(
    editingProduct?.showStockQty ?? true
  );
  const [isVisible, setIsVisible] = useState(editingProduct?.isVisible ?? true);
  const [imageUrl, setImageUrl] = useState(
    editingProduct?.imageUrl ?? STUDIO_IMAGE_PRESETS[0].url
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const toggleQtyOption = (val: number) => {
    setQtyOptions((prev) => {
      if (prev.includes(val)) {
        if (prev.length === 1) return prev; // Keep at least 1 option
        return prev.filter((n) => n !== val);
      }
      if (prev.length >= 10) return prev;
      return [...prev, val].sort((a, b) => a - b);
    });
  };

  const handleAddCustomQty = () => {
    const parsed = Math.floor(Number(customQtyInput));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100000) return;
    if (!qtyOptions.includes(parsed) && qtyOptions.length < 10) {
      setQtyOptions((prev) => [...prev, parsed].sort((a, b) => a - b));
    }
    setCustomQtyInput('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setImageUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const selectedCat = categories.find((c) => c.id === categoryId) ?? categories[0];
    if (!selectedCat) {
      setError('Create at least one category before adding products.');
      return;
    }
    if (!name.trim() || !sku.trim()) {
      setError('Product Name and SKU are required.');
      return;
    }

    const parsedPack = Math.max(1, Math.floor(Number(packSize) || 6));
    const parsedQtyOptions = sanitizeQtyOptions(qtyOptions, parsedPack);

    setSaving(true);
    try {
      await onSave(
        {
          sku: sku.trim(),
          name: name.trim(),
          categoryId: selectedCat.id,
          categoryName: selectedCat.name,
          description: description.trim(),
          fabric: fabric.trim(),
          sizeRange: sizeRange.trim(),
          colors: colorsText
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean),
          wholesalePrice: Math.max(1, Number(wholesalePrice) || 100),
          mrp: Math.max(0, Number(mrp) || 0),
          packSize: parsedPack,
          minOrderQty: Math.max(1, Math.floor(Number(minOrderQty) || parsedPack)),
          stockQty: Math.max(0, Math.floor(Number(stockQty) || 0)),
          qtyOptions: parsedQtyOptions,
          showStockQty,
          isVisible,
          imageUrl: imageUrl.trim(),
        },
        editingProduct?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  const numericStock = Math.max(0, Math.floor(Number(stockQty) || 0));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={editingProduct ? 'Edit Product' : 'Add New Product'}
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingProduct ? `Edit SKU · ${editingProduct.sku}` : 'Add Wholesale Product'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure inventory stock and selectable viewer order quantities.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="Close product form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Core Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Heavyweight Quilted Bomber Jacket"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                SKU Code *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="HTI-JKT-105"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F4C81]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Wholesale Rate ({currencySymbol}/pc) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={1000000}
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Retail MRP ({currencySymbol}/pc)
              </label>
              <input
                type="number"
                min={0}
                max={1000000}
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>

          {/* Quantity & Viewer Display Configuration */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Quantity & Viewer Panel Display Rules
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Set available warehouse stock and choose exact order quantities buyers can select in the Viewer Panel.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Available Stock Qty (pcs) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={1000000}
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pack / Set Size (pcs)
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={packSize}
                  onChange={(e) => setPackSize(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Min Order Qty (pcs)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={minOrderQty}
                  onChange={(e) => setMinOrderQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Selectable Viewer Quantities (max 10 choices)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...STANDARD_QTY_CHOICES, ...qtyOptions]))
                  .sort((a, b) => a - b)
                  .map((val) => {
                    const active = qtyOptions.includes(val);
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => toggleQtyOption(val)}
                        className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                            : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {val} pcs
                      </button>
                    );
                  })}
              </div>

              <div className="mt-3 flex items-center gap-2 max-w-xs">
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={customQtyInput}
                  onChange={(e) => setCustomQtyInput(e.target.value)}
                  placeholder="Custom qty (e.g. 150)"
                  className="flex-1 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F4C81]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomQty}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              <p className="text-xs text-slate-500 mt-2.5">
                Viewer preview:{' '}
                <span className="font-mono text-slate-800">
                  {qtyOptions.filter((n) => n <= numericStock).length > 0
                    ? qtyOptions
                        .filter((n) => n <= numericStock)
                        .map((n) => `${n} pcs`)
                        .join(' · ')
                    : 'All options disabled (stock below smallest qty option)'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStockQty}
                  onChange={(e) => setShowStockQty(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0F4C81]"
                />
                Show exact available stock count in Viewer Panel
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0F4C81]"
                />
                Published & visible to wholesale buyers
              </label>
            </div>
          </div>

          {/* Specifications */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fabric / Knit Gauge
              </label>
              <input
                type="text"
                maxLength={120}
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                placeholder="e.g. 70% Wool Blend · 7GG"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Size Assortment
              </label>
              <input
                type="text"
                maxLength={80}
                value={sizeRange}
                onChange={(e) => setSizeRange(e.target.value)}
                placeholder="M, L, XL, XXL"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Colors (comma-separated)
              </label>
              <input
                type="text"
                value={colorsText}
                onChange={(e) => setColorsText(e.target.value)}
                placeholder="Navy, Charcoal, Olive"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Product Description
            </label>
            <textarea
              rows={2}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Wholesale lot specifications, stitching details, and wash care..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          {/* Garment Image Selection */}
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              Product Photograph
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
              <ProductImage
                src={imageUrl}
                alt={name || 'Product preview'}
                sku={sku}
                className="sm:col-span-4 aspect-[4/3] rounded-lg border border-slate-200"
              />
              <div className="sm:col-span-8 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {STUDIO_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setImageUrl(preset.url)}
                      className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors cursor-pointer ${
                        imageUrl === preset.url
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Compressing...' : 'Upload Garment Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Or paste HTTPS image URL"
                    className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : editingProduct
                  ? 'Save Product Changes'
                  : 'Create Wholesale Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
