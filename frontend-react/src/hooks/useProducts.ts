import { useState, useEffect, useMemo, useCallback } from 'react'
import type { Product, Category } from '../types/product'
import { fetchProducts, fetchCategories } from '../services/products'
import { useFilters } from './useFilters'
import { usePagination } from './usePagination'
import { useWishlist } from './useWishlist'
import { useCart } from './useCart'

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [reloadTrigger, setReloadTrigger] = useState(0)

  // Utiliser les hooks spécialisés
  const { filters, updateFilters, resetFilters, selectCategory } = useFilters()
  const { wishlist, toggleWishlist, isInWishlist, clearWishlist } = useWishlist()
  const { cartCount, addToCart, cartItems } = useCart()

  // Charger les produits et catégories
  useEffect(() => {
    let active = true

    Promise.all([
      fetchProducts(),
      fetchCategories().catch(() => [] as Category[]),
    ])
      .then(([productsData, categoriesData]) => {
        if (!active) return
        setProducts(productsData)
        setCategories(categoriesData)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Erreur lors du chargement des produits.',
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [reloadTrigger])

  const reload = useCallback(() => {
    setIsLoading(true)
    setError(null)
    setReloadTrigger((count) => count + 1)
  }, [])

  // Gérer la recherche avec debounce simple
  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query)
  }, [])

  // Categories list combining API categories and product categories
  const allCategoryNames = useMemo(() => {
    const set = new Set<string>()
    categories.forEach((cat) => {
      if (cat.name) set.add(cat.name)
    })
    products.forEach((prod) => {
      if (prod.category) set.add(prod.category)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [categories, products])

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    let result = [...products]

    // 1. Search Query
    const term = normalizeSearchText(searchQuery)
    if (term) {
      result = result.filter(
        (p) =>
          normalizeSearchText(p.name).includes(term) ||
          (p.category && normalizeSearchText(p.category).includes(term)) ||
          (p.description && normalizeSearchText(p.description).includes(term)),
      )
    }

    // 2. Category Filter
    if (filters.category) {
      result = result.filter(
        (p) => (p.category ?? '').toLowerCase() === filters.category.toLowerCase(),
      )
    }

    // 3. Price Filter
    result = result.filter(
      (p) => p.price >= filters.minPrice && p.price <= filters.maxPrice,
    )

    // 4. Rating Filter
    if (filters.minRating > 0) {
      result = result.filter((p) => (p.rating ?? 0) >= filters.minRating)
    }

    // 5. Sorting
    switch (filters.sortBy) {
      case 'price-asc':
        result.sort((a, b) => a.price - b.price)
        break
      case 'price-desc':
        result.sort((a, b) => b.price - a.price)
        break
      case 'name-asc':
        result.sort((a, b) => a.name.localeCompare(b.name))
        break
      case 'name-desc':
        result.sort((a, b) => b.name.localeCompare(a.name))
        break
      case 'rating-desc':
        result.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
        break
      case 'newest':
        // Par défaut, on garde l'ordre d'arrivée (les plus récents d'abord)
        // Si les produits avaient une date, on trierait par date décroissante
        break
    }

    return result
  }, [products, searchQuery, filters])

  // Utiliser le hook de pagination
  const { 
    currentPage, 
    totalPages, 
    itemsPerPage, 
    setItemsPerPage, 
    getPaginatedItems,
    goToPage,
    nextPage,
    prevPage,
    resetPagination 
  } = usePagination(filteredProducts.length)

  // Produits paginés
  const paginatedProducts = useMemo(() => {
    return getPaginatedItems(filteredProducts)
  }, [filteredProducts, getPaginatedItems])

  // Réinitialiser la pagination quand les filtres changent
  useEffect(() => {
    goToPage(1)
  }, [searchQuery, filters, goToPage])

  return {
    // Données
    products,
    filteredProducts,
    paginatedProducts,
    categories,
    allCategoryNames,
    isLoading,
    error,
    reload,
    totalCount: filteredProducts.length,

    // Recherche
    searchQuery,
    setSearchQuery: handleSearch,

    // Filtres
    filters,
    updateFilters,
    resetFilters,
    selectCategory,

    // Pagination
    currentPage,
    totalPages,
    itemsPerPage,
    setItemsPerPage,
    goToPage,
    nextPage,
    prevPage,
    resetPagination,

    // Interactions utilisateur
    wishlist,
    toggleWishlist,
    isInWishlist,
    clearWishlist,
    cartCount,
    addToCart,
    cartItems,
  }
}