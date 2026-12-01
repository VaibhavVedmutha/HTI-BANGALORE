/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type {
  AdminAccessPerson,
  AdminLoginLog,
  AllowedBuyer,
  AuthSession,
  CartItem,
  Category,
  Product,
  StorefrontSettings,
  WholesaleOrder,
} from './types';
import {
  ApiError,
  fetchAdminState,
  fetchCatalog,
  fetchPublicInfo,
} from './lib/apiClient';
import { DEFAULT_STOREFRONT_SETTINGS } from './lib/catalogData';
import { AdminDashboard } from './components/AdminDashboard';
import { MobileAccessGate } from './components/MobileAccessGate';
import { OrderDrawer } from './components/OrderDrawer';
import { ViewerCatalog } from './components/ViewerCatalog';

type AppView = 'catalog' | 'orders' | 'admin';

export default function App() {
  const [view, setView] = useState<AppView>('catalog');
  // Session token is kept strictly in memory (never localStorage/sessionStorage)
  const [session, setSession] = useState<AuthSession | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');

  // Public bootstrap info
  const [bootstrapped, setBootstrapped] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(true);
  const [settings, setSettings] = useState<StorefrontSettings>(DEFAULT_STOREFRONT_SETTINGS);

  // Live portal state from server.ts
  const [viewerCategories, setViewerCategories] = useState<Category[]>([]);
  const [viewerProducts, setViewerProducts] = useState<Product[]>([]);
  const [adminCategories, setAdminCategories] = useState<Category[]>([]);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [allowedBuyers, setAllowedBuyers] = useState<AllowedBuyer[]>([]);
  const [adminAccessPeople, setAdminAccessPeople] = useState<AdminAccessPerson[]>([]);
  const [adminLoginLogs, setAdminLoginLogs] = useState<AdminLoginLog[]>([]);
  const [allOrders, setAllOrders] = useState<WholesaleOrder[]>([]);
  const [buyerOrders, setBuyerOrders] = useState<WholesaleOrder[]>([]);
  const [adminMobile, setAdminMobile] = useState('8722263556');

  // Wholesale Order Sheet Cart
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Bootstrap shop info + whether Admin PIN is configured
  useEffect(() => {
    let active = true;
    fetchPublicInfo()
      .then((info) => {
        if (!active) return;
        setSettings(info.settings);
        setPinConfigured(info.pinConfigured);
      })
      .catch(() => {
        // Fallback to defaults if server is temporarily restarting
      })
      .finally(() => {
        if (active) setBootstrapped(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load authorized portal state based on session role
  const refreshPortalData = useCallback(async () => {
    if (!session) return;
    try {
      if (session.role === 'admin') {
        const [adminState, catalogState] = await Promise.all([
          fetchAdminState(session.token),
          fetchCatalog(session.token),
        ]);
        setSettings(adminState.settings);
        setAdminCategories(adminState.categories);
        setAdminProducts(adminState.products);
        setAllowedBuyers(adminState.allowedBuyers);
        setAdminAccessPeople(adminState.adminAccessPeople || []);
        setAdminLoginLogs(adminState.adminLoginLogs || []);
        setAllOrders(adminState.orders);
        setAdminMobile(adminState.adminMobile);
        setViewerCategories(catalogState.categories);
        setViewerProducts(catalogState.products);
        setBuyerOrders(catalogState.myOrders);
      } else {
        const catalogState = await fetchCatalog(session.token);
        setSettings(catalogState.settings);
        setViewerCategories(catalogState.categories);
        setViewerProducts(catalogState.products);
        setBuyerOrders(catalogState.myOrders);
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setSession(null);
        setCart([]);
        setCartOpen(false);
        setView('catalog');
        setSessionNotice(
          err.message || 'Your session has ended. Please sign in again.'
        );
      }
    }
  }, [session]);

  // Fetch on login and keep viewer synced with admin stock/revocation updates
  useEffect(() => {
    if (!session) return;
    void refreshPortalData();

    const interval = window.setInterval(() => {
      void refreshPortalData();
    }, 10000);

    const handleFocus = () => {
      void refreshPortalData();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [session, refreshPortalData]);

  const syncedCart = useMemo<CartItem[]>(() => {
    const map = new Map(viewerProducts.map((p) => [p.id, p]));
    return cart
      .map((item) => {
        const latest = map.get(item.product.id);
        if (!latest) return item;
        return {
          product: latest,
          quantity: Math.min(item.quantity, Math.max(latest.minOrderQty, latest.stockQty)),
        };
      })
      .filter((item) => item.product.stockQty > 0);
  }, [cart, viewerProducts]);

  const totalCartPieces = useMemo(
    () => syncedCart.reduce((sum, item) => sum + item.quantity, 0),
    [syncedCart]
  );

  const handleAddToCart = (product: Product, quantity: number) => {
    setCart((prev) => {
      const existingIndex = prev.findIndex((i) => i.product.id === product.id);
      if (existingIndex >= 0) {
        const next = [...prev];
        const combined = Math.min(product.stockQty, next[existingIndex].quantity + quantity);
        next[existingIndex] = { product, quantity: combined };
        return next;
      }
      return [...prev, { product, quantity: Math.min(product.stockQty, quantity) }];
    });
  };

  const handleUpdateCartQty = (productId: string, nextQty: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.max(1, Math.min(item.product.stockQty, nextQty)) }
          : item
      )
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleAuthenticated = (nextSession: AuthSession) => {
    setSessionNotice('');
    setSession(nextSession);
    setView(nextSession.role === 'admin' ? 'admin' : 'catalog');
  };

  const handleLogout = () => {
    setSession(null);
    setSessionNotice('');
    setCart([]);
    setCartOpen(false);
    setViewerCategories([]);
    setViewerProducts([]);
    setAdminCategories([]);
    setAdminProducts([]);
    setAllowedBuyers([]);
    setAdminAccessPeople([]);
    setAdminLoginLogs([]);
    setAllOrders([]);
    setBuyerOrders([]);
    setView('catalog');
  };

  if (!bootstrapped) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!session) {
    return (
      <MobileAccessGate
        settings={settings}
        pinConfigured={pinConfigured}
        notice={sessionNotice}
        initialTab="customer"
        onAuthenticated={handleAuthenticated}
        onPinConfigured={() => setPinConfigured(true)}
      />
    );
  }

  const isAdmin = session.role === 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single Text Element Wordmark */}
          <button
            type="button"
            onClick={() => setView('catalog')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.shopName}
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            className="flex items-center gap-6 text-sm font-medium text-slate-600 overflow-x-auto"
            aria-label="Primary navigation"
          >
            <button
              type="button"
              onClick={() => setView('catalog')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'catalog'
                  ? 'border-[#0F4C81] text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => setView('orders')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'orders'
                  ? 'border-[#0F4C81] text-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              My Orders
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'admin'
                    ? 'border-[#0F4C81] text-slate-900'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                Admin Panel
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Logout
            </button>
          </nav>

          {/* Zone 3: 1 Primary CTA Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                Order Sheet{totalCartPieces > 0 ? ` (${totalCartPieces})` : ''}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area (Footer removed as requested) */}
      <div className="flex-1">
        {view === 'admin' && isAdmin ? (
          <AdminDashboard
            session={session}
            adminMobile={adminMobile}
            categories={adminCategories}
            products={adminProducts}
            orders={allOrders}
            allowedBuyers={allowedBuyers}
            adminAccessPeople={adminAccessPeople}
            adminLoginLogs={adminLoginLogs}
            settings={settings}
            onRefresh={refreshPortalData}
            onExitAdmin={() => setView('catalog')}
            onLogout={handleLogout}
          />
        ) : (
          <ViewerCatalog
            activeSection={view === 'orders' ? 'orders' : 'catalog'}
            categories={viewerCategories}
            products={viewerProducts}
            settings={settings}
            cart={syncedCart}
            buyerOrders={buyerOrders}
            session={session}
            onAddToCart={handleAddToCart}
            onOpenCart={() => setCartOpen(true)}
          />
        )}
      </div>

      {/* Slide-Over Wholesale Order Sheet */}
      <OrderDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={syncedCart}
        settings={settings}
        session={session}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
        onOrderSubmitted={() => void refreshPortalData()}
      />
    </div>
  );
}
