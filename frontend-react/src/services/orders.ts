import { apiRequest } from './api'
import type {
  CreateOrderResult,
  CustomerOrder,
  CustomerOrderItem,
  OrderItemInput,
} from '../types/order'

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readCustomerOrderItem(entry: unknown): CustomerOrderItem | null {
  if (entry === null || typeof entry !== 'object') return null
  const raw = entry as Record<string, unknown>
  const qty = Number(raw.qty ?? raw.quantity)
  const price = Number(raw.price)
  if (!Number.isFinite(qty) || qty < 0 || !Number.isFinite(price)) return null

  const name = readText(raw.name)
  const image = readText(raw.image)

  return {
    name: name || 'Produit indisponible',
    qty,
    price,
    image: image || null,
  }
}

function readCustomerOrder(entry: unknown): CustomerOrder | null {
  if (entry === null || typeof entry !== 'object') return null
  const raw = entry as Record<string, unknown>
  const id = Number(raw.id)
  const userId = Number(raw.user_id)
  const total = Number(raw.total)
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(userId) || userId <= 0 || !Number.isFinite(total)) {
    return null
  }

  const phone = readText(raw.phone)
  const items = Array.isArray(raw.items)
    ? raw.items.flatMap((item) => {
        const line = readCustomerOrderItem(item)
        return line ? [line] : []
      })
    : []

  return {
    id,
    userId,
    phone: phone || null,
    total,
    status: readText(raw.status),
    date: readText(raw.date),
    items,
  }
}

export async function fetchMyOrders(userId: number): Promise<CustomerOrder[]> {
  const data = await apiRequest<unknown>('/orders', { method: 'GET' })
  if (!Array.isArray(data)) {
    throw new Error('Impossible de lire les commandes.')
  }

  return data.flatMap((entry) => {
    const order = readCustomerOrder(entry)
    if (!order || order.userId !== userId) return []
    return [order]
  })
}

function readOrderResult(data: unknown): CreateOrderResult {
  if (data === null || typeof data !== 'object') {
    throw new Error('Réponse de commande inattendue.')
  }

  const record = data as Record<string, unknown>
  const id = Number(record.id)
  const totalPaye = Number(record.total_paye)

  if (record.success !== true || !Number.isInteger(id) || id <= 0 || !Number.isFinite(totalPaye)) {
    throw new Error('Réponse de commande inattendue.')
  }

  return { id, totalPaye }
}

export async function createOrder(
  phone: string,
  items: readonly OrderItemInput[],
): Promise<CreateOrderResult> {
  const data = await apiRequest<unknown>('/orders', {
    method: 'POST',
    body: {
      phone,
      items: items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
      })),
    },
  })

  return readOrderResult(data)
}
