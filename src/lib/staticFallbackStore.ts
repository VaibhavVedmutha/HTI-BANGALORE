import type {
  AllowedBuyer,
  AuthSession,
  Category,
  OrderLineItem,
  OrderStatus,
  Product,
  ProductInput,
  StorefrontSettings,
  WholesaleOrder,
} from '../types';
import {
  DEFAULT_STOREFRONT_SETTINGS,
  generateSafeId,
  normalizePhoneInput,
  sanitizeColors,
  sanitizeQtyOptions,
  slugify,
  STARTER_CATEGORIES,
  STARTER_PRODUCTS,
} from './catalogData';

const ADMIN_MOBILE_LOCAL = '8722263556';
const ADMIN_MOBILE_DIGITS = '918722263556';
const ADMIN_MOBILE_E164 = '+918722263556';
const DATA_STORAGE_KEY = 'hti_static_catalog_v1';

interface StaticStoreData {
  adminPinCredential: { salt: string; hash: string } | null;
  settings: StorefrontSettings;
  categories: Category[];
  products: Product[];
  allowedBuyers: AllowedBuyer[];
  orders: WholesaleOrder[];
}

// Active sessions stay strictly in memory (never written to browser storage)
const activeMemorySessions = new Map<
  string,
  { role: 'admin' | 'customer'; mobileDigits: string }
>();

function randomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function derivePinHash(pin: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(value: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function createInitialData(): StaticStoreData {
  const now = new Date().toISOString();
  return {
    adminPinCredential: null,
    settings: { ...DEFAULT_STOREFRONT_SETTINGS, updatedAt: now },
    categories: STARTER_CATEGORIES.map((c) => ({ ...c, createdAt: now, updatedAt: now })),
    products: STARTER_PRODUCTS.map((p) => ({ ...p, createdAt: now, updatedAt: now })),
    allowedBuyers: [],
    orders: [],
  };
}

function readData(): StaticStoreData {
  try {
    const raw = window.localStorage.getItem(DATA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaticStoreData;
      if (parsed && Array.isArray(parsed.categories) && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial data if storage is blocked
  }
  const initial = createInitialData();
  writeData(initial);
  return initial;
}

function writeData(data: StaticStoreData): void {
  try {
    window.localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function createError(message: string, status: number, data: Record<string, unknown> = {}) {
  const err = new Error(message) as Error & { status: number; data: Record<string, unknown> };
  err.status = status;
  err.data = data;
  return err;
}

function assertSession(token: string, requireAdmin = false) {
  const sess = activeMemorySessions.get(token);
  if (!sess) throw createError('Session expired or invalid.', 401);
  if (requireAdmin && sess.role !== 'admin') {
    throw createError('Admin access denied.', 403);
  }
  if (sess.role === 'customer') {
    const data = readData();
    const activeBuyer = data.allowedBuyers.find(
      (b) => b.phoneDigits === sess.mobileDigits && b.isActive
    );
    if (!activeBuyer) {
      activeMemorySessions.delete(token);
      throw createError('Customer mobile access has been revoked.', 403);
    }
  }
  return sess;
}

export const staticFallback = {
  getPublicInfo() {
    const data = readData();
    return {
      settings: data.settings,
      pinConfigured: data.adminPinCredential !== null,
    };
  },

  async setupAdminPin(mobile: string, pin: string): Promise<AuthSession> {
    const data = readData();
    if (data.adminPinCredential !== null) {
      throw createError('Admin PIN is already configured.', 403);
    }
    const normalized = normalizePhoneInput(mobile);
    if (!normalized || normalized.digits !== ADMIN_MOBILE_DIGITS) {
      throw createError('Unauthorized admin mobile number.', 403);
    }
    if (!/^\d{6}$/.test(pin.trim())) {
      throw createError('Admin PIN must be a 6-digit number.', 400);
    }
    const salt = randomHex(16);
    const hash = await derivePinHash(pin.trim(), salt);
    data.adminPinCredential = { salt, hash };
    writeData(data);

    const token = `static_${randomHex(24)}`;
    activeMemorySessions.set(token, { role: 'admin', mobileDigits: ADMIN_MOBILE_DIGITS });
    return {
      token,
      role: 'admin',
      mobile: ADMIN_MOBILE_LOCAL,
      e164: ADMIN_MOBILE_E164,
    };
  },

  async loginAdminWithPin(mobile: string, pin: string): Promise<AuthSession> {
    const data = readData();
    const normalized = normalizePhoneInput(mobile);
    if (!normalized || normalized.digits !== ADMIN_MOBILE_DIGITS) {
      throw createError('Invalid admin mobile number or PIN.', 401);
    }
    if (!data.adminPinCredential) {
      throw createError(
        'Admin PIN has not been set up yet. Complete first-time PIN setup.',
        409,
        { needsSetup: true }
      );
    }
    const candidateHash = await derivePinHash(pin.trim(), data.adminPinCredential.salt);
    if (candidateHash !== data.adminPinCredential.hash) {
      throw createError('Invalid admin mobile number or PIN.', 401);
    }
    const token = `static_${randomHex(24)}`;
    activeMemorySessions.set(token, { role: 'admin', mobileDigits: ADMIN_MOBILE_DIGITS });
    return {
      token,
      role: 'admin',
      mobile: ADMIN_MOBILE_LOCAL,
      e164: ADMIN_MOBILE_E164,
    };
  },

  loginCustomerWithMobile(mobile: string): AuthSession {
    const data = readData();
    const normalized = normalizePhoneInput(mobile);
    if (!normalized) {
      throw createError('Enter a valid 10-digit mobile number.', 400);
    }
    if (normalized.digits === ADMIN_MOBILE_DIGITS) {
      throw createError(
        'Admin mobile detected. Please sign in on the Admin Login tab with your PIN.',
        403,
        { isAdminMobile: true }
      );
    }
    const buyer = data.allowedBuyers.find(
      (b) => b.phoneDigits === normalized.digits && b.isActive
    );
    if (!buyer) {
      throw createError(
        `Mobile number ${normalized.local10} is not permitted. Contact ${data.settings.shopName}, ${data.settings.location} (Mob: ${data.settings.contactPhone}) to authorize access.`,
        403
      );
    }
    const token = `static_${randomHex(24)}`;
    activeMemorySessions.set(token, { role: 'customer', mobileDigits: normalized.digits });
    return {
      token,
      role: 'customer',
      mobile: normalized.local10,
      e164: normalized.e164,
      customerName: buyer.customerName,
      firmName: buyer.firmName,
    };
  },

  getCatalog(token: string) {
    const sess = assertSession(token, false);
    const data = readData();
    return {
      settings: data.settings,
      categories: data.categories
        .filter((c) => c.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
      products: data.products
        .filter((p) => p.isVisible)
        .sort((a, b) => a.sku.localeCompare(b.sku)),
      myOrders:
        sess.role === 'admin'
          ? data.orders
          : data.orders.filter((o) => o.buyerPhoneDigits === sess.mobileDigits),
    };
  },

  submitOrder(
    token: string,
    payload: {
      firmName: string;
      buyerName: string;
      phone: string;
      city: string;
      gstNumber: string;
      notes: string;
      items: { productId: string; quantity: number }[];
    }
  ) {
    const sess = assertSession(token, false);
    const data = readData();
    const productMap = new Map(data.products.map((p) => [p.id, p]));
    const orderId = generateSafeId('ord');
    const orderNumber = `HTI-${Date.now().toString().slice(-6)}`;
    const items: OrderLineItem[] = [];

    for (const rawItem of payload.items) {
      const prod = productMap.get(rawItem.productId);
      const qty = Math.floor(Number(rawItem.quantity));
      if (!prod || !prod.isVisible || !Number.isFinite(qty) || qty < 1 || qty > prod.stockQty) {
        throw createError('One or more ordered quantities exceed available stock.', 400);
      }
      items.push({
        id: generateSafeId('itm'),
        orderId,
        productId: prod.id,
        sku: prod.sku,
        productName: prod.name,
        categoryName: prod.categoryName,
        unitPrice: prod.wholesalePrice,
        packSize: prod.packSize,
        quantity: qty,
        lineTotal: qty * prod.wholesalePrice,
      });
    }

    const now = new Date().toISOString();
    const order: WholesaleOrder = {
      id: orderId,
      orderNumber,
      buyerPhoneDigits: sess.mobileDigits,
      firmName: payload.firmName.trim().slice(0, 140),
      buyerName: payload.buyerName.trim().slice(0, 120),
      phone: payload.phone.trim().slice(0, 30),
      city: payload.city.trim().slice(0, 100),
      gstNumber: payload.gstNumber.trim().slice(0, 30),
      notes: payload.notes.trim().slice(0, 500),
      status: 'pending',
      itemCount: items.length,
      totalPieces: items.reduce((sum, i) => sum + i.quantity, 0),
      totalAmount: items.reduce((sum, i) => sum + i.lineTotal, 0),
      stockDeducted: false,
      items,
      createdAt: now,
      updatedAt: now,
    };

    data.orders.unshift(order);
    writeData(data);
    return { orderId, orderNumber, order };
  },

  getAdminState(token: string) {
    assertSession(token, true);
    const data = readData();
    return {
      settings: data.settings,
      categories: [...data.categories].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
      ),
      products: [...data.products].sort((a, b) => a.sku.localeCompare(b.sku)),
      allowedBuyers: data.allowedBuyers,
      orders: data.orders,
      adminMobile: ADMIN_MOBILE_LOCAL,
    };
  },

  createCategory(
    token: string,
    input: { name: string; description: string; sortOrder: number; isActive: boolean }
  ): Category {
    assertSession(token, true);
    const data = readData();
    const now = new Date().toISOString();
    const cat: Category = {
      id: generateSafeId('cat'),
      name: input.name.trim().slice(0, 80),
      slug: slugify(input.name),
      description: input.description.trim().slice(0, 300),
      sortOrder: Math.max(0, Math.min(1000, Math.floor(Number(input.sortOrder) || 0))),
      isActive: input.isActive !== false,
      createdAt: now,
      updatedAt: now,
    };
    data.categories.push(cat);
    writeData(data);
    return cat;
  },

  updateCategory(
    token: string,
    categoryId: string,
    patch: Partial<{ name: string; description: string; sortOrder: number; isActive: boolean }>
  ): Category {
    assertSession(token, true);
    const data = readData();
    const cat = data.categories.find((c) => c.id === categoryId);
    if (!cat) throw createError('Category not found.', 404);
    if (typeof patch.name === 'string' && patch.name.trim()) {
      cat.name = patch.name.trim().slice(0, 80);
      cat.slug = slugify(cat.name);
    }
    if (typeof patch.description === 'string') cat.description = patch.description.trim().slice(0, 300);
    if (patch.sortOrder !== undefined) cat.sortOrder = Math.max(0, Math.floor(patch.sortOrder));
    if (typeof patch.isActive === 'boolean') cat.isActive = patch.isActive;
    cat.updatedAt = new Date().toISOString();
    writeData(data);
    return cat;
  },

  deleteCategory(token: string, categoryId: string) {
    assertSession(token, true);
    const data = readData();
    if (data.products.some((p) => p.categoryId === categoryId)) {
      throw createError('Remove or reassign products in this category first.', 400);
    }
    data.categories = data.categories.filter((c) => c.id !== categoryId);
    writeData(data);
    return { deleted: true };
  },

  createProduct(token: string, input: ProductInput): Product {
    assertSession(token, true);
    const data = readData();
    const cat = data.categories.find((c) => c.id === input.categoryId);
    if (!cat) throw createError('Valid category required.', 400);
    const now = new Date().toISOString();
    const packSize = Math.max(1, Math.floor(input.packSize || 6));
    const product: Product = {
      id: generateSafeId('prod'),
      sku: input.sku.trim().slice(0, 40),
      name: input.name.trim().slice(0, 140),
      categoryId: cat.id,
      categoryName: cat.name,
      description: input.description.trim().slice(0, 600),
      fabric: input.fabric.trim().slice(0, 120),
      sizeRange: input.sizeRange.trim().slice(0, 80),
      colors: sanitizeColors(input.colors),
      wholesalePrice: Math.max(1, Math.round(input.wholesalePrice || 100)),
      mrp: Math.max(0, Math.round(input.mrp || 0)),
      packSize,
      minOrderQty: Math.max(1, Math.floor(input.minOrderQty || packSize)),
      stockQty: Math.max(0, Math.floor(input.stockQty || 0)),
      qtyOptions: sanitizeQtyOptions(input.qtyOptions, packSize),
      showStockQty: input.showStockQty !== false,
      isVisible: input.isVisible !== false,
      imageUrl: input.imageUrl.trim(),
      createdAt: now,
      updatedAt: now,
    };
    data.products.push(product);
    writeData(data);
    return product;
  },

  updateProduct(token: string, productId: string, patch: Partial<ProductInput>): Product {
    assertSession(token, true);
    const data = readData();
    const product = data.products.find((p) => p.id === productId);
    if (!product) throw createError('Product not found.', 404);
    if (patch.sku !== undefined) product.sku = patch.sku.trim().slice(0, 40);
    if (patch.name !== undefined) product.name = patch.name.trim().slice(0, 140);
    if (patch.categoryId !== undefined) {
      const cat = data.categories.find((c) => c.id === patch.categoryId);
      if (cat) {
        product.categoryId = cat.id;
        product.categoryName = cat.name;
      }
    }
    if (patch.description !== undefined) product.description = patch.description.trim().slice(0, 600);
    if (patch.fabric !== undefined) product.fabric = patch.fabric.trim().slice(0, 120);
    if (patch.sizeRange !== undefined) product.sizeRange = patch.sizeRange.trim().slice(0, 80);
    if (patch.colors !== undefined) product.colors = sanitizeColors(patch.colors);
    if (patch.wholesalePrice !== undefined)
      product.wholesalePrice = Math.max(1, Math.round(patch.wholesalePrice));
    if (patch.mrp !== undefined) product.mrp = Math.max(0, Math.round(patch.mrp));
    if (patch.packSize !== undefined) product.packSize = Math.max(1, Math.floor(patch.packSize));
    if (patch.minOrderQty !== undefined)
      product.minOrderQty = Math.max(1, Math.floor(patch.minOrderQty));
    if (patch.stockQty !== undefined) product.stockQty = Math.max(0, Math.floor(patch.stockQty));
    if (patch.qtyOptions !== undefined)
      product.qtyOptions = sanitizeQtyOptions(patch.qtyOptions, product.packSize);
    if (typeof patch.showStockQty === 'boolean') product.showStockQty = patch.showStockQty;
    if (typeof patch.isVisible === 'boolean') product.isVisible = patch.isVisible;
    if (patch.imageUrl !== undefined) product.imageUrl = patch.imageUrl.trim();
    product.updatedAt = new Date().toISOString();
    writeData(data);
    return product;
  },

  deleteProduct(token: string, productId: string) {
    assertSession(token, true);
    const data = readData();
    data.products = data.products.filter((p) => p.id !== productId);
    writeData(data);
    return { deleted: true };
  },

  async addAllowedBuyer(
    token: string,
    input: { phone: string; customerName: string; firmName: string; city: string; notes: string }
  ): Promise<AllowedBuyer> {
    assertSession(token, true);
    const normalized = normalizePhoneInput(input.phone);
    if (!normalized) throw createError('Enter a valid 10-digit mobile number.', 400);
    const data = readData();
    const now = new Date().toISOString();
    const existing = data.allowedBuyers.find((b) => b.phoneDigits === normalized.digits);
    if (existing) {
      existing.customerName = input.customerName.trim().slice(0, 120) || 'Wholesale Customer';
      existing.firmName = input.firmName.trim().slice(0, 140);
      existing.city = input.city.trim().slice(0, 100);
      existing.notes = input.notes.trim().slice(0, 300);
      existing.isActive = true;
      existing.updatedAt = now;
      writeData(data);
      return existing;
    }
    const buyer: AllowedBuyer = {
      id: normalized.digits,
      phoneDigits: normalized.digits,
      phoneE164: normalized.e164,
      phoneHash: await sha256Hex(normalized.digits),
      customerName: input.customerName.trim().slice(0, 120) || 'Wholesale Customer',
      firmName: input.firmName.trim().slice(0, 140),
      city: input.city.trim().slice(0, 100),
      notes: input.notes.trim().slice(0, 300),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    data.allowedBuyers.unshift(buyer);
    writeData(data);
    return buyer;
  },

  toggleAllowedBuyer(token: string, buyerId: string, isActive: boolean): AllowedBuyer {
    assertSession(token, true);
    const data = readData();
    const buyer = data.allowedBuyers.find((b) => b.id === buyerId);
    if (!buyer) throw createError('Customer record not found.', 404);
    buyer.isActive = isActive;
    buyer.updatedAt = new Date().toISOString();
    writeData(data);
    return buyer;
  },

  deleteAllowedBuyer(token: string, buyerId: string) {
    assertSession(token, true);
    const data = readData();
    data.allowedBuyers = data.allowedBuyers.filter((b) => b.id !== buyerId);
    writeData(data);
    return { deleted: true };
  },

  updateOrder(
    token: string,
    orderId: string,
    patch: { status: OrderStatus; deductStock?: boolean }
  ): WholesaleOrder {
    assertSession(token, true);
    const data = readData();
    const order = data.orders.find((o) => o.id === orderId);
    if (!order) throw createError('Order not found.', 404);
    order.status = patch.status;
    if (patch.deductStock && !order.stockDeducted) {
      for (const item of order.items) {
        const prod = data.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockQty = Math.max(0, prod.stockQty - item.quantity);
          prod.updatedAt = new Date().toISOString();
        }
      }
      order.stockDeducted = true;
    }
    order.updatedAt = new Date().toISOString();
    writeData(data);
    return order;
  },

  updateSettings(
    token: string,
    patch: Partial<Omit<StorefrontSettings, 'updatedAt'>>
  ): StorefrontSettings {
    assertSession(token, true);
    const data = readData();
    data.settings = {
      ...data.settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    writeData(data);
    return data.settings;
  },
};
