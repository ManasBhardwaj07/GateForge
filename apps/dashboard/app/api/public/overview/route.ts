import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const CONTROL_API_BASE =
  process.env.INTERNAL_CONTROL_API_URL || process.env.CONTROL_API_URL || 'http://gateway:4001/control'

async function fetchControlJson<T>(path: string, token: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${CONTROL_API_BASE}/${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    })
    if (!res.ok) return fallback
    return (await res.json()) as T
  } catch {
    return fallback
  }
}

export async function GET() {
  const token = process.env.CONTROL_TOKEN
  if (!token) {
    return NextResponse.json({
      plans: [],
      organizations: [],
      upstreams: [],
      routes: [],
      keys: [],
      audits: [],
    })
  }

  const [plans, organizations, upstreams, routes, rawKeys, audits] = await Promise.all([
    fetchControlJson<any[]>('plans', token, []),
    fetchControlJson<any[]>('organizations', token, []),
    fetchControlJson<any[]>('upstreams', token, []),
    fetchControlJson<any[]>('routes', token, []),
    fetchControlJson<any[]>('api-keys', token, []),
    fetchControlJson<any[]>('audit-events', token, []),
  ])

  const keys = rawKeys.map((k) => ({
    id: k.id,
    keyPrefix: k.keyPrefix,
    organizationId: k.organizationId,
    organizationName: k.organizationName,
    organizationSlug: k.organizationSlug,
    status: k.status,
    lastUsedAt: k.lastUsedAt ?? null,
    expiresAt: k.expiresAt ?? null,
    createdAt: k.createdAt,
    updatedAt: k.updatedAt,
  }))

  return NextResponse.json({
    plans,
    organizations,
    upstreams,
    routes,
    keys,
    audits,
  })
}
