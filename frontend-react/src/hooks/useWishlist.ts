import { useState, useCallback, useEffect } from 'react'

const STORAGE_KEYS = {
  WISHLIST: 'wishlist',
} as const

function loadSavedWishlist(): number[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.WISHLIST)
    if (saved) {
      const parsed = JSON.parse(saved) as unknown
      if (Array.isArray(parsed)) {
        const validIds = parsed.filter(
          (id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0,
        )
        return Array.from(new Set(validIds))
      }
    }
  } catch (e) {
    console.error('Erreur lecture wishlist:', e)
  }
  return []
}

export function useWishlist() {
  const [wishlist, setWishlist] = useState<number[]>(loadSavedWishlist)

  // Sauvegarder wishlist dans localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.WISHLIST, JSON.stringify(wishlist))
    } catch (e) {
      console.error('Erreur sauvegarde wishlist:', e)
    }
  }, [wishlist])

  const toggleWishlist = useCallback((productId: number) => {
    setWishlist(prev => {
      if (prev.includes(productId)) {
        return prev.filter(id => id !== productId)
      } else {
        return [...prev, productId]
      }
    })
  }, [])

  const isInWishlist = useCallback((productId: number): boolean => {
    return wishlist.includes(productId)
  }, [wishlist])

  const clearWishlist = useCallback(() => {
    setWishlist([])
  }, [])

  return {
    wishlist,
    toggleWishlist,
    isInWishlist,
    clearWishlist,
  }
}