import { API_URL, apiRequest, clearCsrfToken } from './api'

export interface AuthUser {
  id: number
  name: string
  role: string
  email: string
}

interface AuthResponse {
  success: boolean
  id?: number
  name?: string
  role?: string
  message?: string
  error?: string
}

interface MeResponse {
  authenticated?: boolean
  id?: number
  name?: string
  email?: string
  role?: string
}

function toAuthUser(response: AuthResponse, email: string): AuthUser {
  if (!response.success || typeof response.id !== 'number') {
    throw new Error(
      response.error || response.message || 'Échec de l’authentification.',
    )
  }

  return {
    id: response.id,
    name: response.name || '',
    role: response.role || 'user',
    email,
  }
}

export async function login(
  email: string,
  password: string,
): Promise<AuthUser> {
  const response = await apiRequest<AuthResponse>('/login', {
    method: 'POST',
    body: { email, password },
  })

  return toAuthUser(response, email)
}

export async function register(
  name: string,
  email: string,
  password: string,
): Promise<AuthUser> {
  const response = await apiRequest<AuthResponse>('/register', {
    method: 'POST',
    body: { name, email, password },
  })

  // Flask ouvre directement la session Flask lors de l’inscription (POST /api/register).
  return toAuthUser(response, email)
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      method: 'GET',
      credentials: 'include',
    })

    if (response.status === 401 || !response.ok) {
      return null
    }

    const data = (await response.json()) as MeResponse
    if (
      !data ||
      data.authenticated !== true ||
      typeof data.id !== 'number' ||
      typeof data.email !== 'string'
    ) {
      return null
    }

    return {
      id: data.id,
      name: typeof data.name === 'string' ? data.name : '',
      email: data.email,
      role: typeof data.role === 'string' && data.role ? data.role : 'user',
    }
  } catch {
    return null
  }
}

export async function logout(): Promise<void> {
  await apiRequest<AuthResponse>('/logout', {
    method: 'POST',
  })
  clearCsrfToken()
}
