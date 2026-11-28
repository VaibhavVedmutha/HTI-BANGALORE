import type { Timestamp } from 'firebase/firestore';

export type OrderStatus = 'pending' | 'confirmed' | 'packed' | 'dispatched' | 'cancelled';

export interface AllowedBuyer {
  id: string;
  phoneDigits: string;
  phoneE164: string;
  phoneHash: string;
  customerName: string;
  firmName: string;
  city: string;
  notes: string;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Product {
  id: string;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WholesaleOrder {
  id: string;
  orderNumber: string;
  buyerUid: string;
  buyerEmail: string;
  firmName: string;
  buyerName: string;
  phone: string;
  city: string;
  gstNumber: string;
  notes: string;
  status: OrderStatus;
  itemCount: number;
  totalPieces: number;
  totalAmount: number;
  stockDeducted: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderLineItem {
  id: string;
  orderId: string;
  buyerUid: string;
  productId: string;
  sku: string;
  productName: string;
  categoryName: string;
  unitPrice: number;
  packSize: number;
  quantity: number;
  lineTotal: number;
  createdAt?: Timestamp | null;
}

export interface StorefrontSettings {
  shopName: string;
  tagline: string;
  currencySymbol: string;
  dispatchNote: string;
  contactPhone: string;
  location: string;
  requirePasscode: boolean;
  passcodeHash: string;
  updatedAt?: Timestamp | null;
}

export interface AdminConfig {
  dealerPasscode: string;
  updatedAt?: Timestamp | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
