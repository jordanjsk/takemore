export const SHOP_CURRENCIES = ['USD', 'EUR', 'GBP', 'CDF'] as const

export type ShopCurrency = (typeof SHOP_CURRENCIES)[number]

export interface ShopSettings {
  shop_name: string
  contact_email: string
  phone: string
  address: string
  currency: ShopCurrency
}

export const CURRENCY_LABELS: Record<ShopCurrency, string> = {
  USD: 'USD ($)',
  EUR: 'EUR (€)',
  GBP: 'GBP (£)',
  CDF: 'CDF (FC)',
}

export const DEFAULT_SHOP_CURRENCY: ShopCurrency = 'USD'

/** Valide un code devise boutique ; sinon retourne le fallback USD. */
export function resolveShopCurrency(value: unknown): ShopCurrency {
  if (typeof value !== 'string') return DEFAULT_SHOP_CURRENCY
  const code = value.trim().toUpperCase()
  if (SHOP_CURRENCIES.includes(code as ShopCurrency)) {
    return code as ShopCurrency
  }
  return DEFAULT_SHOP_CURRENCY
}
