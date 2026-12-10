import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  calculateCartTotals,
  normalizeCartItem,
  type CartItem,
  type CartProductInput,
} from '../types/cart'

const CART_STORAGE_KEY = 'takemore_cart'

function stockCap(stock: number | null | undefined): number | undefined {
  if (stock == null || !Number.isFinite(stock)) return undefined
  return Math.max(0, Math.floor(stock))
}

function loadSavedCart(): CartItem[] {
  try {
    const saved = localStorage.getItem(CART_STORAGE_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((entry) => {
      const item = normalizeCartItem(entry)
      return item ? [item] : []
    })
  } catch (error) {
    console.error('Erreur lecture cart:', error)
    return []
  }
}

function useCartState() {
  const [items, setItems] = useState<CartItem[]>(loadSavedCart)

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
    } catch (error) {
      console.error('Erreur sauvegarde cart:', error)
    }
  }, [items])

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== CART_STORAGE_KEY) return
      setItems(loadSavedCart())
    }

    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const addItem = useCallback((product: CartProductInput, quantity = 1) => {
    const amount = Math.max(1, Math.floor(quantity) || 1)
    const cap = stockCap(product.stock)

    setItems((prev) => {
      const index = prev.findIndex((item) => item.id === product.id)
      if (index >= 0) {
        const current = prev[index]
        const limit = cap ?? current.maxStock
        const nextQuantity = limit == null ? current.quantity + amount : Math.min(current.quantity + amount, limit)
        if (nextQuantity <= 0) return prev
        const next = [...prev]
        next[index] = {
          ...current,
          name: product.name,
          price: product.price,
          image: product.image,
          quantity: nextQuantity,
          maxStock: limit,
        }
        return next
      }

      const nextQuantity = cap == null ? amount : Math.min(amount, cap)
      if (nextQuantity <= 0) return prev

      return [
        ...prev,
        {
          id: product.id,
          name: product.name,
          price: product.price,
          quantity: nextQuantity,
          image: product.image,
          maxStock: cap,
        },
      ]
    })
  }, [])

  const removeItem = useCallback((productId: number) => {
    setItems((prev) => prev.filter((item) => item.id !== productId))
  }, [])

  const updateQuantity = useCallback((productId: number, newQuantity: number) => {
    setItems((prev) => {
      const index = prev.findIndex((item) => item.id === productId)
      if (index === -1) return prev
      if (newQuantity < 1) {
        return prev.filter((item) => item.id !== productId)
      }

      const current = prev[index]
      const limit = current.maxStock
      const nextQuantity = limit == null ? Math.floor(newQuantity) : Math.min(Math.floor(newQuantity), limit)
      if (nextQuantity <= 0) {
        return prev.filter((item) => item.id !== productId)
      }

      const next = [...prev]
      next[index] = { ...current, quantity: nextQuantity }
      return next
    })
  }, [])

  const clearCart = useCallback(() => {
    setItems([])
  }, [])

  const totals = useMemo(() => calculateCartTotals(items), [items])
  const cartCount = items.reduce((count, item) => count + item.quantity, 0)

  const isInCart = useCallback(
    (productId: number) => items.some((item) => item.id === productId),
    [items],
  )

  const getCartItem = useCallback(
    (productId: number) => items.find((item) => item.id === productId),
    [items],
  )

  return {
    items,
    cartItems: items,
    subtotal: totals.subtotal,
    taxes: totals.taxes,
    shipping: totals.shipping,
    total: totals.total,
    cartTotal: totals.total,
    cartCount,
    addItem,
    addToCart: addItem,
    removeItem,
    removeFromCart: removeItem,
    updateQuantity,
    clearCart,
    isInCart,
    getCartItem,
  }
}

type CartContextValue = ReturnType<typeof useCartState>

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const value = useCartState()
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart doit être utilisé dans CartProvider')
  }
  return context
}
