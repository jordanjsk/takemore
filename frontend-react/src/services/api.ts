const PRODUCTION_API_ORIGIN = 'https://takemore.onrender.com'

/** Origine du backend, sans `/api` et sans slash final. */
function resolveBackendBase(): string {
  const raw = (import.meta.env as { VITE_API_URL?: string }).VITE_API_URL
  const configured = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
  const withoutApiSuffix = configured.replace(/\/api$/i, '')
  if (withoutApiSuffix) return withoutApiSuffix
  return import.meta.env.DEV ? '' : PRODUCTION_API_ORIGIN
}

export const BACKEND_BASE_URL = resolveBackendBase()

export const API_URL = `${BACKEND_BASE_URL}/api`

const CSRF_STORAGE_KEY = 'takemore_csrf_token'
const CSRF_EXPIRY_KEY = 'takemore_csrf_expiry'
const CSRF_RENEWAL_BUFFER_MS = 5 * 60 * 1000 // Renouveler 5 min avant expiration (session 2h = 7200s)

type JsonValue = Record<string, unknown> | unknown[]

type ApiRequestOptions = Omit<RequestInit, 'body'> & {
  body?: BodyInit | JsonValue | null
  base?: 'api' | 'root'
  skipCsrfRetry?: boolean // Pour éviter les boucles infinies
}

let csrfToken: string | null = localStorage.getItem(CSRF_STORAGE_KEY)
let csrfExpiry: number | null = localStorage.getItem(CSRF_EXPIRY_KEY)
  ? Number(localStorage.getItem(CSRF_EXPIRY_KEY))
  : null

export function clearCsrfToken(): void {
  csrfToken = null
  csrfExpiry = null
  localStorage.removeItem(CSRF_STORAGE_KEY)
  localStorage.removeItem(CSRF_EXPIRY_KEY)
}

function isCsrfTokenValid(): boolean {
  if (!csrfToken || !csrfExpiry) return false
  return Date.now() < csrfExpiry - CSRF_RENEWAL_BUFFER_MS
}

function isJsonBody(body: ApiRequestOptions['body']): body is JsonValue {
  return (
    body !== null &&
    body !== undefined &&
    typeof body === 'object' &&
    !(body instanceof FormData) &&
    !(body instanceof Blob) &&
    !(body instanceof ArrayBuffer) &&
    !(body instanceof URLSearchParams)
  )
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function readErrorMessage(data: unknown, status: number): string {
  const record = asRecord(data)
  if (record) {
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error
    }
  }
  return `Erreur serveur : ${status}`
}

function parseResponseBody(responseText: string): unknown {
  if (!responseText) {
    return null
  }

  try {
    return JSON.parse(responseText) as unknown
  } catch {
    return responseText
  }
}

async function getCsrfToken(forceRefresh = false): Promise<string> {
  // Utiliser le token en cache s'il est valide et pas de forçage
  if (!forceRefresh && isCsrfTokenValid()) {
    return csrfToken!
  }

  const response = await fetch(`${API_URL}/csrf-token`, {
    method: 'GET',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error('Impossible de récupérer le token CSRF.')
  }

  const payload = asRecord(await response.json())
  const token = payload && typeof payload.csrf_token === 'string'
    ? payload.csrf_token
    : null

  if (!token) {
    throw new Error('Token CSRF absent de la réponse du serveur.')
  }

  // Session Flask dure 2h (7200s), on calcule l'expiration
  csrfToken = token
  csrfExpiry = Date.now() + 7200 * 1000 // 2 heures
  localStorage.setItem(CSRF_STORAGE_KEY, token)
  localStorage.setItem(CSRF_EXPIRY_KEY, String(csrfExpiry))
  return token
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers)
  const unsafeMethods = ['POST', 'PUT', 'PATCH', 'DELETE']
  const skipCsrfRetry = options.skipCsrfRetry === true

  if (unsafeMethods.includes(method)) {
    const token = await getCsrfToken()
    headers.set('X-CSRFToken', token)
  }

  let body: BodyInit | null | undefined

  if (isJsonBody(options.body)) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.body)
  } else {
    body = options.body ?? null
  }

  const baseUrl = options.base === 'root' ? BACKEND_BASE_URL : API_URL
  const response = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    method,
    headers,
    body,
    credentials: 'include',
  })

  const data = parseResponseBody(await response.text())

  if (!response.ok) {
    // Gestion spécifique des erreurs CSRF (400/403) avec retry automatique
    if (
      !skipCsrfRetry &&
      unsafeMethods.includes(method) &&
      (response.status === 400 || response.status === 403)
    ) {
      const record = asRecord(data)
      const isCsrfError = record && (
        record.code === 'CSRF_ERROR' ||
        (typeof record.error === 'string' && record.error.toLowerCase().includes('csrf')) ||
        (typeof record.message === 'string' && record.message.toLowerCase().includes('csrf'))
      )

      if (isCsrfError) {
        // Token invalide/expiré -> forcer le renouvellement et réessayer UNE fois
        clearCsrfToken()
        const newToken = await getCsrfToken(true) // forceRefresh = true
        headers.set('X-CSRFToken', newToken)

        const retryResponse = await fetch(`${baseUrl}${endpoint}`, {
          ...options,
          method,
          headers,
          body,
          credentials: 'include',
        })

        const retryData = parseResponseBody(await retryResponse.text())

        if (!retryResponse.ok) {
          throw new Error(readErrorMessage(retryData, retryResponse.status))
        }

        return retryData as T
      }
    }

    // Autres erreurs : clear token si CSRF suspect
    if (
      unsafeMethods.includes(method) &&
      (response.status === 400 || response.status === 403)
    ) {
      clearCsrfToken()
    }

    throw new Error(readErrorMessage(data, response.status))
  }

  return data as T
}
