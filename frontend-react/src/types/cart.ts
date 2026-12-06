import { DEFAULT_SHOP_CURRENCY, resolveShopCurrency } from './settings'

export interface CartItem {
  id: number
  name: string
  price: number
  quantity: number
  image?: string | null
  maxStock?: number
}

export interface CartProductInput {
  id: number
  name: string
  price: number
  image?: string | null
  stock?: number | null
}

export interface CartTotals {
  subtotal: number
  taxes: number
  shipping: number
  total: number
}

/**
 * TVA sur le sous-total hors livraison.
 * 0 tant que l'API commande ne facture que le prix des produits.
 * Changer cette constante met à jour le total du panier.
 */
export const CART_TAX_RATE = 0

/**
 * Frais de port fixes. 0 = livraison offerte, comme la boutique actuelle.
 * Au-dessus de CART_FREE_SHIPPING_FROM, les frais retombent à 0.
 */
export const CART_SHIPPING_FEE = 0
export const CART_FREE_SHIPPING_FROM = 50

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/**
 * Formate un montant avec la devise boutique (codes ISO).
 * Fallback USD si la devise est absente ou invalide.
 * Aucune conversion : affichage uniquement.
 */
export function formatMoney(
  amount: number,
  currency: string | null | undefined = DEFAULT_SHOP_CURRENCY,
): string {
  const code = resolveShopCurrency(currency)
  const safeAmount = Number.isFinite(amount) ? roundMoney(amount) : 0
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      currencyDisplay: 'symbol',
    }).format(safeAmount)
  } catch {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: DEFAULT_SHOP_CURRENCY,
      currencyDisplay: 'symbol',
    }).format(safeAmount)
  }
}

export function calculateCartTotals(items: CartItem[]): CartTotals {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0),
  )
  const shipping =
    items.length === 0 || CART_SHIPPING_FEE <= 0 || subtotal >= CART_FREE_SHIPPING_FROM
      ? 0
      : CART_SHIPPING_FEE
  const taxes = roundMoney(subtotal * CART_TAX_RATE)
  const total = roundMoney(subtotal + taxes + shipping)

  return { subtotal, taxes, shipping, total }
}

function finiteStock(value: unknown): number | undefined {
  if (value == null || value === '') return undefined
  const stock = Number(value)
  if (!Number.isFinite(stock)) return undefined
  return Math.max(0, Math.floor(stock))
}

/** Accepte le panier React (`quantity`) et l'ancien panier (`qty`). */
export function normalizeCartItem(entry: unknown): CartItem | null {
  if (entry === null || typeof entry !== 'object') return null

  const raw = entry as Record<string, unknown>
  const id = Number(raw.id)
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  const price = Number(raw.price)
  const quantity = Number(raw.quantity ?? raw.qty ?? 1)

  if (!Number.isInteger(id) || id <= 0 || !name || !Number.isFinite(price) || price < 0) {
    return null
  }

  const maxStock = finiteStock(raw.maxStock) ?? finiteStock(raw.stock)
  const safeQuantity = Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1
  const cappedQuantity = maxStock == null ? safeQuantity : Math.min(safeQuantity, maxStock)
  if (cappedQuantity <= 0) return null

  return {
    id,
    name,
    price: roundMoney(price),
    quantity: cappedQuantity,
    image: typeof raw.image === 'string' ? raw.image : null,
    maxStock,
  }
}
