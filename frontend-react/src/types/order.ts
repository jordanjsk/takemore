import type { CartItem } from './cart'

/** Copie affichable d'une ligne, conservée après le vidage du panier. */
export interface CheckoutLine {
  id: number
  name: string
  price: number
  quantity: number
  image: string | null
}

export interface OrderItemInput {
  id: number
  quantity: number
}

export interface CreateOrderResult {
  id: number
  totalPaye: number
}

export interface ConfirmedOrder {
  id: number
  totalPaye: number
  lines: CheckoutLine[]
}

/** Ligne renvoyée par GET /api/orders : qty, price, name, image. */
export interface CustomerOrderItem {
  name: string
  qty: number
  price: number
  image: string | null
}

/** Commande renvoyée par GET /api/orders pour le client de la session. */
export interface CustomerOrder {
  id: number
  userId: number
  phone: string | null
  total: number
  status: string
  date: string
  items: CustomerOrderItem[]
}

export function toCheckoutLines(items: readonly CartItem[]): CheckoutLine[] {
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    image: item.image ?? null,
  }))
}
