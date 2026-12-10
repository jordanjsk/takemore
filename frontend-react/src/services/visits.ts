import { apiRequest } from './api'
import type { VisitDay, VisitKind, VisitStats, ViewedProductStat } from '../types/visits'

const VISITOR_KEY = 'takemore-visitor'
const recordedKeys = new Set<string>()

function readText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function readCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function visitorId(): string {
  const existing = sessionStorage.getItem(VISITOR_KEY)
  if (existing && /^[a-f0-9]{16,64}$/.test(existing)) return existing
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const next = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  sessionStorage.setItem(VISITOR_KEY, next)
  return next
}

export function recordVisit(kind: VisitKind, target = ''): void {
  const key = `${kind}:${target}`
  if (recordedKeys.has(key)) return
  const storageKey = `takemore-visit-${key}`
  if (sessionStorage.getItem(storageKey)) {
    recordedKeys.add(key)
    return
  }
  recordedKeys.add(key)
  sessionStorage.setItem(storageKey, '1')

  void apiRequest<unknown>('/visits', {
    method: 'POST',
    body: {
      visitor: visitorId(),
      kind,
      target,
    },
  }).catch(() => {
    recordedKeys.delete(key)
    sessionStorage.removeItem(storageKey)
  })
}

function normalizeDay(entry: unknown): VisitDay | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return null
  const raw = entry as Record<string, unknown>
  const day = readText(raw.date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  return { date: day, count: readCount(raw.count) }
}

function normalizeProduct(entry: unknown): ViewedProductStat | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return null
  const raw = entry as Record<string, unknown>
  const id = readText(raw.id)
  if (!id) return null
  return {
    id,
    name: readText(raw.name) || `Produit ${id}`,
    views: readCount(raw.views),
  }
}

export async function fetchVisitStats(): Promise<VisitStats> {
  const data = await apiRequest<unknown>('/visits/stats', { method: 'GET' })
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Réponse inattendue pour les visites.')
  }
  const raw = data as Record<string, unknown>
  const days = Array.isArray(raw.days)
    ? raw.days.flatMap((entry) => {
        const day = normalizeDay(entry)
        return day ? [day] : []
      })
    : []
  const products = Array.isArray(raw.products)
    ? raw.products.flatMap((entry) => {
        const product = normalizeProduct(entry)
        return product ? [product] : []
      })
    : []
  const monthChange = raw.month_change
  const conversion = raw.conversion
  return {
    today: readCount(raw.today),
    month: readCount(raw.month),
    previousMonth: readCount(raw.previous_month),
    monthChange: typeof monthChange === 'number' && Number.isFinite(monthChange) ? monthChange : null,
    catalogVisitsMonth: readCount(raw.catalog_visits_month),
    ordersMonth: readCount(raw.orders_month),
    conversion: typeof conversion === 'number' && Number.isFinite(conversion) ? conversion : null,
    days,
    products,
  }
}
