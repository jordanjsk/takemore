import { apiRequest, BACKEND_BASE_URL } from './api'
import type { AdminOrder, AdminOrderItem, AdminStats, AdminUser } from '../types/admin'

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readNumber(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const data = await apiRequest<unknown>('/stats', { method: 'GET' })
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Réponse inattendue pour les statistiques.')
  }

  const raw = data as Record<string, unknown>
  return {
    revenue: readNumber(raw.revenue),
    orders: readNumber(raw.orders),
    products: readNumber(raw.products),
    users: readNumber(raw.users),
  }
}

function normalizeAdminUser(entry: unknown): AdminUser | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    return null
  }
  const raw = entry as Record<string, unknown>
  const id = Number(raw.id)
  if (!Number.isInteger(id) || id <= 0) return null

  return {
    id,
    name: readText(raw.name),
    email: readText(raw.email),
    role: readText(raw.role),
  }
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const data = await apiRequest<unknown>('/users', { method: 'GET' })
  if (!Array.isArray(data)) {
    throw new Error('Réponse inattendue pour les utilisateurs administrateur.')
  }

  return data.flatMap((entry) => {
    const user = normalizeAdminUser(entry)
    return user ? [user] : []
  })
}

function normalizeAdminOrderItem(entry: unknown): AdminOrderItem | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    return null
  }
  const raw = entry as Record<string, unknown>
  const imageUrl = readText(raw.image_url)
  const productId = Number(raw.product_id)
  const item: AdminOrderItem = {
    quantity: readNumber(raw.quantity),
    price: readNumber(raw.price),
    name: readText(raw.name),
    imageUrl: imageUrl || null,
  }
  if (Number.isInteger(productId) && productId > 0) {
    item.productId = productId
  }
  return item
}

function normalizeAdminOrder(entry: unknown): AdminOrder | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    return null
  }
  const raw = entry as Record<string, unknown>
  const id = Number(raw.id)
  if (!Number.isInteger(id) || id <= 0) return null

  const userRecord =
    raw.user !== null && typeof raw.user === 'object' && !Array.isArray(raw.user)
      ? (raw.user as Record<string, unknown>)
      : null

  const userId = Number(raw.user_id)
  const clientName =
    readText(userRecord?.name) ||
    readText(raw.user_name) ||
    readText(raw.user_email) ||
    (Number.isInteger(userId) && userId > 0 ? `Client #${userId}` : 'Client')

  const clientEmail = readText(userRecord?.email) || readText(raw.user_email) || 'N/A'
  const phone = readText(userRecord?.phone) || readText(raw.phone) || 'N/A'

  return {
    id,
    userId: Number.isInteger(userId) ? userId : 0,
    clientName,
    clientEmail,
    phone,
    totalPrice: readNumber(raw.total_price),
    status: readText(raw.status) || 'En attente',
    createdAt: readText(raw.created_at),
    items: Array.isArray(raw.items)
      ? raw.items.flatMap((entry) => {
          const item = normalizeAdminOrderItem(entry)
          return item ? [item] : []
        })
      : [],
  }
}

export async function fetchAdminOrderDetails(id: number): Promise<AdminOrder> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Commande invalide.')
  }

  const data = await apiRequest<unknown>(`/admin/orders/${id}`, {
    method: 'GET',
    base: 'root',
  })
  const order = normalizeAdminOrder(data)
  if (!order) {
    throw new Error('Réponse inattendue pour le détail de la commande.')
  }
  return order
}

export async function updateAdminOrderStatus(id: number, status: string): Promise<string> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Commande invalide.')
  }
  const cleanStatus = status.trim()
  if (!cleanStatus) {
    throw new Error('Le statut est requis.')
  }

  const data = await apiRequest<unknown>(`/admin/orders/${id}/status`, {
    method: 'PUT',
    base: 'root',
    body: { status: cleanStatus },
  })

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Réponse inattendue lors du changement de statut.')
  }
  const raw = data as Record<string, unknown>
  if (raw.success !== true) {
    throw new Error('Réponse inattendue lors du changement de statut.')
  }
  return readText(raw.status) || cleanStatus
}

function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (encoded?.[1]) {
    try {
      const decoded = decodeURIComponent(encoded[1].trim())
      if (decoded) return decoded
    } catch {
      // Le nom proposé par le serveur est illisible : le nom de repli est utilisé.
    }
  }
  const quoted = /filename="([^"]+)"/i.exec(header)
  if (quoted?.[1]?.trim()) return quoted[1].trim()
  const plain = /filename=([^;]+)/i.exec(header)
  const plainName = plain?.[1]?.trim().replace(/^"|"$/g, '')
  return plainName || fallback
}

async function readDownloadError(response: Response): Promise<string> {
  try {
    const text = await response.text()
    if (text) {
      try {
        const data = JSON.parse(text) as unknown
        if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
          const record = data as Record<string, unknown>
          const message = readText(record.message) || readText(record.error)
          if (message) return message
        }
      } catch {
        // Corps non JSON.
      }
    }
  } catch {
    // Lecture du corps impossible.
  }
  return `Erreur serveur : ${response.status}`
}

async function downloadAdminFile(path: string, fallbackName: string): Promise<void> {
  const response = await fetch(`${BACKEND_BASE_URL}${path}`, {
    method: 'GET',
    credentials: 'include',
  })
  if (!response.ok) {
    throw new Error(await readDownloadError(response))
  }

  const blob = await response.blob()
  const filename = filenameFromDisposition(
    response.headers.get('Content-Disposition'),
    fallbackName,
  )
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function downloadAdminOrdersExcel(): Promise<void> {
  return downloadAdminFile('/admin/orders/export/excel', 'commandes_export.xlsx')
}

export async function deleteAdminOrder(id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Commande invalide.')
  }

  const data = await apiRequest<unknown>(`/orders/${id}`, {
    method: 'DELETE',
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la suppression de la commande.')
  }
}

export function downloadAdminOrderInvoice(id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) {
    return Promise.reject(new Error('Commande invalide.'))
  }
  return downloadAdminFile(`/admin/orders/${id}/invoice`, `facture_${id}.pdf`)
}

export async function fetchAdminOrders(): Promise<AdminOrder[]> {
  const data = await apiRequest<unknown>('/admin/orders', {
    method: 'GET',
    base: 'root',
  })
  if (!Array.isArray(data)) {
    throw new Error('Réponse inattendue pour les commandes administrateur.')
  }

  return data.flatMap((entry) => {
    const order = normalizeAdminOrder(entry)
    return order ? [order] : []
  })
}
