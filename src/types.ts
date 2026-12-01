export type OrderStatus = 'pending' | 'confirmed' | 'packed' | 'dispatched' | 'cancelled';

export interface AuthSession {
  token: string;
  role: 'admin' | 'customer';
  mobile: string;
  e164: string;
  operatorName?: string;
  customerName?: string;
  firmName?: string;
}

export interface AdminAccessPerson {
  id: string;
  fullName: string;
  personalPhone: string;
  designation: string;
  email: string;
  city: string;
  address: string;
  idReference: string;
  notes: string;
  isActive: boolean;
  grantedAt: string;
  updatedAt: string;
}

export interface AdminLoginLog {
  id: string;
  mobile: string;
  operatorName: string;
  status: 'success' | 'failed';
  reason: string;
  ipAddress: string;
  userAgent: string;
  timestamp: string;
}

export interface AllowedBuyer {
  id: string;
  phoneDigits: string;
  phoneE164: string;
  phoneHash: string;
  customerName: string;
  firmName: string;
  email: string;
  city: string;
  address: string;
  gstNumber: string;
  notes: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  loginCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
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
  createdAt?: string;
  updatedAt?: string;
}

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

export interface OrderLineItem {
  id: string;
  orderId: string;
  productId: string;
  sku: string;
  productName: string;
  categoryName: string;
  unitPrice: number;
  packSize: number;
  quantity: number;
  lineTotal: number;
  imageUrl?: string;
}

export interface WholesaleOrder {
  id: string;
  orderNumber: string;
  buyerPhoneDigits: string;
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
  items: OrderLineItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface StorefrontSettings {
  shopName: string;
  tagline: string;
  currencySymbol: string;
  dispatchNote: string;
  contactPhone: string;
  location: string;
  updatedAt?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
