import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AdminConfig,
  AllowedBuyer,
  CartItem,
  Category,
  OrderLineItem,
  OrderStatus,
  Product,
  StorefrontSettings,
  WholesaleOrder,
} from '../types';
import {
  DEFAULT_DEALER_PASSCODE,
  DEFAULT_STOREFRONT_SETTINGS,
  generateSafeId,
  normalizePhoneInput,
  sanitizeColors,
  sanitizeQtyOptions,
  sha256Hex,
  slugify,
  STARTER_CATEGORIES,
  STARTER_PRODUCTS,
} from './catalogData';
import { db, handleFirestoreError, OperationType } from './firebase';

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------
export function subscribePublicCategories(
  onData: (categories: Category[]) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(collection(db, path), where('isActive', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Category)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAllCategories(
  onData: (categories: Category[]) => void
): Unsubscribe {
  const path = 'categories';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Category)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribePublicProducts(
  onData: (products: Product[]) => void
): Unsubscribe {
  const path = 'products';
  const q = query(collection(db, path), where('isVisible', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Product)
        .sort((a, b) => a.sku.localeCompare(b.sku));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAllProducts(
  onData: (products: Product[]) => void
): Unsubscribe {
  const path = 'products';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Product)
        .sort((a, b) => a.sku.localeCompare(b.sku));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeStorefrontSettings(
  onData: (settings: StorefrontSettings | null) => void
): Unsubscribe {
  const path = 'settings/storefront';
  return onSnapshot(
    doc(db, 'settings', 'storefront'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as StorefrontSettings) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeAdminConfig(
  onData: (config: AdminConfig | null) => void
): Unsubscribe {
  const path = 'settings/adminConfig';
  return onSnapshot(
    doc(db, 'settings', 'adminConfig'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as AdminConfig) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeAllOrders(
  onData: (orders: WholesaleOrder[]) => void
): Unsubscribe {
  const path = 'orders';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as WholesaleOrder)
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          return tB - tA;
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeBuyerOrders(
  buyerUid: string,
  onData: (orders: WholesaleOrder[]) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('buyerUid', '==', buyerUid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as WholesaleOrder)
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          return tB - tA;
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function fetchOrderItems(
  orderId: string,
  buyerUid?: string
): Promise<OrderLineItem[]> {
  const path = `orders/${orderId}/items`;
  try {
    const ref = collection(db, 'orders', orderId, 'items');
    const q = buyerUid ? query(ref, where('buyerUid', '==', buyerUid)) : ref;
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as OrderLineItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Seed Initial HTI Wholesale Catalog (Admin Only)
// ---------------------------------------------------------------------------
export async function seedInitialCatalog(): Promise<void> {
  const path = 'seed_batch';
  try {
    const batch = writeBatch(db);
    const passcodeHash = await sha256Hex(DEFAULT_DEALER_PASSCODE);

    for (const cat of STARTER_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const prod of STARTER_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        ...prod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'settings', 'storefront'), {
      ...DEFAULT_STOREFRONT_SETTINGS,
      passcodeHash,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'settings', 'adminConfig'), {
      dealerPasscode: DEFAULT_DEALER_PASSCODE,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Category Mutations (Admin Only)
// ---------------------------------------------------------------------------
export interface CategoryInput {
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export async function createCategory(input: CategoryInput): Promise<string> {
  const id = generateSafeId('cat');
  const path = `categories/${id}`;
  const cleanName = input.name.trim().slice(0, 80);
  const payload = {
    id,
    name: cleanName,
    slug: slugify(cleanName),
    description: input.description.trim().slice(0, 300),
    sortOrder: Math.max(0, Math.min(1000, Math.floor(Number(input.sortOrder) || 0))),
    isActive: Boolean(input.isActive),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'categories', id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCategory(
  categoryId: string,
  input: Partial<CategoryInput>
): Promise<void> {
  const path = `categories/${categoryId}`;
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (input.name !== undefined) {
    const cleanName = input.name.trim().slice(0, 80);
    patch.name = cleanName;
    patch.slug = slugify(cleanName);
  }
  if (input.description !== undefined) {
    patch.description = input.description.trim().slice(0, 300);
  }
  if (input.sortOrder !== undefined) {
    patch.sortOrder = Math.max(0, Math.min(1000, Math.floor(Number(input.sortOrder) || 0)));
  }
  if (input.isActive !== undefined) {
    patch.isActive = Boolean(input.isActive);
  }

  try {
    await updateDoc(doc(db, 'categories', categoryId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Product Mutations (Admin Only)
// ---------------------------------------------------------------------------
export interface ProductInput {
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description: string;
  fabric: string;
  sizeRange: string;
  colors: string[];
  wholesalePrice: number;
  mrp: number;
  packSize: number;
  minOrderQty: number;
  stockQty: number;
  qtyOptions: number[];
  showStockQty: boolean;
  isVisible: boolean;
  imageUrl: string;
}

function buildSanitizedProductFields(input: ProductInput) {
  const packSize = Math.max(1, Math.min(500, Math.floor(Number(input.packSize) || 6)));
  const minOrderQty = Math.max(1, Math.min(10000, Math.floor(Number(input.minOrderQty) || packSize)));
  const stockQty = Math.max(0, Math.min(1000000, Math.floor(Number(input.stockQty) || 0)));
  const wholesalePrice = Math.max(1, Math.min(1000000, Math.round(Number(input.wholesalePrice) || 100)));
  const mrp = Math.max(0, Math.min(1000000, Math.round(Number(input.mrp) || 0)));

  return {
    sku: input.sku.trim().slice(0, 40) || `HTI-${Date.now().toString().slice(-4)}`,
    name: input.name.trim().slice(0, 140),
    categoryId: input.categoryId.trim().slice(0, 128),
    categoryName: input.categoryName.trim().slice(0, 80),
    description: input.description.trim().slice(0, 600),
    fabric: input.fabric.trim().slice(0, 120),
    sizeRange: input.sizeRange.trim().slice(0, 80),
    colors: sanitizeColors(input.colors),
    wholesalePrice,
    mrp,
    packSize,
    minOrderQty,
    stockQty,
    qtyOptions: sanitizeQtyOptions(input.qtyOptions, packSize),
    showStockQty: Boolean(input.showStockQty),
    isVisible: Boolean(input.isVisible),
    imageUrl: input.imageUrl.trim().slice(0, 150000),
  };
}

export async function createProduct(input: ProductInput): Promise<string> {
  const id = generateSafeId('prod');
  const path = `products/${id}`;
  const fields = buildSanitizedProductFields(input);

  try {
    await setDoc(doc(db, 'products', id), {
      id,
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProduct(
  productId: string,
  input: ProductInput
): Promise<void> {
  const path = `products/${productId}`;
  const fields = buildSanitizedProductFields(input);

  try {
    await updateDoc(doc(db, 'products', productId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function quickUpdateProductQty(
  productId: string,
  patch: {
    stockQty?: number;
    qtyOptions?: number[];
    packSize?: number;
    minOrderQty?: number;
    showStockQty?: boolean;
    isVisible?: boolean;
  }
): Promise<void> {
  const path = `products/${productId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.stockQty !== undefined) {
    payload.stockQty = Math.max(0, Math.min(1000000, Math.floor(Number(patch.stockQty) || 0)));
  }
  if (patch.packSize !== undefined) {
    payload.packSize = Math.max(1, Math.min(500, Math.floor(Number(patch.packSize) || 6)));
  }
  if (patch.minOrderQty !== undefined) {
    payload.minOrderQty = Math.max(1, Math.min(10000, Math.floor(Number(patch.minOrderQty) || 1)));
  }
  if (patch.qtyOptions !== undefined) {
    payload.qtyOptions = sanitizeQtyOptions(patch.qtyOptions, patch.packSize ?? 6);
  }
  if (patch.showStockQty !== undefined) {
    payload.showStockQty = Boolean(patch.showStockQty);
  }
  if (patch.isVisible !== undefined) {
    payload.isVisible = Boolean(patch.isVisible);
  }

  try {
    await updateDoc(doc(db, 'products', productId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Orders Mutations
// ---------------------------------------------------------------------------
export interface OrderSubmissionInput {
  buyerUid: string;
  buyerEmail: string;
  firmName: string;
  buyerName: string;
  phone: string;
  city: string;
  gstNumber: string;
  notes: string;
  items: CartItem[];
}

export async function submitWholesaleOrder(
  input: OrderSubmissionInput
): Promise<{ orderId: string; orderNumber: string }> {
  const orderId = generateSafeId('ord');
  const orderNumber = `HTI-${Date.now().toString().slice(-6)}`;
  const path = `orders/${orderId}`;

  const totalPieces = input.items.reduce((sum, i) => sum + i.quantity, 0);
  const totalAmount = input.items.reduce(
    (sum, i) => sum + i.quantity * i.product.wholesalePrice,
    0
  );

  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), {
    id: orderId,
    orderNumber,
    buyerUid: input.buyerUid,
    buyerEmail: input.buyerEmail.trim().slice(0, 200),
    firmName: input.firmName.trim().slice(0, 140),
    buyerName: input.buyerName.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 30),
    city: input.city.trim().slice(0, 100),
    gstNumber: input.gstNumber.trim().slice(0, 30),
    notes: input.notes.trim().slice(0, 500),
    status: 'pending' as OrderStatus,
    itemCount: input.items.length,
    totalPieces,
    totalAmount,
    stockDeducted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const cartItem of input.items) {
    const itemId = generateSafeId('itm');
    batch.set(doc(db, 'orders', orderId, 'items', itemId), {
      id: itemId,
      orderId,
      buyerUid: input.buyerUid,
      productId: cartItem.product.id,
      sku: cartItem.product.sku.slice(0, 40),
      productName: cartItem.product.name.slice(0, 140),
      categoryName: cartItem.product.categoryName.slice(0, 80),
      unitPrice: cartItem.product.wholesalePrice,
      packSize: cartItem.product.packSize,
      quantity: cartItem.quantity,
      lineTotal: cartItem.quantity * cartItem.product.wholesalePrice,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { orderId, orderNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  options?: { deductItems?: OrderLineItem[]; currentProducts?: Product[] }
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    const shouldDeduct = Boolean(
      options?.deductItems && options.deductItems.length > 0 && options.currentProducts
    );

    batch.update(doc(db, 'orders', orderId), {
      status,
      ...(shouldDeduct ? { stockDeducted: true } : {}),
      updatedAt: serverTimestamp(),
    });

    if (shouldDeduct && options?.deductItems && options.currentProducts) {
      const productMap = new Map(options.currentProducts.map((p) => [p.id, p]));
      for (const item of options.deductItems) {
        const prod = productMap.get(item.productId);
        if (prod) {
          const nextStock = Math.max(0, prod.stockQty - item.quantity);
          batch.update(doc(db, 'products', prod.id), {
            stockQty: nextStock,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Storefront Settings & Passcode Mutations (Admin Only)
// ---------------------------------------------------------------------------
export async function saveStorefrontAndAdminConfig(input: {
  shopName: string;
  tagline: string;
  currencySymbol: string;
  dispatchNote: string;
  contactPhone: string;
  location: string;
  requirePasscode: boolean;
  dealerPasscode: string;
}): Promise<void> {
  const path = 'settings/storefront';
  const cleanPasscode = input.dealerPasscode.trim().slice(0, 40) || DEFAULT_DEALER_PASSCODE;
  const passcodeHash = await sha256Hex(cleanPasscode);

  const batch = writeBatch(db);
  batch.set(doc(db, 'settings', 'storefront'), {
    shopName: input.shopName.trim().slice(0, 80) || 'HTI Wholesale',
    tagline: input.tagline.trim().slice(0, 200),
    currencySymbol: input.currencySymbol.trim().slice(0, 6) || '₹',
    dispatchNote: input.dispatchNote.trim().slice(0, 160),
    contactPhone: input.contactPhone.trim().slice(0, 30),
    location: input.location.trim().slice(0, 120),
    requirePasscode: Boolean(input.requirePasscode),
    passcodeHash,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'settings', 'adminConfig'), {
    dealerPasscode: cleanPasscode,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Permitted Customer Mobiles (Admin-managed Split Collection)
// ---------------------------------------------------------------------------
export function subscribeAllowedBuyers(
  onData: (buyers: AllowedBuyer[]) => void
): Unsubscribe {
  const path = 'allowedBuyers';
  return onSnapshot(
    collection(db, path),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as AllowedBuyer)
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() ?? 0;
          const tB = b.createdAt?.toMillis?.() ?? 0;
          return tB - tA;
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function checkCustomerMobilePermitted(rawPhone: string): Promise<{
  valid: boolean;
  permitted: boolean;
  digits: string;
  e164: string;
  local10: string;
  phoneHash: string;
}> {
  const normalized = normalizePhoneInput(rawPhone);
  if (!normalized) {
    return {
      valid: false,
      permitted: false,
      digits: '',
      e164: '',
      local10: '',
      phoneHash: '',
    };
  }
  const phoneHash = await sha256Hex(normalized.digits);
  const path = `buyerAccess/${phoneHash}`;
  try {
    const snap = await getDoc(doc(db, 'buyerAccess', phoneHash));
    const permitted = snap.exists() && Boolean((snap.data() as { isActive?: boolean }).isActive);
    return {
      valid: true,
      permitted,
      digits: normalized.digits,
      e164: normalized.e164,
      local10: normalized.local10,
      phoneHash,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeBuyerAccessStatus(
  phoneHash: string,
  onStatus: (isActive: boolean) => void
): Unsubscribe {
  const path = `buyerAccess/${phoneHash}`;
  return onSnapshot(
    doc(db, 'buyerAccess', phoneHash),
    (snap) => {
      const active = snap.exists() && Boolean((snap.data() as { isActive?: boolean }).isActive);
      onStatus(active);
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export interface AllowedBuyerInput {
  phone: string;
  customerName: string;
  firmName: string;
  city: string;
  notes: string;
}

export async function addAllowedBuyer(input: AllowedBuyerInput): Promise<string> {
  const normalized = normalizePhoneInput(input.phone);
  if (!normalized) {
    throw new Error('Enter a valid 10-digit mobile number.');
  }
  const phoneHash = await sha256Hex(normalized.digits);
  const path = `allowedBuyers/${normalized.digits}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'allowedBuyers', normalized.digits), {
    id: normalized.digits,
    phoneDigits: normalized.digits,
    phoneE164: normalized.e164,
    phoneHash,
    customerName: input.customerName.trim().slice(0, 120) || 'Wholesale Customer',
    firmName: input.firmName.trim().slice(0, 140),
    city: input.city.trim().slice(0, 100),
    notes: input.notes.trim().slice(0, 300),
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'buyerAccess', phoneHash), {
    hash: phoneHash,
    isActive: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return normalized.digits;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleAllowedBuyerActive(
  buyer: AllowedBuyer,
  nextActive: boolean
): Promise<void> {
  const path = `allowedBuyers/${buyer.id}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'allowedBuyers', buyer.id), {
    isActive: nextActive,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'buyerAccess', buyer.phoneHash), {
    hash: buyer.phoneHash,
    isActive: nextActive,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAllowedBuyer(buyer: AllowedBuyer): Promise<void> {
  const path = `allowedBuyers/${buyer.id}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'allowedBuyers', buyer.id));
  batch.delete(doc(db, 'buyerAccess', buyer.phoneHash));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

