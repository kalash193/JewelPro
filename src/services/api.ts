const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

export type ApiUser = {
  id: string
  businessId: string
  businessName: string
  email: string
  name: string
  role: string
  permissions: string[]
  branchIds: string[]
}

export type TeamMember = { id: string; name: string; email: string; role: string; branchIds: string[]; isActive: boolean; createdAt: string }
export type RegistrationInput = { name: string; businessName: string; email: string; phone?: string; password: string }
export type TeamMemberInput = { name: string; email: string; phone?: string; password: string; role: 'admin' | 'manager' | 'staff'; branchIds?: string[] }

export type ApiProduct = {
  id: string
  sku: string
  name: string
  category: string
  metalType: string
  purity: string
  grossWeightGrams: string
  netWeightGrams: string
  stoneWeightGrams: string
  makingChargeCents: number
  sellingPriceCents: number
  stockQuantity: number
  images: { url: string; altText?: string; isPrimary: boolean }[]
  status: 'active' | 'archived'
  updatedAt: string
}

export type PageResult<T> = { data: T[]; meta: { page: number; limit: number; total: number; pages: number } }
export type ApiHealth = { status: 'ready'; database: 'connected' }

export class ApiError extends Error {
  status: number
  code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

let csrfToken: string | null = null

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body) headers.set('Content-Type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) headers.set('X-CSRF-Token', csrfToken)

  const timeoutController = new AbortController()
  const signal = options.signal ? AbortSignal.any([options.signal, timeoutController.signal]) : timeoutController.signal
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 8_000)
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    if (timeoutController.signal.aborted) {
      throw new ApiError('The API did not respond in time. Start the backend and confirm MongoDB is connected.', 503, 'API_TIMEOUT')
    }
    throw new ApiError('Cannot reach the API. Start the backend on port 4000 and check its MongoDB connection.', 503, 'API_UNAVAILABLE')
  } finally {
    window.clearTimeout(timeoutId)
  }
  const payload = await response.json().catch(() => ({})) as {
    data?: T
    meta?: { page: number; limit: number; total: number; pages: number }
    error?: { message?: string; code?: string }
  }

  if (!response.ok) {
    if (response.status === 401 && !path.endsWith('/auth/me') && !path.endsWith('/auth/login') && !path.endsWith('/auth/register') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('jewelpro:session-expired'))
    }
    throw new ApiError(payload.error?.message ?? 'The request could not be completed.', response.status, payload.error?.code ?? 'REQUEST_FAILED')
  }

  // Paginated API routes return { data: [], meta: {...} }; keep that envelope
  // intact while unwrapping the ordinary { data: value } response shape.
  if (payload.meta) return { data: payload.data, meta: payload.meta } as T
  return payload.data as T
}

export async function getCsrfToken() {
  const result = await request<{ csrfToken: string }>('/auth/csrf')
  csrfToken = result.csrfToken
  return csrfToken
}

export async function getSession() {
  const result = await request<{ user: ApiUser }>('/auth/me')
  await getCsrfToken()
  return result.user
}

export async function signIn(email: string, password: string) {
  await getCsrfToken()
  const result = await request<{ user: ApiUser; csrfToken: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  csrfToken = result.csrfToken
  return result.user
}

export async function registerBusiness(input: RegistrationInput) {
  await getCsrfToken()
  const result = await request<{ user: ApiUser; csrfToken: string }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  csrfToken = result.csrfToken
  return result.user
}

export async function getTeamMembers(signal?: AbortSignal) {
  return request<TeamMember[]>('/auth/users', { signal })
}

export async function createTeamMember(input: TeamMemberInput) {
  const result = await request<{ user: ApiUser }>('/auth/users', { method: 'POST', body: JSON.stringify(input) })
  return result.user
}

export async function signOut() {
  if (!csrfToken) await getCsrfToken()
  await request<{ signedOut: true }>('/auth/logout', { method: 'POST' })
  csrfToken = null
}

export async function requestPasswordReset(identifier: string) {
  await getCsrfToken()
  return request<{ message: string }>('/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ identifier }),
  })
}

export async function confirmPasswordReset(identifier: string, code: string, password: string) {
  await getCsrfToken()
  return request<{ message: string }>('/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ identifier, code, password }),
  })
}

export function clearCsrfToken() {
  csrfToken = null
}

export async function getApiHealth(signal?: AbortSignal) {
  return request<ApiHealth>('/health/ready', { signal })
}

export async function getProducts(params: { q?: string; category?: string; page?: number; limit?: number } = {}, signal?: AbortSignal) {
  const query = new URLSearchParams({ page: String(params.page ?? 1), limit: String(params.limit ?? 50) })
  if (params.q) query.set('q', params.q)
  if (params.category && params.category !== 'All pieces') query.set('category', params.category)
  return request<PageResult<ApiProduct>>(`/products?${query}`, { signal })
}

export async function createProduct(product: {
  sku?: string
  name: string
  category: string
  metalType: string
  purity: string
  grossWeightGrams: string
  netWeightGrams: string
  sellingPriceCents: number
}) {
  return request<ApiProduct>('/products', { method: 'POST', body: JSON.stringify(product) })
}

export async function createSale(items: { productId: string; quantity: number }[], signal?: AbortSignal) {
  return request<{ id: string; invoiceNo: string; totalCents: number; status: string }>('/sales', {
    method: 'POST',
    body: JSON.stringify({ items }),
    signal,
  })
}

export async function getCustomers(signal?: AbortSignal) {
  return request<PageResult<{ id: string; name: string; email?: string; phone?: string }>>('/customers', { signal })
}

export async function getSuppliers(signal?: AbortSignal) {
  return request<PageResult<{ id: string; name: string; email?: string; phone?: string }>>('/suppliers', { signal })
}

export async function getInventory(signal?: AbortSignal) {
  return request<PageResult<{ id: string; product: ApiProduct; branchId: string; availableQty: number; reservedQty: number }>>('/inventory', { signal })
}

export async function getSales(signal?: AbortSignal) {
  return request<PageResult<{ id: string; invoiceNo: string; totalCents: number; status: string; createdAt: string }>>('/sales', { signal })
}

export async function getPurchases(signal?: AbortSignal) {
  return request<PageResult<{ id: string; orderNo: string; totalCents: number; status: string }>>('/purchases', { signal })
}

export async function getDashboard(signal?: AbortSignal) {
  return request<{ products: number; customers: number; lowStock: number; monthRevenueCents: number; monthSales: number; todayRevenueCents: number; todaySales: number }>('/dashboard', { signal })
}

export async function createStockMovement(movement: { productId: string; direction: 'add' | 'remove'; quantity: number; reason: string }) {
  return request<{ id: string; availableQty: number }>('/inventory/movements', { method: 'POST', body: JSON.stringify(movement) })
}
