import { useState, useCallback, useEffect } from 'react'
import type { FilterState, SortOption } from '../types/product'

const STORAGE_KEYS = {
  FILTERS: 'takemore_filters',
} as const

const DEFAULT_FILTERS: FilterState = {
  category: '',
  minPrice: 0,
  maxPrice: 10000,
  minRating: 0,
  sortBy: 'default',
}

function loadSavedFilters(): FilterState {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.FILTERS)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<FilterState>
      return {
        category: parsed.category ?? DEFAULT_FILTERS.category,
        minPrice: typeof parsed.minPrice === 'number' ? parsed.minPrice : DEFAULT_FILTERS.minPrice,
        maxPrice: typeof parsed.maxPrice === 'number' ? parsed.maxPrice : DEFAULT_FILTERS.maxPrice,
        minRating: typeof parsed.minRating === 'number' ? parsed.minRating : DEFAULT_FILTERS.minRating,
        sortBy: (parsed.sortBy as SortOption) ?? DEFAULT_FILTERS.sortBy,
      }
    }
  } catch (e) {
    console.error('Erreur lecture localStorage filters:', e)
  }
  return DEFAULT_FILTERS
}

export function useFilters() {
  const [filters, setFilters] = useState<FilterState>(loadSavedFilters)

  // Sauvegarder les filtres dans localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.FILTERS, JSON.stringify(filters))
    } catch (e) {
      console.error('Erreur sauvegarde filters:', e)
    }
  }, [filters])

  const updateFilters = useCallback((updates: Partial<FilterState>) => {
    setFilters(prev => ({
      ...prev,
      ...updates,
    }))
  }, [])

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS)
  }, [])

  const selectCategory = useCallback((category: string) => {
    setFilters(prev => ({
      ...prev,
      category: prev.category === category ? '' : category,
    }))
  }, [])

  return {
    filters,
    updateFilters,
    resetFilters,
    selectCategory,
  }
}