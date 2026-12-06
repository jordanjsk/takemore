import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { fetchShopSettings } from '../services/settings'
import { formatMoney } from '../types/cart'
import {
  DEFAULT_SHOP_CURRENCY,
  type ShopCurrency,
  type ShopSettings,
} from '../types/settings'

interface ShopSettingsContextValue {
  settings: ShopSettings | null
  currency: ShopCurrency
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  setSettings: (next: ShopSettings) => void
  formatMoney: (amount: number) => string
}

const ShopSettingsContext = createContext<ShopSettingsContextValue | null>(null)

export function ShopSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettingsState] = useState<ShopSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const next = await fetchShopSettings()
      setSettingsState(next)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Paramètres indisponibles.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const currency = settings?.currency ?? DEFAULT_SHOP_CURRENCY

  const value = useMemo<ShopSettingsContextValue>(
    () => ({
      settings,
      currency,
      loading,
      error,
      refresh,
      setSettings: setSettingsState,
      formatMoney: (amount: number) => formatMoney(amount, currency),
    }),
    [settings, currency, loading, error, refresh],
  )

  return (
    <ShopSettingsContext.Provider value={value}>{children}</ShopSettingsContext.Provider>
  )
}

export function useShopSettings(): ShopSettingsContextValue {
  const context = useContext(ShopSettingsContext)
  if (!context) {
    throw new Error('useShopSettings doit être utilisé dans ShopSettingsProvider')
  }
  return context
}

/** Raccourci : formatage monétaire selon la devise boutique courante. */
export function useFormatMoney(): (amount: number) => string {
  return useShopSettings().formatMoney
}
