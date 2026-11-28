import type {
  AllowedBuyer,
  AuthSession,
  Category,
  OrderStatus,
  Product,
  ProductInput,
  StorefrontSettings,
  WholesaleOrder,
} from '../types';

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message =
      typeof data.error === 'string' ? data.error : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, data);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Public & Authentication Endpoints
// ---------------------------------------------------------------------------
export interface PublicInfoResponse {
  settings: StorefrontSettings;
  pinConfigured: boolean;
}

export function fetchPublicInfo(): Promise<PublicInfoResponse> {
  return apiRequest<PublicInfoResponse>('/api/public/info');
}

export function setupAdminPin(mobile: string, pin: string): Promise<AuthSession> {
  return apiRequest<AuthSession>('/api/admin/setup', {
    method: 'POST',
    body: { mobile, pin },
  });
}

export function loginAdminWithPin(mobile: string, pin: string): Promise<AuthSession> {
  return apiRequest<AuthSession>('/api/admin/login', {
    method: 'POST',
    body: { mobile, pin },
  });
}

export function loginCustomerWithMobile(mobile: string): Promise<AuthSession> {
  return apiRequest<AuthSession>('/api/customer/login', {
    method: 'POST',
    body: { mobile },
  });
}

// ---------------------------------------------------------------------------
// Protected Buyer / Shared Endpoints
// ---------------------------------------------------------------------------
export interface CatalogResponse {
  settings: StorefrontSettings;
  categories: Category[];
  products: Product[];
  myOrders: WholesaleOrder[];
}

export function fetchCatalog(token: string): Promise<CatalogResponse> {
  return apiRequest<CatalogResponse>('/api/catalog', { token });
}

export interface SubmitOrderPayload {
  firmName: string;
  buyerName: string;
  phone: string;
  city: string;
  gstNumber: string;
  notes: string;
  items: { productId: string; quantity: number }[];
}

export function submitOrderApi(
  token: string,
  payload: SubmitOrderPayload
): Promise<{ orderId: string; orderNumber: string; order: WholesaleOrder }> {
  return apiRequest('/api/orders', {
    method: 'POST',
    token,
    body: payload,
  });
}

// ---------------------------------------------------------------------------
// Admin-Only Endpoints
// ---------------------------------------------------------------------------
export interface AdminStateResponse {
  settings: StorefrontSettings;
  categories: Category[];
  products: Product[];
  allowedBuyers: AllowedBuyer[];
  orders: WholesaleOrder[];
  adminMobile: string;
}

export function fetchAdminState(token: string): Promise<AdminStateResponse> {
  return apiRequest<AdminStateResponse>('/api/admin/state', { token });
}

export function createCategoryApi(
  token: string,
  input: { name: string; description: string; sortOrder: number; isActive: boolean }
): Promise<Category> {
  return apiRequest<Category>('/api/admin/categories', {
    method: 'POST',
    token,
    body: input,
  });
}

export function updateCategoryApi(
  token: string,
  categoryId: string,
  patch: Partial<{ name: string; description: string; sortOrder: number; isActive: boolean }>
): Promise<Category> {
  return apiRequest<Category>(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export function deleteCategoryApi(token: string, categoryId: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
    token,
  });
}

export function createProductApi(token: string, input: ProductInput): Promise<Product> {
  return apiRequest<Product>('/api/admin/products', {
    method: 'POST',
    token,
    body: input,
  });
}

export function updateProductApi(
  token: string,
  productId: string,
  patch: Partial<ProductInput>
): Promise<Product> {
  return apiRequest<Product>(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export function deleteProductApi(token: string, productId: string): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
    token,
  });
}

export function addAllowedBuyerApi(
  token: string,
  input: { phone: string; customerName: string; firmName: string; city: string; notes: string }
): Promise<AllowedBuyer> {
  return apiRequest<AllowedBuyer>('/api/admin/buyers', {
    method: 'POST',
    token,
    body: input,
  });
}

export function toggleAllowedBuyerApi(
  token: string,
  buyerId: string,
  isActive: boolean
): Promise<AllowedBuyer> {
  return apiRequest<AllowedBuyer>(`/api/admin/buyers/${encodeURIComponent(buyerId)}`, {
    method: 'PATCH',
    token,
    body: { isActive },
  });
}

export function deleteAllowedBuyerApi(
  token: string,
  buyerId: string
): Promise<{ deleted: boolean }> {
  return apiRequest(`/api/admin/buyers/${encodeURIComponent(buyerId)}`, {
    method: 'DELETE',
    token,
  });
}

export function updateOrderApi(
  token: string,
  orderId: string,
  patch: { status: OrderStatus; deductStock?: boolean }
): Promise<WholesaleOrder> {
  return apiRequest<WholesaleOrder>(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export function updateSettingsApi(
  token: string,
  patch: Partial<Omit<StorefrontSettings, 'updatedAt'>>
): Promise<StorefrontSettings> {
  return apiRequest<StorefrontSettings>('/api/admin/settings', {
    method: 'PATCH',
    token,
    body: patch,
  });
}
