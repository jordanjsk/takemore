export const SHOP_CURRENCIES = ['USD', 'EUR', 'GBP'] as const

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
}
