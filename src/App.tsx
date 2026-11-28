/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ShoppingBag } from 'lucide-react';
import type {
  AdminConfig,
  AllowedBuyer,
  CartItem,
  Category,
  Product,
  StorefrontSettings,
  WholesaleOrder,
} from './types';
import {
  DEFAULT_STOREFRONT_SETTINGS,
  STARTER_CATEGORIES,
  STARTER_PRODUCTS,
} from './lib/catalogData';
import { auth, db, isOwnerAdminUser, signOutUser } from './lib/firebase';
import {
  subscribeAdminConfig,
  subscribeAllCategories,
  subscribeAllOrders,
  subscribeAllProducts,
  subscribeAllowedBuyers,
  subscribeBuyerAccessStatus,
  subscribeBuyerOrders,
  subscribePublicCategories,
  subscribePublicProducts,
  subscribeStorefrontSettings,
} from './lib/firestoreService';
import { AdminDashboard } from './components/AdminDashboard';
import {
  MobileAccessGate,
  type PermittedCustomerSession,
} from './components/MobileAccessGate';
import { OrderDrawer } from './components/OrderDrawer';
import { ViewerCatalog } from './components/ViewerCatalog';

type AppView = 'catalog' | 'orders' | 'admin';

const CUSTOMER_SESSION_KEY = 'hti_permitted_customer_session';

function loadStoredCustomerSession(): PermittedCustomerSession | null {
  try {
    const raw = sessionStorage.getItem(CUSTOMER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PermittedCustomerSession;
    if (parsed && parsed.phoneHash && parsed.local10) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function App() {
  const [view, setView] = useState<AppView>('catalog');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Permitted Customer Mobile session (verified live against Admin's permitted list)
  const [customerSession, setCustomerSession] = useState<PermittedCustomerSession | null>(
    loadStoredCustomerSession
  );

  // Live Firestore state
  const [publicCategories, setPublicCategories] = useState<Category[]>([]);
  const [publicProducts, setPublicProducts] = useState<Product[]>([]);
  const [adminCategories, setAdminCategories] = useState<Category[]>([]);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [allowedBuyers, setAllowedBuyers] = useState<AllowedBuyer[]>([]);
  const [allOrders, setAllOrders] = useState<WholesaleOrder[]>([]);
  const [buyerOrders, setBuyerOrders] = useState<WholesaleOrder[]>([]);
  const [liveSettings, setLiveSettings] = useState<StorefrontSettings | null>(null);
  const [adminConfig, setAdminConfig] = useState<AdminConfig | null>(null);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  // Wholesale Order Sheet Cart
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Track Firebase Auth + Admin check (Owner Email OR Admin Mobile OTP +918722263556)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      if (isOwnerAdminUser(nextUser)) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }
      const verified = Boolean(nextUser.emailVerified || nextUser.phoneNumber);
      if (!verified) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      try {
        const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(adminDoc.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Real-time revocation watch for active customer mobile session
  useEffect(() => {
    if (!customerSession) return;
    const unsub = subscribeBuyerAccessStatus(customerSession.phoneHash, (isActive) => {
      if (!isActive) {
        setCustomerSession(null);
        try {
          sessionStorage.removeItem(CUSTOMER_SESSION_KEY);
        } catch {
          // Ignore storage error
        }
      }
    });
    return () => unsub();
  }, [customerSession]);

  // Subscribe to Public Catalog (Viewer Panel)
  useEffect(() => {
    const unsubSettings = subscribeStorefrontSettings((s) => setLiveSettings(s));
    const unsubCats = subscribePublicCategories((cats) => {
      setPublicCategories(cats);
      setCatalogLoaded(true);
    });
    const unsubProds = subscribePublicProducts((prods) => {
      setPublicProducts(prods);
      setCatalogLoaded(true);
    });

    return () => {
      unsubSettings();
      unsubCats();
      unsubProds();
    };
  }, []);

  // Subscribe to Admin Collections when authenticated as Admin
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAdminCategories([]);
      setAdminProducts([]);
      setAllowedBuyers([]);
      setAllOrders([]);
      setAdminConfig(null);
      return;
    }

    const unsubCats = subscribeAllCategories(setAdminCategories);
    const unsubProds = subscribeAllProducts(setAdminProducts);
    const unsubBuyers = subscribeAllowedBuyers(setAllowedBuyers);
    const unsubOrders = subscribeAllOrders(setAllOrders);
    const unsubConfig = subscribeAdminConfig(setAdminConfig);

    return () => {
      unsubCats();
      unsubProds();
      unsubBuyers();
      unsubOrders();
      unsubConfig();
    };
  }, [authReady, user, isAdmin]);

  // Subscribe to Buyer's own submitted orders
  useEffect(() => {
    if (!authReady || !user || !(user.emailVerified || user.phoneNumber)) {
      setBuyerOrders([]);
      return;
    }
    const unsub = subscribeBuyerOrders(user.uid, setBuyerOrders);
    return () => unsub();
  }, [authReady, user]);

  // Merge live settings while overriding old default brand if not yet customized
  const settings = useMemo<StorefrontSettings>(() => {
    if (!liveSettings) return DEFAULT_STOREFRONT_SETTINGS;
    const isOldTemplate =
      liveSettings.shopName === 'HTI Wholesale' &&
      liveSettings.location === 'Ludhiana Knitwear Trade Hub, Punjab';
    if (isOldTemplate) {
      return {
        ...liveSettings,
        shopName: DEFAULT_STOREFRONT_SETTINGS.shopName,
        location: DEFAULT_STOREFRONT_SETTINGS.location,
        contactPhone: DEFAULT_STOREFRONT_SETTINGS.contactPhone,
        dispatchNote: '',
      };
    }
    return liveSettings;
  }, [liveSettings]);

  const isLiveCatalog =
    publicCategories.length > 0 ||
    publicProducts.length > 0 ||
    adminCategories.length > 0 ||
    adminProducts.length > 0;

  const viewerCategories = useMemo<Category[]>(
    () => (isLiveCatalog ? publicCategories : STARTER_CATEGORIES),
    [isLiveCatalog, publicCategories]
  );

  const viewerProducts = useMemo<Product[]>(
    () => (isLiveCatalog ? publicProducts : STARTER_PRODUCTS),
    [isLiveCatalog, publicProducts]
  );

  const dashboardCategories = useMemo<Category[]>(
    () => (isLiveCatalog ? adminCategories : STARTER_CATEGORIES),
    [isLiveCatalog, adminCategories]
  );

  const dashboardProducts = useMemo<Product[]>(
    () => (isLiveCatalog ? adminProducts : STARTER_PRODUCTS),
    [isLiveCatalog, adminProducts]
  );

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

  const handleCustomerGranted = (session: PermittedCustomerSession) => {
    setCustomerSession(session);
    try {
      sessionStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage failures
    }
    setView('catalog');
  };

  const handleExitSession = async () => {
    setCustomerSession(null);
    try {
      sessionStorage.removeItem(CUSTOMER_SESSION_KEY);
    } catch {
      // Ignore storage error
    }
    if (user) {
      await signOutUser();
    }
    setView('catalog');
  };

  const hasCatalogAccess = isAdmin || customerSession !== null;

  if (!authReady && !catalogLoaded) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  // Gate entire storefront unless Admin (OTP/Owner) OR Permitted Customer Mobile
  if (!hasCatalogAccess) {
    return (
      <MobileAccessGate
        settings={settings}
        initialTab={view === 'admin' ? 'admin' : 'customer'}
        onCustomerGranted={handleCustomerGranted}
        onAdminAuthenticated={() => setView('admin')}
      />
    );
  }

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
              onClick={() => void handleExitSession()}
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
        {view === 'admin' ? (
          <AdminDashboard
            user={user}
            isAdmin={isAdmin}
            categories={dashboardCategories}
            products={dashboardProducts}
            orders={allOrders}
            allowedBuyers={allowedBuyers}
            settings={settings}
            adminConfig={adminConfig}
            isLiveCatalog={isLiveCatalog}
            onExitAdmin={() => setView('catalog')}
            onCustomerGranted={handleCustomerGranted}
          />
        ) : (
          <ViewerCatalog
            activeSection={view === 'orders' ? 'orders' : 'catalog'}
            categories={viewerCategories}
            products={viewerProducts}
            settings={settings}
            cart={syncedCart}
            buyerOrders={buyerOrders}
            user={user}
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
        user={user}
        customerMobile={customerSession?.local10}
        isLiveCatalog={isLiveCatalog}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCart([])}
      />
    </div>
  );
}
