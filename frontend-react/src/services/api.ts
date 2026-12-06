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

type JsonValue = Record<string, unknown> | unknown[]

type ApiRequestOptions = Omit<RequestInit, 'body'> & {
  body?: BodyInit | JsonValue | null
  base?: 'api' | 'root'
}

let csrfToken: string | null = sessionStorage.getItem(CSRF_STORAGE_KEY)

export function clearCsrfToken(): void {
  csrfToken = null
  sessionStorage.removeItem(CSRF_STORAGE_KEY)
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

async function getCsrfToken(): Promise<string> {
  if (csrfToken) {
    return csrfToken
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

  csrfToken = token
  sessionStorage.setItem(CSRF_STORAGE_KEY, token)
  return token
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers)
  const unsafeMethods = ['POST', 'PUT', 'PATCH', 'DELETE']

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
