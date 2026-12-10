import { useCallback, useState } from 'react'

const STORAGE_KEY = 'recentlyViewed'
const MAX_ITEMS = 10

function loadIds(): number[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((value) => Number(value))
      .filter((id) => Number.isInteger(id) && id > 0)
      .slice(0, MAX_ITEMS)
  } catch (error) {
    console.error('Erreur lecture recentlyViewed:', error)
    return []
  }
}

export function useRecentlyViewed() {
  const [ids, setIds] = useState<number[]>(loadIds)

  const remember = useCallback((productId: number) => {
    if (!Number.isInteger(productId) || productId <= 0) return
    setIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, MAX_ITEMS)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch (error) {
        console.error('Erreur sauvegarde recentlyViewed:', error)
      }
      return next
    })
  }, [])

  return { ids, remember }
}
