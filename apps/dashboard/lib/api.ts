const CONTROL_API_BASE =
  typeof window !== 'undefined'
    ? '/api/control'
    : (process.env.INTERNAL_CONTROL_API_URL || process.env.CONTROL_API_URL || 'http://localhost:4001/control')
const GATEWAY_BASE = process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:4000'

export function getOperatorToken(): string | null {
  if (typeof window !== 'undefined') {
    return (
      localStorage.getItem('gateforge_admin_token') ||
      sessionStorage.getItem('gateforge_admin_token') ||
      'dev_operator_secret_token_123'
    )
  }
  return null
}

export function setOperatorToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('gateforge_admin_token', token)
    document.cookie = `gateforge_admin_token=${encodeURIComponent(token)}; path=/; SameSite=Lax`
  }
}

function getHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...extra,
  }
  if (typeof window !== 'undefined') {
    const token = getOperatorToken()
    if (token && !headers['Authorization'] && !headers['authorization']) {
      headers['Authorization'] = `Bearer ${token}`
    }
  } else if (process.env.CONTROL_TOKEN && !headers['Authorization'] && !headers['authorization']) {
    headers['Authorization'] = `Bearer ${process.env.CONTROL_TOKEN}`
  }
  return headers
}

export interface Organization {
  id: string
  name: string
  slug: string
  planId: string
  planName?: string
  rateLimitPerMinute?: number
  quotaPerMonth?: number
  createdAt: string
  updatedAt: string
}

export interface Plan {
  id: string
  name: string
  rateLimitPerMinute: number
  quotaPerMonth: number
  createdAt: string
  updatedAt: string
}

export interface ApiKey {
  id: string
  keyPrefix: string
  organizationId: string
  organizationName?: string
  organizationSlug?: string
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED'
  lastUsedAt: string | null
  expiresAt: string | null
  createdAt: string
  updatedAt: string
  rawKey?: string
}

export interface Upstream {
  id: string
  name: string
  baseUrl: string
  timeoutMs: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface RouteItem {
  id: string
  slug: string
  pathPrefix: string
  upstreamId: string
  upstreamName?: string
  upstreamBaseUrl?: string
  timeoutMs: number
  planOverrideId: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface AuditEvent {
  id: string
  organizationId: string | null
  organizationName?: string
  actor: string
  action: string
  targetType: string
  targetId: string
  metadata: Record<string, any> | null
  createdAt: string
}

export interface HealthStatus {
  gateway: 'online' | 'offline' | 'checking'
  controlApi: 'online' | 'offline' | 'checking'
  redis: string | null
  orders: 'online' | 'offline' | 'checking'
  payments: 'online' | 'offline' | 'checking'
}

// ---------------------------------------------------------------------------
// Control API Client Functions
// ---------------------------------------------------------------------------

export async function fetchHealth(): Promise<HealthStatus> {
  const offlineStatus: HealthStatus = {
    gateway: 'offline',
    controlApi: 'offline',
    redis: null,
    orders: 'offline',
    payments: 'offline',
  }

  if (typeof window !== 'undefined') {
    try {
      const r = await fetch('/api/health', { cache: 'no-store' })
      if (r.ok) return await r.json()
    } catch {}
    return offlineStatus
  }

  const status: HealthStatus = { ...offlineStatus }

  try {
    const r = await fetch(`${GATEWAY_BASE}/health`, { cache: 'no-store' })
    if (r.ok) {
      const data = await r.json()
      status.gateway = 'online'
      status.redis = data.redis || 'PONG'
    }
  } catch {}

  try {
    const r = await fetch(`${CONTROL_API_BASE}/organizations`, { headers: getHeaders(), cache: 'no-store' })
    if (r.ok) status.controlApi = 'online'
  } catch {}

  try {
    const ordersUrl = process.env.ORDERS_API_URL || 'http://localhost:5001'
    const r = await fetch(`${ordersUrl}/health`, { cache: 'no-store' })
    if (r.ok) status.orders = 'online'
  } catch {}

  try {
    const paymentsUrl = process.env.PAYMENTS_API_URL || 'http://localhost:5002'
    const r = await fetch(`${paymentsUrl}/health`, { cache: 'no-store' })
    if (r.ok) status.payments = 'online'
  } catch {}

  return status
}

export interface PublicOverview {
  plans: Plan[]
  organizations: Organization[]
  upstreams: Upstream[]
  routes: RouteItem[]
  keys: ApiKey[]
  audits: AuditEvent[]
}

export async function fetchSessionStatus(): Promise<boolean> {
  try {
    const r = await fetch('/api/auth/session', { cache: 'no-store' })
    if (!r.ok) return false
    const data = await r.json()
    return Boolean(data.authenticated)
  } catch {
    return false
  }
}

export async function fetchPublicOverview(): Promise<PublicOverview> {
  const empty: PublicOverview = {
    plans: [],
    organizations: [],
    upstreams: [],
    routes: [],
    keys: [],
    audits: [],
  }
  try {
    const r = await fetch('/api/public/overview', { cache: 'no-store' })
    if (!r.ok) return empty
    return await r.json()
  } catch {
    return empty
  }
}

export async function fetchOrganizations(): Promise<Organization[]> {
  const r = await fetch(`${CONTROL_API_BASE}/organizations`, { headers: getHeaders(), cache: 'no-store' })
  if (!r.ok) throw new Error('Failed to fetch organizations')
  return r.json()
}

export async function createOrganization(data: { name: string; slug: string; planId: string }): Promise<Organization> {
  const r = await fetch(`${CONTROL_API_BASE}/organizations`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to create organization')
  }
  return r.json()
}

export async function fetchPlans(): Promise<Plan[]> {
  const r = await fetch(`${CONTROL_API_BASE}/plans`, { headers: getHeaders(), cache: 'no-store' })
  if (!r.ok) throw new Error('Failed to fetch plans')
  return r.json()
}

export async function createPlan(data: { name: string; rateLimitPerMinute: number; quotaPerMonth: number }): Promise<Plan> {
  const r = await fetch(`${CONTROL_API_BASE}/plans`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to create plan')
  }
  return r.json()
}

export async function fetchApiKeys(): Promise<ApiKey[]> {
  const r = await fetch(`${CONTROL_API_BASE}/api-keys`, { headers: getHeaders(), cache: 'no-store' })
  if (!r.ok) throw new Error('Failed to fetch API keys')
  return r.json()
}

export async function createApiKey(organizationId: string, expiresAt?: string | null): Promise<ApiKey> {
  const r = await fetch(`${CONTROL_API_BASE}/api-keys`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ organizationId, expiresAt }),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to create API key')
  }
  return r.json()
}

export async function revokeApiKey(identifier: string): Promise<ApiKey> {
  const r = await fetch(`${CONTROL_API_BASE}/api-keys/${identifier}/revoke`, {
    method: 'POST',
    headers: getHeaders(),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to revoke API key')
  }
  return r.json()
}

export async function fetchUpstreams(): Promise<Upstream[]> {
  const r = await fetch(`${CONTROL_API_BASE}/upstreams`, { headers: getHeaders(), cache: 'no-store' })
  if (!r.ok) throw new Error('Failed to fetch upstreams')
  return r.json()
}

export async function createUpstream(data: { name: string; baseUrl: string; timeoutMs?: number }): Promise<Upstream> {
  const r = await fetch(`${CONTROL_API_BASE}/upstreams`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to create upstream')
  }
  return r.json()
}

export async function fetchRoutes(): Promise<RouteItem[]> {
  const r = await fetch(`${CONTROL_API_BASE}/routes`, { headers: getHeaders(), cache: 'no-store' })
  if (!r.ok) throw new Error('Failed to fetch routes')
  return r.json()
}

export async function createRoute(data: {
  slug: string
  pathPrefix: string
  upstreamId: string
  timeoutMs?: number
  planOverrideId?: string | null
}): Promise<RouteItem> {
  const r = await fetch(`${CONTROL_API_BASE}/routes`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to create route')
  }
  return r.json()
}

export async function fetchAuditEvents(): Promise<AuditEvent[]> {
  const r = await fetch(`${CONTROL_API_BASE}/audit-events`, { headers: getHeaders(), cache: 'no-store' })
  if (!r.ok) throw new Error('Failed to fetch audit events')
  return r.json()
}

