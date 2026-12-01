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
import { staticFallback } from './staticFallbackStore';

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

// Automatically flips to true only when running on static-only hosts (e.g. GitHub Pages)
// where Express /api/* routes are not present.
let useStaticMode = false;

function wrapStaticError(err: unknown): never {
  if (err instanceof ApiError) throw err;
  const e = err as Error & { status?: number; data?: Record<string, unknown> };
  throw new ApiError(e.message || 'Operation failed.', e.status || 400, e.data || {});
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

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await response.json().catch(() => ({}))) as Record<string, unknown>)
    : {};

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

export async function fetchPublicInfo(): Promise<PublicInfoResponse> {
  try {
    const response = await fetch('/api/public/info');
    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('application/json')) {
      useStaticMode = false;
      return (await response.json()) as PublicInfoResponse;
    }
  } catch {
    // Network error / static host without backend
  }
  useStaticMode = true;
  return staticFallback.getPublicInfo();
}

export async function setupAdminPin(
  mobile: string,
  pin: string,
  operatorName?: string
): Promise<AuthSession> {
  if (useStaticMode) {
    try {
      return await staticFallback.setupAdminPin(mobile, pin, operatorName);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AuthSession>('/api/admin/setup', {
    method: 'POST',
    body: { mobile, pin, operatorName },
  });
}

export async function loginAdminWithPin(
  mobile: string,
  pin: string,
  operatorName?: string
): Promise<AuthSession> {
  if (useStaticMode) {
    try {
      return await staticFallback.loginAdminWithPin(mobile, pin, operatorName);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AuthSession>('/api/admin/login', {
    method: 'POST',
    body: { mobile, pin, operatorName },
  });
}

export async function loginCustomerWithMobile(mobile: string): Promise<AuthSession> {
  if (useStaticMode) {
    try {
      return staticFallback.loginCustomerWithMobile(mobile);
    } catch (err) {
      wrapStaticError(err);
    }
  }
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

export async function fetchCatalog(token: string): Promise<CatalogResponse> {
  if (useStaticMode) {
    try {
      return staticFallback.getCatalog(token);
    } catch (err) {
      wrapStaticError(err);
    }
  }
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

export async function submitOrderApi(
  token: string,
  payload: SubmitOrderPayload
): Promise<{ orderId: string; orderNumber: string; order: WholesaleOrder }> {
  if (useStaticMode) {
    try {
      return staticFallback.submitOrder(token, payload);
    } catch (err) {
      wrapStaticError(err);
    }
  }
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
  adminAccessPeople: AdminAccessPerson[];
  adminLoginLogs: AdminLoginLog[];
  orders: WholesaleOrder[];
  adminMobile: string;
}

export async function fetchAdminState(token: string): Promise<AdminStateResponse> {
  if (useStaticMode) {
    try {
      return staticFallback.getAdminState(token);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AdminStateResponse>('/api/admin/state', { token });
}

export async function createCategoryApi(
  token: string,
  input: { name: string; description: string; sortOrder: number; isActive: boolean }
): Promise<Category> {
  if (useStaticMode) {
    try {
      return staticFallback.createCategory(token, input);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<Category>('/api/admin/categories', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function updateCategoryApi(
  token: string,
  categoryId: string,
  patch: Partial<{ name: string; description: string; sortOrder: number; isActive: boolean }>
): Promise<Category> {
  if (useStaticMode) {
    try {
      return staticFallback.updateCategory(token, categoryId, patch);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<Category>(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export async function deleteCategoryApi(
  token: string,
  categoryId: string
): Promise<{ deleted: boolean }> {
  if (useStaticMode) {
    try {
      return staticFallback.deleteCategory(token, categoryId);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function createProductApi(token: string, input: ProductInput): Promise<Product> {
  if (useStaticMode) {
    try {
      return staticFallback.createProduct(token, input);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<Product>('/api/admin/products', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function updateProductApi(
  token: string,
  productId: string,
  patch: Partial<ProductInput>
): Promise<Product> {
  if (useStaticMode) {
    try {
      return staticFallback.updateProduct(token, productId, patch);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<Product>(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export async function deleteProductApi(
  token: string,
  productId: string
): Promise<{ deleted: boolean }> {
  if (useStaticMode) {
    try {
      return staticFallback.deleteProduct(token, productId);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function addAllowedBuyerApi(
  token: string,
  input: {
    phone: string;
    customerName: string;
    firmName: string;
    email: string;
    city: string;
    address: string;
    gstNumber: string;
    notes: string;
  }
): Promise<AllowedBuyer> {
  if (useStaticMode) {
    try {
      return await staticFallback.addAllowedBuyer(token, input);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AllowedBuyer>('/api/admin/buyers', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function toggleAllowedBuyerApi(
  token: string,
  buyerId: string,
  isActive: boolean
): Promise<AllowedBuyer> {
  if (useStaticMode) {
    try {
      return staticFallback.toggleAllowedBuyer(token, buyerId, isActive);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AllowedBuyer>(`/api/admin/buyers/${encodeURIComponent(buyerId)}`, {
    method: 'PATCH',
    token,
    body: { isActive },
  });
}

export async function deleteAllowedBuyerApi(
  token: string,
  buyerId: string
): Promise<{ deleted: boolean }> {
  if (useStaticMode) {
    try {
      return staticFallback.deleteAllowedBuyer(token, buyerId);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest(`/api/admin/buyers/${encodeURIComponent(buyerId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function addAdminAccessPersonApi(
  token: string,
  input: {
    fullName: string;
    personalPhone: string;
    designation: string;
    email: string;
    city: string;
    address: string;
    idReference: string;
    notes: string;
  }
): Promise<AdminAccessPerson> {
  if (useStaticMode) {
    try {
      return staticFallback.addAdminAccessPerson(token, input);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AdminAccessPerson>('/api/admin/access-people', {
    method: 'POST',
    token,
    body: input,
  });
}

export async function toggleAdminAccessPersonApi(
  token: string,
  personId: string,
  isActive: boolean
): Promise<AdminAccessPerson> {
  if (useStaticMode) {
    try {
      return staticFallback.toggleAdminAccessPerson(token, personId, isActive);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<AdminAccessPerson>(
    `/api/admin/access-people/${encodeURIComponent(personId)}`,
    {
      method: 'PATCH',
      token,
      body: { isActive },
    }
  );
}

export async function deleteAdminAccessPersonApi(
  token: string,
  personId: string
): Promise<{ deleted: boolean }> {
  if (useStaticMode) {
    try {
      return staticFallback.deleteAdminAccessPerson(token, personId);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest(`/api/admin/access-people/${encodeURIComponent(personId)}`, {
    method: 'DELETE',
    token,
  });
}

export async function updateOrderApi(
  token: string,
  orderId: string,
  patch: { status: OrderStatus; deductStock?: boolean }
): Promise<WholesaleOrder> {
  if (useStaticMode) {
    try {
      return staticFallback.updateOrder(token, orderId, patch);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<WholesaleOrder>(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    token,
    body: patch,
  });
}

export async function updateSettingsApi(
  token: string,
  patch: Partial<Omit<StorefrontSettings, 'updatedAt'>>
): Promise<StorefrontSettings> {
  if (useStaticMode) {
    try {
      return staticFallback.updateSettings(token, patch);
    } catch (err) {
      wrapStaticError(err);
    }
  }
  return apiRequest<StorefrontSettings>('/api/admin/settings', {
    method: 'PATCH',
    token,
    body: patch,
  });
}
