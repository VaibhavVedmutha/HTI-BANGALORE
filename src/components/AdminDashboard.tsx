import React, { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Check,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  ImageDown,
  LayoutDashboard,
  LogOut,
  Minus,
  Phone,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AdminAccessPerson,
  AdminLoginLog,
  AllowedBuyer,
  AuthSession,
  Category,
  OrderStatus,
  Product,
  ProductInput,
  StorefrontSettings,
  WholesaleOrder,
} from '../types';
import {
  addAllowedBuyerApi,
  createCategoryApi,
  createProductApi,
  deleteAllowedBuyerApi,
  deleteCategoryApi,
  deleteProductApi,
  toggleAllowedBuyerApi,
  updateCategoryApi,
  updateOrderApi,
  updateProductApi,
  updateSettingsApi,
} from '../lib/apiClient';
import { formatCurrency, STANDARD_QTY_CHOICES } from '../lib/catalogData';
import { downloadOrderSheetImage } from '../lib/orderSheetImage';
import { AdminAccessPanel } from './AdminAccessPanel';
import { ProductFormModal } from './ProductFormModal';
import { ProductImage } from './ProductImage';

interface AdminDashboardProps {
  session: AuthSession;
  adminMobile: string;
  categories: Category[];
  products: Product[];
  orders: WholesaleOrder[];
  allowedBuyers: AllowedBuyer[];
  adminAccessPeople: AdminAccessPerson[];
  adminLoginLogs: AdminLoginLog[];
  settings: StorefrontSettings;
  onRefresh: () => Promise<void>;
  onExitAdmin: () => void;
  onLogout: () => void;
}

type AdminTab =
  | 'overview'
  | 'inventory'
  | 'categories'
  | 'customers'
  | 'admin_access'
  | 'orders'
  | 'settings';

export function AdminDashboard({
  session,
  adminMobile,
  categories,
  products,
  orders,
  allowedBuyers,
  adminAccessPeople,
  adminLoginLogs,
  settings,
  onRefresh,
  onExitAdmin,
  onLogout,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('inventory');
  const [toast, setToast] = useState('');
  const [actionError, setActionError] = useState('');

  // Inventory tab state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingQtyOptionsFor, setEditingQtyOptionsFor] = useState<string | null>(null);
  const [inlineStockDrafts, setInlineStockDrafts] = useState<Record<string, string>>({});
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  // Category tab state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState(String(categories.length + 1));
  const [savingCat, setSavingCat] = useState(false);

  // Permitted Mobile Numbers tab state
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerFirm, setBuyerFirm] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerCity, setBuyerCity] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerGst, setBuyerGst] = useState('');
  const [buyerNotes, setBuyerNotes] = useState('');
  const [buyerSearch, setBuyerSearch] = useState('');
  const [savingBuyer, setSavingBuyer] = useState(false);
  const [buyerError, setBuyerError] = useState('');

  // Orders tab state
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);

  const productImageById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.imageUrl);
    }
    return map;
  }, [products]);

  // Settings tab state
  const [shopName, setShopName] = useState(settings.shopName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [dispatchNote, setDispatchNote] = useState(settings.dispatchNote);
  const [contactPhone, setContactPhone] = useState(settings.contactPhone);
  const [location, setLocation] = useState(settings.location);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setShopName(settings.shopName);
    setTagline(settings.tagline);
    setCurrencySymbol(settings.currencySymbol);
    setDispatchNote(settings.dispatchNote);
    setContactPhone(settings.contactPhone);
    setLocation(settings.location);
  }, [settings]);

  const showToast = (msg: string) => {
    setActionError('');
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const showError = (err: unknown, fallback: string) => {
    setActionError(err instanceof Error ? err.message : fallback);
  };

  // KPI metrics
  const totalPieces = useMemo(
    () => products.reduce((sum, p) => sum + p.stockQty, 0),
    [products]
  );
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQty <= p.packSize * 4),
    [products]
  );
  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders]
  );
  const activeBuyersCount = useMemo(
    () => allowedBuyers.filter((b) => b.isActive).length,
    [allowedBuyers]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, categoryFilter, searchQuery]);

  const filteredBuyers = useMemo(() => {
    const q = buyerSearch.trim().toLowerCase();
    if (!q) return allowedBuyers;
    return allowedBuyers.filter((b) =>
      `${b.phoneDigits} ${b.customerName} ${b.firmName} ${b.city}`
        .toLowerCase()
        .includes(q)
    );
  }, [allowedBuyers, buyerSearch]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderStatusFilter);
  }, [orders, orderStatusFilter]);

  const handleSaveProduct = async (input: ProductInput, existingId?: string) => {
    if (existingId) {
      await updateProductApi(session.token, existingId, input);
      await onRefresh();
      showToast(`Updated ${input.sku} and synced to Viewer Panel.`);
    } else {
      await createProductApi(session.token, input);
      await onRefresh();
      showToast(`Added ${input.sku} to live wholesale catalog.`);
    }
  };

  const handleQuickStockCommit = async (product: Product, nextQty: number) => {
    const safeQty = Math.max(0, Math.min(1000000, Math.floor(nextQty)));
    setBusyProductId(product.id);
    try {
      await updateProductApi(session.token, product.id, { stockQty: safeQty });
      setInlineStockDrafts((prev) => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      await onRefresh();
      showToast(`${product.sku} stock updated to ${safeQty} pcs in Viewer Panel.`);
    } catch (err) {
      showError(err, 'Could not update stock quantity.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleToggleProductQtyOption = async (product: Product, optionVal: number) => {
    const exists = product.qtyOptions.includes(optionVal);
    if (exists && product.qtyOptions.length <= 1) return;
    if (!exists && product.qtyOptions.length >= 10) return;

    const nextOptions = exists
      ? product.qtyOptions.filter((n) => n !== optionVal)
      : [...product.qtyOptions, optionVal].sort((a, b) => a - b);

    setBusyProductId(product.id);
    try {
      await updateProductApi(session.token, product.id, {
        qtyOptions: nextOptions,
        packSize: product.packSize,
      });
      await onRefresh();
      showToast(`Updated selectable viewer quantities for ${product.sku}.`);
    } catch (err) {
      showError(err, 'Could not update selectable quantities.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCat(true);
    try {
      await createCategoryApi(session.token, {
        name: catName.trim(),
        description: catDesc.trim(),
        sortOrder: Number(catOrder) || categories.length + 1,
        isActive: true,
      });
      await onRefresh();
      showToast(`Category "${catName.trim()}" added.`);
      setCatName('');
      setCatDesc('');
      setCatOrder(String(categories.length + 2));
    } catch (err) {
      showError(err, 'Could not create category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleAddAllowedBuyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyerError('');
    if (!buyerPhone.trim() || !buyerName.trim()) {
      setBuyerError('Mobile number and customer name are required.');
      return;
    }
    setSavingBuyer(true);
    try {
      await addAllowedBuyerApi(session.token, {
        phone: buyerPhone,
        customerName: buyerName,
        firmName: buyerFirm,
        email: buyerEmail,
        city: buyerCity,
        address: buyerAddress,
        gstNumber: buyerGst,
        notes: buyerNotes,
      });
      await onRefresh();
      showToast(`Permitted mobile ${buyerPhone.trim()} for catalog access.`);
      setBuyerPhone('');
      setBuyerName('');
      setBuyerFirm('');
      setBuyerEmail('');
      setBuyerCity('');
      setBuyerAddress('');
      setBuyerGst('');
      setBuyerNotes('');
    } catch (err) {
      setBuyerError(err instanceof Error ? err.message : 'Could not add mobile number.');
    } finally {
      setSavingBuyer(false);
    }
  };

  const handleUpdateOrder = async (
    order: WholesaleOrder,
    nextStatus: OrderStatus,
    deductStock = false
  ) => {
    setUpdatingOrderId(order.id);
    try {
      await updateOrderApi(session.token, order.id, {
        status: nextStatus,
        deductStock,
      });
      await onRefresh();
      showToast(
        deductStock
          ? `Order ${order.orderNumber} marked ${nextStatus} & stock deducted.`
          : `Order ${order.orderNumber} updated to ${nextStatus}.`
      );
    } catch (err) {
      showError(err, 'Could not update order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateSettingsApi(session.token, {
        shopName,
        tagline,
        currencySymbol,
        dispatchNote,
        contactPhone,
        location,
      });
      await onRefresh();
      showToast('Shop details saved.');
    } catch (err) {
      showError(err, 'Could not save shop settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'inventory', label: 'Inventory & Qty', icon: Boxes, count: products.length },
    { id: 'categories', label: 'Categories', icon: FolderTree, count: categories.length },
    { id: 'customers', label: 'Permitted Mobiles', icon: Users, count: activeBuyersCount },
    {
      id: 'admin_access',
      label: 'Admin Access Records',
      icon: ShieldCheck,
      count: adminAccessPeople.length,
    },
    { id: 'orders', label: 'Dealer Orders', icon: ClipboardList, count: pendingOrders.length },
    { id: 'settings', label: 'Shop Settings', icon: Settings },
  ];

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Sidebar Navigation */}
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div className="p-4 space-y-1">
          <div className="px-3 py-2 mb-2">
            <p className="text-xs font-medium text-slate-500">Admin Console</p>
            <p className="text-sm font-bold text-slate-900 truncate">{settings.shopName}</p>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {[settings.location, settings.contactPhone ? `Mob: ${settings.contactPhone}` : '']
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0F4C81] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-white/85' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-200 space-y-3">
          <div className="px-2">
            <p className="text-xs font-medium text-slate-900 truncate">Admin Session</p>
            <p className="text-xs font-mono text-slate-500 truncate">{session.e164}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExitAdmin}
              className="flex-1 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              View Catalog
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">
              Admin Panel / {navItems.find((n) => n.id === tab)?.label}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
              {tab === 'overview' && 'Wholesale Distribution Overview'}
              {tab === 'inventory' && 'Products & Viewer Quantity Control'}
              {tab === 'categories' && 'Product Categories'}
              {tab === 'customers' && 'Permitted Customer Mobile Numbers'}
              {tab === 'admin_access' && 'Admin Access Records & Login History'}
              {tab === 'orders' && 'Incoming Dealer Orders'}
              {tab === 'settings' && 'Shop Profile & Contact Settings'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {tab === 'inventory' && (
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            )}
          </div>
        </div>

        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-lg text-sm flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {actionError && (
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-2.5 rounded-lg text-sm">
            {actionError}
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Total Catalog SKUs</p>
                <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                  {products.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {products.filter((p) => p.isVisible).length} visible in viewer
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Total Warehouse Stock</p>
                <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                  {totalPieces.toLocaleString('en-IN')} pcs
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Across {categories.length} categories
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Permitted Customer Mobiles</p>
                <p className="text-2xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
                  {activeBuyersCount}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {allowedBuyers.length} total registered
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Pending Wholesale Orders</p>
                <p className="text-2xl font-bold font-mono text-[#0F4C81] mt-1 tabular-nums">
                  {pendingOrders.length}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {orders.length} total orders logged
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Low Stock & Restock Priority
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('inventory')}
                  className="text-xs font-semibold text-[#0F4C81] hover:underline cursor-pointer"
                >
                  Manage All Quantities
                </button>
              </div>
              {lowStockProducts.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500 text-center">
                  All products have healthy stock levels above 4 sets.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
                        <th className="px-5 py-3 font-medium">SKU / Product</th>
                        <th className="px-5 py-3 font-medium">Category</th>
                        <th className="px-5 py-3 font-medium text-right">Current Stock</th>
                        <th className="px-5 py-3 font-medium text-right">Quick Restock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {lowStockProducts.map((p) => (
                        <tr key={p.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium text-slate-900">{p.name}</p>
                            <p className="text-xs font-mono text-slate-500">{p.sku}</p>
                          </td>
                          <td className="px-5 py-3 text-slate-600">{p.categoryName}</td>
                          <td className="px-5 py-3 text-right font-mono font-semibold text-amber-700 tabular-nums">
                            {p.stockQty} pcs
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              disabled={busyProductId === p.id}
                              onClick={() => void handleQuickStockCommit(p, p.stockQty + 60)}
                              className="px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-slate-100 hover:bg-slate-200 rounded-md disabled:opacity-50 cursor-pointer"
                            >
                              +60 pcs
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: INVENTORY & VIEWER QUANTITY CONTROL */}
        {tab === 'inventory' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by SKU or product name..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  All ({products.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                      categoryFilter === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 font-medium">Product</th>
                      <th className="px-4 py-3 font-medium text-right">Rate</th>
                      <th className="px-4 py-3 font-medium">Available Stock (Syncs to Viewer)</th>
                      <th className="px-4 py-3 font-medium">Viewer Selectable Quantities</th>
                      <th className="px-4 py-3 font-medium text-center">Visibility</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredProducts.map((product) => {
                      const draftVal =
                        inlineStockDrafts[product.id] ?? String(product.stockQty);
                      const hasDraftChange =
                        inlineStockDrafts[product.id] !== undefined &&
                        Number(inlineStockDrafts[product.id]) !== product.stockQty;
                      const isBusy = busyProductId === product.id;
                      const isQtyEditorOpen = editingQtyOptionsFor === product.id;

                      return (
                        <React.Fragment key={product.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-3">
                                <ProductImage
                                  src={product.imageUrl}
                                  alt={product.name}
                                  sku={product.sku}
                                  className="w-12 h-10 rounded-md border border-slate-200 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate max-w-[220px]">
                                    {product.name}
                                  </p>
                                  <p className="text-xs text-slate-500 font-mono">
                                    {product.sku} · {product.categoryName}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <p className="font-semibold text-slate-900">
                                {formatCurrency(product.wholesalePrice, settings.currencySymbol)}
                              </p>
                              <p className="text-xs text-slate-500">{product.packSize}/set</p>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleQuickStockCommit(
                                        product,
                                        Math.max(0, product.stockQty - product.packSize)
                                      )
                                    }
                                    className="p-1.5 border border-slate-300 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                    title={`Subtract ${product.packSize} pcs`}
                                    aria-label={`Decrease ${product.sku} stock`}
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>

                                  <input
                                    type="number"
                                    min={0}
                                    max={1000000}
                                    disabled={isBusy}
                                    value={draftVal}
                                    onChange={(e) =>
                                      setInlineStockDrafts((prev) => ({
                                        ...prev,
                                        [product.id]: e.target.value,
                                      }))
                                    }
                                    className="w-20 px-2 py-1 text-center text-sm font-mono font-semibold border border-slate-300 rounded-md bg-white tabular-nums focus:outline-none focus:border-[#0F4C81]"
                                    aria-label={`Stock quantity for ${product.name}`}
                                  />

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleQuickStockCommit(
                                        product,
                                        product.stockQty + product.packSize
                                      )
                                    }
                                    className="p-1.5 border border-slate-300 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                    title={`Add ${product.packSize} pcs`}
                                    aria-label={`Increase ${product.sku} stock`}
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>

                                  {hasDraftChange && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleQuickStockCommit(
                                          product,
                                          Number(draftVal) || 0
                                        )
                                      }
                                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-md cursor-pointer"
                                    >
                                      Apply
                                    </button>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 text-[11px] font-mono">
                                  {[0, 24, 60, 120, 240].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleQuickStockCommit(product, preset)
                                      }
                                      className={`px-1.5 py-0.5 rounded border transition-colors cursor-pointer disabled:opacity-40 ${
                                        product.stockQty === preset
                                          ? 'bg-slate-900 text-white border-slate-900'
                                          : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                                      }`}
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="space-y-1.5">
                                <p className="text-xs font-mono text-slate-800 tabular-nums">
                                  {product.qtyOptions.join(' · ')} pcs
                                </p>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingQtyOptionsFor(
                                        isQtyEditorOpen ? null : product.id
                                      )
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C81] hover:underline cursor-pointer"
                                  >
                                    <SlidersHorizontal className="w-3 h-3" />
                                    {isQtyEditorOpen ? 'Done' : 'Select Qty Options'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setBusyProductId(product.id);
                                      try {
                                        await updateProductApi(session.token, product.id, {
                                          showStockQty: !product.showStockQty,
                                        });
                                        await onRefresh();
                                        showToast(
                                          `${product.sku}: ${
                                            !product.showStockQty
                                              ? 'Showing exact qty'
                                              : 'Showing stock tier only'
                                          } in Viewer Panel.`
                                        );
                                      } catch (err) {
                                        showError(err, 'Could not update display rule.');
                                      } finally {
                                        setBusyProductId(null);
                                      }
                                    }}
                                    className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer disabled:opacity-40"
                                  >
                                    {product.showStockQty ? 'Qty Shown' : 'Qty Hidden'}
                                  </button>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 text-center">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setBusyProductId(product.id);
                                  try {
                                    await updateProductApi(session.token, product.id, {
                                      isVisible: !product.isVisible,
                                    });
                                    await onRefresh();
                                    showToast(
                                      `${product.sku} ${
                                        !product.isVisible
                                          ? 'published to'
                                          : 'hidden from'
                                      } Viewer Panel.`
                                    );
                                  } catch (err) {
                                    showError(err, 'Could not update visibility.');
                                  } finally {
                                    setBusyProductId(null);
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-40 ${
                                  product.isVisible
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {product.isVisible ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    Live
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    Hidden
                                  </>
                                )}
                              </button>
                            </td>

                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setProductModalOpen(true);
                                  }}
                                  className="p-2 text-slate-600 hover:text-[#0F4C81] hover:bg-slate-100 rounded-md cursor-pointer"
                                  aria-label={`Edit ${product.name}`}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setBusyProductId(product.id);
                                    try {
                                      await deleteProductApi(session.token, product.id);
                                      await onRefresh();
                                      showToast(`Deleted ${product.sku}.`);
                                    } catch (err) {
                                      showError(err, 'Could not delete product.');
                                    } finally {
                                      setBusyProductId(null);
                                    }
                                  }}
                                  className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md disabled:opacity-40 cursor-pointer"
                                  aria-label={`Delete ${product.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isQtyEditorOpen && (
                            <tr className="bg-slate-50">
                              <td colSpan={6} className="px-5 py-4 border-t border-slate-200">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <p className="text-xs font-semibold text-slate-900">
                                      Select Order Quantities Shown to Buyers for {product.sku}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                      Toggle which pack quantities appear as clickable options in the Viewer Panel. Options above {product.stockQty} pcs automatically disable.
                                    </p>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {Array.from(
                                      new Set([...STANDARD_QTY_CHOICES, ...product.qtyOptions])
                                    )
                                      .sort((a, b) => a - b)
                                      .map((opt) => {
                                        const selected = product.qtyOptions.includes(opt);
                                        return (
                                          <button
                                            key={opt}
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              void handleToggleProductQtyOption(product, opt)
                                            }
                                            className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                                              selected
                                                ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                                                : 'bg-white text-slate-600 border-slate-300 hover:border-slate-500'
                                            }`}
                                          >
                                            {opt} pcs
                                          </button>
                                        );
                                      })}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CATEGORIES */}
        {tab === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4">
              <form
                onSubmit={handleCreateCategory}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold text-slate-900">
                  Add Wholesale Category
                </h2>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="e.g. Thermals, Tracksuits, Blazers"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Short wholesale summary for this category"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {savingCat ? 'Adding...' : 'Create Category'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 font-medium">Order</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium text-right">SKUs</th>
                      <th className="px-4 py-3 font-medium text-center">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {categories.map((cat) => {
                      const skuCount = products.filter(
                        (p) => p.categoryId === cat.id
                      ).length;
                      return (
                        <tr key={cat.id}>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                            {cat.sortOrder}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{cat.name}</p>
                            <p className="text-xs text-slate-500">{cat.description}</p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {skuCount}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await updateCategoryApi(session.token, cat.id, {
                                    isActive: !cat.isActive,
                                  });
                                  await onRefresh();
                                  showToast(
                                    `${cat.name} ${!cat.isActive ? 'activated' : 'hidden'}.`
                                  );
                                } catch (err) {
                                  showError(err, 'Could not update category.');
                                }
                              }}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                cat.isActive
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {cat.isActive ? 'Active' : 'Hidden'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={skuCount > 0}
                              title={
                                skuCount > 0
                                  ? 'Reassign or delete products in this category first'
                                  : 'Delete category'
                              }
                              onClick={async () => {
                                try {
                                  await deleteCategoryApi(session.token, cat.id);
                                  await onRefresh();
                                  showToast(`Deleted category "${cat.name}".`);
                                } catch (err) {
                                  showError(err, 'Could not delete category.');
                                }
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              aria-label={`Delete ${cat.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PERMITTED CUSTOMER MOBILE NUMBERS */}
        {tab === 'customers' && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-[#0F4C81] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Admin Mobile: <span className="font-mono">+91 {adminMobile}</span> (PIN Protected)
                  </p>
                  <p className="text-xs text-slate-500">
                    Only customer mobile numbers added and marked Permitted below can enter the wholesale catalog.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Add Customer Mobile Form */}
              <div className="lg:col-span-4">
                <form
                  onSubmit={handleAddAllowedBuyer}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <h2 className="text-sm font-semibold text-slate-900">
                    Permit Customer Mobile Number
                  </h2>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      10-Digit Mobile Number *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        value={buyerPhone}
                        onChange={(e) => {
                          setBuyerPhone(e.target.value);
                          if (buyerError) setBuyerError('');
                        }}
                        placeholder="e.g. 9876543210"
                        className="w-full pl-9 pr-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g. Rajesh Gupta"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Firm / Shop Name
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={buyerFirm}
                      onChange={(e) => setBuyerFirm(e.target.value)}
                      placeholder="e.g. Karnataka Garments"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        maxLength={140}
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder="buyer@shop.com"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        maxLength={30}
                        value={buyerGst}
                        onChange={(e) => setBuyerGst(e.target.value)}
                        placeholder="29AAAAA0000A1Z5"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={buyerCity}
                        onChange={(e) => setBuyerCity(e.target.value)}
                        placeholder="Enter city"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Address
                      </label>
                      <input
                        type="text"
                        maxLength={260}
                        value={buyerAddress}
                        onChange={(e) => setBuyerAddress(e.target.value)}
                        placeholder="Shop street / market"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Notes (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={buyerNotes}
                      onChange={(e) => setBuyerNotes(e.target.value)}
                      placeholder="Credit terms or buyer tier"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                    />
                  </div>

                  {buyerError && (
                    <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {buyerError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingBuyer}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    {savingBuyer ? 'Permitting...' : 'Permit Mobile Number'}
                  </button>
                </form>
              </div>

              {/* Permitted Mobile List */}
              <div className="lg:col-span-8 space-y-3">
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={buyerSearch}
                    onChange={(e) => setBuyerSearch(e.target.value)}
                    placeholder="Search permitted mobile, customer, firm..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                  />
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {filteredBuyers.length === 0 ? (
                    <div className="p-10 text-center">
                      <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" strokeWidth={1.5} />
                      <p className="text-sm font-semibold text-slate-900">
                        No permitted customer numbers yet
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Add a customer mobile number on the left to allow them into the {settings.shopName} catalog.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
                            <th className="px-4 py-3 font-medium">Mobile</th>
                            <th className="px-4 py-3 font-medium">Customer & Firm Details</th>
                            <th className="px-4 py-3 font-medium">Location & Activity</th>
                            <th className="px-4 py-3 font-medium text-center">Access</th>
                            <th className="px-4 py-3 font-medium text-right">Remove</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {filteredBuyers.map((buyer) => (
                            <tr key={buyer.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                {buyer.phoneE164}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-slate-900">{buyer.customerName}</p>
                                {(buyer.firmName || buyer.gstNumber) && (
                                  <p className="text-xs text-slate-600">
                                    {[buyer.firmName, buyer.gstNumber ? `GST: ${buyer.gstNumber}` : '']
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                                {(buyer.email || buyer.notes) && (
                                  <p className="text-xs text-slate-500">
                                    {[buyer.email, buyer.notes].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                <p>{[buyer.city, buyer.address].filter(Boolean).join(' · ') || '—'}</p>
                                <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                                  Logins: {buyer.loginCount ?? 0}
                                  {buyer.lastLoginAt
                                    ? ` · Last: ${new Date(buyer.lastLoginAt).toLocaleDateString('en-IN')}`
                                    : ''}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await toggleAllowedBuyerApi(
                                        session.token,
                                        buyer.id,
                                        !buyer.isActive
                                      );
                                      await onRefresh();
                                      showToast(
                                        `${buyer.phoneE164} access ${
                                          !buyer.isActive ? 'permitted' : 'revoked'
                                        }.`
                                      );
                                    } catch (err) {
                                      showError(err, 'Could not update buyer access.');
                                    }
                                  }}
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                    buyer.isActive
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-red-50 text-red-700 border-red-200'
                                  }`}
                                >
                                  {buyer.isActive ? 'Permitted' : 'Revoked'}
                                </button>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await deleteAllowedBuyerApi(session.token, buyer.id);
                                      await onRefresh();
                                      showToast(`Removed ${buyer.phoneE164} from permitted list.`);
                                    } catch (err) {
                                      showError(err, 'Could not remove buyer.');
                                    }
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                                  aria-label={`Remove ${buyer.phoneE164}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4B: ADMIN ACCESS RECORDS & AUDIT LOG */}
        {tab === 'admin_access' && (
          <AdminAccessPanel
            token={session.token}
            adminMobile={adminMobile}
            people={adminAccessPeople}
            loginLogs={adminLoginLogs}
            onRefresh={onRefresh}
            onToast={showToast}
            onError={showError}
          />
        )}

        {/* TAB 5: ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'pending', 'confirmed', 'packed', 'dispatched', 'cancelled'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium capitalize rounded-lg transition-colors cursor-pointer ${
                      orderStatusFilter === st
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                <ClipboardList className="w-9 h-9 text-slate-300 mx-auto mb-3" strokeWidth={1.5} />
                <h3 className="text-base font-semibold text-slate-900">
                  No wholesale orders in this queue
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Submitted dealer orders from the Viewer Panel appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => {
                  const isOpen = expandedOrderId === order.id;
                  const items = order.items || [];
                  const isBusy = updatingOrderId === order.id;

                  return (
                    <div
                      key={order.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-bold text-slate-900">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-800">{order.firmName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{order.buyerName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{order.phone}</span>
                            <span aria-hidden="true">·</span>
                            <span>{order.city}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 tabular-nums">
                            {order.itemCount} SKUs · {order.totalPieces} pieces
                            {order.gstNumber ? ` · GST ${order.gstNumber}` : ''}
                            {order.stockDeducted ? ' · Stock Deducted' : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-base font-mono font-bold text-slate-900 tabular-nums">
                            {formatCurrency(order.totalAmount, settings.currencySymbol)}
                          </span>

                          <select
                            aria-label={`Status for ${order.orderNumber}`}
                            disabled={isBusy}
                            value={order.status}
                            onChange={(e) =>
                              void handleUpdateOrder(order, e.target.value as OrderStatus, false)
                            }
                            className="px-2.5 py-1.5 text-xs font-medium capitalize border border-slate-300 rounded-lg bg-white text-slate-800"
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="packed">Packed</option>
                            <option value="dispatched">Dispatched</option>
                            <option value="cancelled">Cancelled</option>
                          </select>

                          {!order.stockDeducted && order.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateOrder(order, 'confirmed', true)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              Confirm & Deduct Stock
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setExpandedOrderId(isOpen ? null : order.id)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                          >
                            {isOpen ? 'Hide Items' : 'View Items'}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {order.notes ? (
                              <p className="text-xs text-slate-600">
                                Buyer Note: <span className="text-slate-900">{order.notes}</span>
                              </p>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              disabled={downloadingOrderId === order.id}
                              onClick={async () => {
                                setDownloadingOrderId(order.id);
                                try {
                                  await downloadOrderSheetImage({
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
                                    items: items.map((i) => ({
                                      sku: i.sku,
                                      productName: i.productName,
                                      categoryName: i.categoryName,
                                      packSize: i.packSize,
                                      quantity: i.quantity,
                                      unitPrice: i.unitPrice,
                                      lineTotal: i.lineTotal,
                                      imageUrl:
                                        i.imageUrl || productImageById.get(i.productId) || '',
                                    })),
                                    settings,
                                  });
                                  showToast(`Downloaded Order Sheet Image for ${order.orderNumber}.`);
                                } catch (err) {
                                  showError(err, 'Could not generate order sheet image.');
                                } finally {
                                  setDownloadingOrderId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                            >
                              <ImageDown className="w-3.5 h-3.5" />
                              {downloadingOrderId === order.id
                                ? 'Generating PNG...'
                                : 'Download Order Sheet Image'}
                            </button>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-left text-slate-500 border-b border-slate-200">
                                  <th className="pb-2 font-medium">Product</th>
                                  <th className="pb-2 font-medium">SKU</th>
                                  <th className="pb-2 font-medium text-right">Qty</th>
                                  <th className="pb-2 font-medium text-right">Rate</th>
                                  <th className="pb-2 font-medium text-right">Line Total</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {items.map((item) => (
                                  <tr key={item.id}>
                                    <td className="py-2">
                                      <div className="flex items-center gap-2.5">
                                        <ProductImage
                                          src={
                                            item.imageUrl ||
                                            productImageById.get(item.productId) ||
                                            ''
                                          }
                                          alt={item.productName}
                                          sku={item.sku}
                                          className="w-11 h-9 rounded border border-slate-200 shrink-0"
                                        />
                                        <span className="font-medium text-slate-900">
                                          {item.productName}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2 font-mono text-slate-600">{item.sku}</td>
                                    <td className="py-2 text-right font-mono tabular-nums">
                                      {item.quantity} pcs
                                    </td>
                                    <td className="py-2 text-right font-mono tabular-nums">
                                      {formatCurrency(item.unitPrice, settings.currencySymbol)}
                                    </td>
                                    <td className="py-2 text-right font-mono font-semibold tabular-nums">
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
          </div>
        )}

        {/* TAB 6: SHOP SETTINGS */}
        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Shop Details & Contact Information
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Displayed on the login screen, catalog header, and wholesale order summaries.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Shop Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Currency Symbol
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  City / Location
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Shop Mobile Number
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Order Sheet Note (Optional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={dispatchNote}
                onChange={(e) => setDispatchNote(e.target.value)}
                placeholder="Optional note shown in Order Sheet summary"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                {savingSettings ? 'Saving Settings...' : 'Save Shop Settings'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <ProductFormModal
          open={productModalOpen}
          onClose={() => {
            setProductModalOpen(false);
            setEditingProduct(null);
          }}
          categories={categories}
          editingProduct={editingProduct}
          currencySymbol={settings.currencySymbol}
          onSave={handleSaveProduct}
        />
      )}
    </div>
  );
}
