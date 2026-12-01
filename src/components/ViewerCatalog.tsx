import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Eye,
  ImageDown,
  MessageCircle,
  Package,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type {
  AuthSession,
  CartItem,
  Category,
  Product,
  StorefrontSettings,
  WholesaleOrder,
} from '../types';
import { formatCurrency } from '../lib/catalogData';
import {
  buildWhatsAppOrderText,
  buildWhatsAppOrderUrl,
  downloadOrderSheetImage,
  type OrderSheetPayload,
} from '../lib/orderSheetImage';
import { ProductImage } from './ProductImage';

interface ViewerCatalogProps {
  activeSection: 'catalog' | 'orders';
  categories: Category[];
  products: Product[];
  settings: StorefrontSettings;
  cart: CartItem[];
  buyerOrders: WholesaleOrder[];
  session: AuthSession;
  onAddToCart: (product: Product, quantity: number) => void;
  onOpenCart: () => void;
}

type StockFilter = 'all' | 'in_stock' | 'low_stock';
type SortOption = 'sku' | 'price_asc' | 'price_desc' | 'stock_desc';

export function ViewerCatalog({
  activeSection,
  categories,
  products,
  settings,
  cart,
  buyerOrders,
  session,
  onAddToCart,
  onOpenCart,
}: ViewerCatalogProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('sku');
  const [selectedQtyByProduct, setSelectedQtyByProduct] = useState<Record<string, number>>({});
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);

  const productImageMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.imageUrl);
    }
    return map;
  }, [products]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: products.length };
    for (const p of products) {
      map[p.categoryId] = (map[p.categoryId] || 0) + 1;
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (stockFilter === 'in_stock' && p.stockQty < p.minOrderQty) {
        return false;
      }
      if (stockFilter === 'low_stock' && !(p.stockQty > 0 && p.stockQty <= p.packSize * 4)) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.categoryName} ${p.fabric} ${p.colors.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.wholesalePrice - b.wholesalePrice;
      if (sortBy === 'price_desc') return b.wholesalePrice - a.wholesalePrice;
      if (sortBy === 'stock_desc') return b.stockQty - a.stockQty;
      return a.sku.localeCompare(b.sku);
    });
  }, [products, selectedCategoryId, stockFilter, searchQuery, sortBy]);

  const getEffectiveSelectedQty = (product: Product): number => {
    const validOptions = product.qtyOptions.filter((opt) => opt <= product.stockQty);
    const chosen = selectedQtyByProduct[product.id];
    if (chosen && chosen <= product.stockQty) return chosen;
    if (validOptions.length > 0) return validOptions[0];
    if (product.stockQty >= product.minOrderQty) return product.minOrderQty;
    return product.qtyOptions[0] ?? product.packSize;
  };

  const handleQuickAdd = (product: Product) => {
    const qty = getEffectiveSelectedQty(product);
    if (product.stockQty < product.minOrderQty || qty > product.stockQty) return;
    onAddToCart(product, qty);
    setRecentlyAddedId(product.id);
    setTimeout(() => {
      setRecentlyAddedId((prev) => (prev === product.id ? null : prev));
    }, 1500);
  };

  const getCartQty = (productId: string) =>
    cart.find((c) => c.product.id === productId)?.quantity ?? 0;

  const getStockStatus = (product: Product) => {
    if (product.stockQty <= 0 || product.stockQty < product.minOrderQty) {
      return { label: 'Out of Stock', tone: 'text-red-700' };
    }
    if (product.stockQty <= product.packSize * 4) {
      return {
        label: product.showStockQty
          ? `Low Stock · ${product.stockQty} pcs ready`
          : 'Low Stock',
        tone: 'text-amber-700',
      };
    }
    return {
      label: product.showStockQty
        ? `In Stock · ${product.stockQty} pcs ready`
        : 'In Stock',
      tone: 'text-emerald-700',
    };
  };

  const buildPayloadFromOrder = (order: WholesaleOrder): OrderSheetPayload => ({
    orderNumber: order.orderNumber,
    dateLabel: order.createdAt
      ? new Date(order.createdAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : undefined,
    firmName: order.firmName,
    buyerName: order.buyerName,
    phone: order.phone,
    city: order.city,
    gstNumber: order.gstNumber,
    notes: order.notes,
    items: (order.items || []).map((item) => ({
      sku: item.sku,
      productName: item.productName,
      categoryName: item.categoryName,
      packSize: item.packSize,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      imageUrl: item.imageUrl || productImageMap.get(item.productId) || '',
    })),
    settings,
  });

  const handleDownloadOrderImage = async (order: WholesaleOrder) => {
    setDownloadingOrderId(order.id);
    try {
      await downloadOrderSheetImage(buildPayloadFromOrder(order));
    } finally {
      setDownloadingOrderId(null);
    }
  };

  if (activeSection === 'orders') {
    return (
      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              My Wholesale Orders
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Mobile:{' '}
            <span className="font-mono font-medium text-slate-800">{session.e164}</span>
          </p>
        </div>

        {buyerOrders.length === 0 ? (
          <div className="mt-8 bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto">
            <ShoppingBag className="w-9 h-9 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
            <h2 className="text-base font-semibold text-slate-900">No orders submitted yet</h2>
            <p className="text-sm text-slate-500 mt-1">
              Add products to your order sheet from the catalog to submit a wholesale order.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {buyerOrders.map((order) => {
              const isOpen = expandedOrderId === order.id;
              const items = order.items || [];
              const orderPayload = buildPayloadFromOrder(order);
              const orderWhatsAppUrl = buildWhatsAppOrderUrl(
                settings.contactPhone,
                buildWhatsAppOrderText(orderPayload)
              );
              return (
                <div
                  key={order.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedOrderId(isOpen ? null : order.id)}
                    className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{order.firmName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.city}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {order.itemCount} SKUs · {order.totalPieces} pieces
                      </p>
                    </div>

                    <div className="flex items-center gap-6">
                      <span className="text-xs font-semibold capitalize text-slate-800">
                        Status: {order.status}
                      </span>
                      <span className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrency(order.totalAmount, settings.currencySymbol)}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 space-y-4">
                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={downloadingOrderId === order.id}
                          onClick={() => void handleDownloadOrderImage(order)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          <ImageDown className="w-3.5 h-3.5" />
                          {downloadingOrderId === order.id
                            ? 'Generating PNG...'
                            : 'Download Order Sheet Image'}
                        </button>
                        <a
                          href={orderWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Send on WhatsApp
                        </a>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                              <th className="pb-2 font-medium">Product</th>
                              <th className="pb-2 font-medium">SKU</th>
                              <th className="pb-2 font-medium text-right">Qty</th>
                              <th className="pb-2 font-medium text-right">Rate</th>
                              <th className="pb-2 font-medium text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {items.map((item) => (
                              <tr key={item.id}>
                                <td className="py-2.5">
                                  <div className="flex items-center gap-3">
                                    <ProductImage
                                      src={item.imageUrl || productImageMap.get(item.productId) || ''}
                                      alt={item.productName}
                                      sku={item.sku}
                                      className="w-12 h-10 rounded-md border border-slate-200 shrink-0"
                                    />
                                    <span className="text-slate-900 font-medium">
                                      {item.productName}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 font-mono text-xs text-slate-600">
                                  {item.sku}
                                </td>
                                <td className="py-2.5 text-right font-mono tabular-nums">
                                  {item.quantity} pcs
                                </td>
                                <td className="py-2.5 text-right font-mono tabular-nums">
                                  {formatCurrency(item.unitPrice, settings.currencySymbol)}
                                </td>
                                <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                                  {formatCurrency(item.lineTotal, settings.currencySymbol)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    );
  }

  const shopContactLine = [
    settings.location,
    settings.contactPhone ? `Mob: ${settings.contactPhone}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
      {/* Compact Shop Identity Strip */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">
          {settings.shopName}
        </h1>
        {shopContactLine && (
          <p className="text-xs font-mono text-slate-600">{shopContactLine}</p>
        )}
      </div>

      {/* Categories & Filtering Section */}
      <section id="catalog-grid" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Interactive Category Segmented Tabs */}
          <div
            id="categories-bar"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Product Categories"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === 'all'}
              onClick={() => setSelectedCategoryId('all')}
              className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              All Lots ({categoryCounts.all ?? 0})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat.name} ({categoryCounts[cat.id] ?? 0})
              </button>
            ))}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, jacket, cardigan..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'in_stock', label: 'Ready Stock' },
                  { id: 'low_stock', label: 'Low Stock' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStockFilter(item.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stockFilter === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative inline-flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="pl-8 pr-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-[#0F4C81]"
              >
                <option value="sku">Sort: SKU</option>
                <option value="price_asc">Rate: Low to High</option>
                <option value="price_desc">Rate: High to Low</option>
                <option value="stock_desc">Stock: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        {/* Product Catalog Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Package className="w-9 h-9 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
            <h3 className="text-base font-semibold text-slate-900">
              No wholesale products match this filter
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Clear your search term or switch to another category to view ready stock lots.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setSearchQuery('');
                setStockFilter('all');
              }}
              className="mt-4 px-4 py-2 text-xs font-semibold text-[#0F4C81] border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const stockInfo = getStockStatus(product);
              const isOutOfStock =
                product.stockQty <= 0 || product.stockQty < product.minOrderQty;
              const selectedQty = getEffectiveSelectedQty(product);
              const inCartQty = getCartQty(product.id);
              const isJustAdded = recentlyAddedId === product.id;

              return (
                <article
                  key={product.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                >
                  {/* 4:3 Product Media */}
                  <div className="relative aspect-[4/3] bg-slate-100 border-b border-slate-100">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      title={product.name}
                      sku={product.sku}
                      className="w-full h-full"
                    />
                    <button
                      type="button"
                      onClick={() => setDetailProduct(product)}
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white/95 hover:bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer"
                      aria-label={`View specifications for ${product.name}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Specs
                    </button>
                  </div>

                  {/* Card Content */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono">{product.sku}</span>
                        <span>{product.categoryName}</span>
                      </div>

                      <h2 className="text-base font-semibold text-slate-900 mt-1.5 leading-snug">
                        {product.name}
                      </h2>

                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {product.fabric} · {product.sizeRange}
                      </p>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-baseline justify-between gap-2">
                        <div>
                          <span className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                            {formatCurrency(product.wholesalePrice, settings.currencySymbol)}
                          </span>
                          <span className="text-xs text-slate-500 ml-1">/ pc</span>
                          {product.mrp > product.wholesalePrice && (
                            <span className="text-xs text-slate-400 font-mono ml-2">
                              MRP {formatCurrency(product.mrp, settings.currencySymbol)}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          {product.packSize} pcs/set
                        </span>
                      </div>

                      <p className={`text-xs font-medium mt-1.5 tabular-nums ${stockInfo.tone}`}>
                        {stockInfo.label}
                      </p>
                    </div>

                    {/* Admin-Controlled Quantity Selector + Add CTA */}
                    <div className="space-y-3 pt-2">
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                          <span>Select Order Qty</span>
                          <span className="font-mono text-slate-700 tabular-nums">
                            Lot:{' '}
                            {formatCurrency(
                              selectedQty * product.wholesalePrice,
                              settings.currencySymbol
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {product.qtyOptions.map((qtyOpt) => {
                            const disabled = qtyOpt > product.stockQty;
                            const active = !isOutOfStock && selectedQty === qtyOpt;
                            return (
                              <button
                                key={qtyOpt}
                                type="button"
                                disabled={disabled}
                                onClick={() =>
                                  setSelectedQtyByProduct((prev) => ({
                                    ...prev,
                                    [product.id]: qtyOpt,
                                  }))
                                }
                                className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors tabular-nums whitespace-nowrap shrink-0 ${
                                  disabled
                                    ? 'bg-slate-50 text-slate-300 border-slate-200 line-through cursor-not-allowed'
                                    : active
                                      ? 'bg-[#0F4C81] text-white border-[#0F4C81] cursor-pointer'
                                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400 cursor-pointer'
                                }`}
                              >
                                {qtyOpt} pcs
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isOutOfStock || selectedQty > product.stockQty}
                        onClick={() => handleQuickAdd(product)}
                        className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          isOutOfStock || selectedQty > product.stockQty
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : isJustAdded
                              ? 'bg-emerald-700 text-white cursor-pointer'
                              : 'bg-slate-900 hover:bg-[#0F4C81] text-white cursor-pointer'
                        }`}
                      >
                        {isOutOfStock ? (
                          'Currently Out of Stock'
                        ) : isJustAdded ? (
                          <>
                            <Check className="w-4 h-4" />
                            Added {selectedQty} pcs to Order Sheet
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4" />
                            {inCartQty > 0
                              ? `Add ${selectedQty} pcs (${inCartQty} in sheet)`
                              : `Add ${selectedQty} pcs to Order`}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Product Specification Quick-View Modal */}
      {detailProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={detailProduct.name}
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-800">
                  {detailProduct.sku}
                </span>
                <span aria-hidden="true">·</span>
                <span>{detailProduct.categoryName}</span>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Close specifications"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 overflow-y-auto">
              <div className="bg-slate-100 min-h-[260px]">
                <ProductImage
                  src={detailProduct.imageUrl}
                  alt={detailProduct.name}
                  title={detailProduct.name}
                  sku={detailProduct.sku}
                  className="w-full h-full"
                />
              </div>

              <div className="p-6 space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {detailProduct.name}
                  </h2>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    {detailProduct.description}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs border-y border-slate-200 py-4">
                  <div>
                    <dt className="text-slate-500">Fabric / Knit</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {detailProduct.fabric}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Size Assortment</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {detailProduct.sizeRange}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Color Mix</dt>
                    <dd className="font-medium text-slate-900 mt-0.5">
                      {detailProduct.colors.join(', ')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Packing Unit</dt>
                    <dd className="font-mono font-medium text-slate-900 mt-0.5">
                      {detailProduct.packSize} pcs / set (MOQ {detailProduct.minOrderQty} pcs)
                    </dd>
                  </div>
                </dl>

                <div className="space-y-3">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
                        {formatCurrency(detailProduct.wholesalePrice, settings.currencySymbol)}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">per piece</span>
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        getStockStatus(detailProduct).tone
                      }`}
                    >
                      {getStockStatus(detailProduct).label}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {detailProduct.qtyOptions.map((qtyOpt) => {
                      const disabled = qtyOpt > detailProduct.stockQty;
                      const active = getEffectiveSelectedQty(detailProduct) === qtyOpt;
                      return (
                        <button
                          key={qtyOpt}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            setSelectedQtyByProduct((prev) => ({
                              ...prev,
                              [detailProduct.id]: qtyOpt,
                            }))
                          }
                          className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors tabular-nums ${
                            disabled
                              ? 'bg-slate-50 text-slate-300 border-slate-200 line-through cursor-not-allowed'
                              : active
                                ? 'bg-[#0F4C81] text-white border-[#0F4C81] cursor-pointer'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400 cursor-pointer'
                          }`}
                        >
                          {qtyOpt} pcs
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={
                      detailProduct.stockQty < detailProduct.minOrderQty ||
                      getEffectiveSelectedQty(detailProduct) > detailProduct.stockQty
                    }
                    onClick={() => {
                      handleQuickAdd(detailProduct);
                      setDetailProduct(null);
                      onOpenCart();
                    }}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
                  >
                    Add {getEffectiveSelectedQty(detailProduct)} pcs to Order Sheet
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
