import { useState, useCallback, useEffect } from 'react'

const STORAGE_KEYS = {
  ITEMS_PER_PAGE: 'itemsPerPage',
} as const

function loadSavedItemsPerPage(): number {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ITEMS_PER_PAGE)
    if (saved) {
      const parsed = parseInt(saved, 10)
      if (!isNaN(parsed) && [12, 24, 48].includes(parsed)) {
        return parsed
      }
    }
  } catch (e) {
    console.error('Erreur lecture itemsPerPage:', e)
  }
  return 12
}

export function usePagination(totalItems: number) {
  const [itemsPerPage, setItemsPerPageState] = useState<number>(loadSavedItemsPerPage)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Sauvegarder itemsPerPage dans localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ITEMS_PER_PAGE, itemsPerPage.toString())
    } catch (e) {
      console.error('Erreur sauvegarde itemsPerPage:', e)
    }
  }, [itemsPerPage])

  const setItemsPerPage = useCallback((value: number) => {
    setItemsPerPageState(value)
    setCurrentPage(1) // Réinitialiser à la première page quand on change le nombre d'items
  }, [])

  const totalPages = Math.ceil(totalItems / itemsPerPage)

  const goToPage = useCallback((page: number) => {
    const validPage = Math.max(1, Math.min(page, totalPages))
    setCurrentPage(validPage)
  }, [totalPages])

  const nextPage = useCallback(() => {
    if (currentPage < totalPages) {
      setCurrentPage(prev => prev + 1)
    }
  }, [currentPage, totalPages])

  const prevPage = useCallback(() => {
    if (currentPage > 1) {
      setCurrentPage(prev => prev - 1)
    }
  }, [currentPage])

  const resetPagination = useCallback(() => {
    setCurrentPage(1)
  }, [])

  const getPaginatedItems = useCallback(<T>(items: T[]): T[] => {
    const pageCount = Math.max(1, Math.ceil(items.length / itemsPerPage))
    const page = Math.min(currentPage, pageCount)
    const startIndex = (page - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    return items.slice(startIndex, endIndex)
  }, [currentPage, itemsPerPage])

  return {
    currentPage,
    totalPages,
    itemsPerPage,
    setItemsPerPage,
    goToPage,
    nextPage,
    prevPage,
    resetPagination,
    getPaginatedItems,
  }
}