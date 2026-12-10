import { useState } from 'react'
import type { FilterState, SortOption } from '../types/product'

interface ProductFiltersProps {
  filters: FilterState
  categories: string[]
  onUpdateFilters: (newFilters: Partial<FilterState>) => void
  onResetFilters: () => void
}

export function ProductFilters({
  filters,
  categories,
  onUpdateFilters,
  onResetFilters,
}: ProductFiltersProps) {
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className="filters-section">
      <div className="filters-header">
        <h3>Filtres & Tri</h3>
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? 'Masquer' : 'Afficher'}
        </button>
      </div>

      {isOpen && (
        <>
          <div className="filters-grid" id="filtersGrid">
            {/* Category */}
            <div className="filter-group">
              <label htmlFor="filterCategory">Catégorie</label>
              <select
                id="filterCategory"
                value={filters.category}
                onChange={(e) => onUpdateFilters({ category: e.target.value })}
              >
                <option value="">Toutes les catégories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Min Price */}
            <div className="filter-group">
              <label htmlFor="filterMinPrice">Prix min ($)</label>
              <input
                type="number"
                id="filterMinPrice"
                min="0"
                value={filters.minPrice}
                onChange={(e) => {
                  const val = parseFloat(e.target.value)
                  onUpdateFilters({ minPrice: isNaN(val) ? 0 : val })
                }}
              />
            </div>

            {/* Max Price */}
            <div className="filter-group">
              <label htmlFor="filterMaxPrice">Prix max ($)</label>
              <input
                type="number"
                id="filterMaxPrice"
                min="0"
                value={filters.maxPrice}
                onChange={(e) => {
                  const val = parseFloat(e.target.value)
                  onUpdateFilters({ maxPrice: isNaN(val) ? 10000 : val })
                }}
              />
            </div>

            {/* Min Rating */}
            <div className="filter-group">
              <label htmlFor="filterRating">Note minimum</label>
              <select
                id="filterRating"
                value={filters.minRating}
                onChange={(e) =>
                  onUpdateFilters({ minRating: parseFloat(e.target.value) || 0 })
                }
              >
                <option value="0">Toutes les notes</option>
                <option value="4">4★ et plus</option>
                <option value="3">3★ et plus</option>
                <option value="2">2★ et plus</option>
              </select>
            </div>

            {/* Sort by */}
            <div className="filter-group">
              <label htmlFor="sortBy">Trier par</label>
              <select
                id="sortBy"
                value={filters.sortBy}
                onChange={(e) =>
                  onUpdateFilters({ sortBy: e.target.value as SortOption })
                }
              >
                <option value="default">Par défaut</option>
                <option value="price-asc">Prix: croissant</option>
                <option value="price-desc">Prix: décroissant</option>
                <option value="name-asc">Nom: A-Z</option>
                <option value="name-desc">Nom: Z-A</option>
                <option value="rating-desc">Meilleures notes</option>
                <option value="newest">Plus récents</option>
              </select>
            </div>
          </div>

          <div className="filter-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onResetFilters}
            >
              Réinitialiser
            </button>
          </div>
        </>
      )}
    </div>
  )
}
