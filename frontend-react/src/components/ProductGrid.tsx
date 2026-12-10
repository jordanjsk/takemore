import type { Product } from '../types/product'
import { ProductCard } from './ProductCard'

interface ProductGridProps {
  products: Product[]
  isLoading: boolean
  error: string | null
  wishlist: number[]
  onToggleWishlist: (productId: number) => void
  onAddToCart: (product: Product) => void
  onOpenProduct: (product: Product) => void
  onResetFilters: () => void
  onRetry: () => void
}

export function ProductGrid({
  products,
  isLoading,
  error,
  wishlist,
  onToggleWishlist,
  onAddToCart,
  onOpenProduct,
  onResetFilters,
  onRetry,
}: ProductGridProps) {
  if (isLoading) {
    return (
      <div className="pub-product-grid" id="publicProductGrid">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="skeleton-card" style={{ height: 380, borderRadius: 'var(--radius-xl)' }}>
            <div className="skeleton-img" style={{ height: 240, width: '100%' }} />
            <div style={{ padding: 'var(--space-5)' }}>
              <div
                className="skeleton-text"
                style={{ height: 18, marginBottom: 10, width: '80%' }}
              />
              <div
                className="skeleton-text short"
                style={{ height: 14, marginBottom: 15, width: '40%' }}
              />
              <div
                className="skeleton-text"
                style={{ height: 24, width: '50%' }}
              />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className="pub-product-grid" id="publicProductGrid">
        <div
          className="empty-state"
          style={{ gridColumn: '1/-1', textAlign: 'center', padding: '40px 20px' }}
        >
          <h3 style={{ color: 'var(--danger)', marginBottom: 12 }}>
            Erreur de chargement
          </h3>
          <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>{error}</p>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Réessayer
          </button>
        </div>
      </div>
    )
  }

  if (products.length === 0) {
    return (
      <div className="pub-product-grid" id="publicProductGrid">
        <div
          className="empty-state"
          style={{ gridColumn: '1/-1', textAlign: 'center', padding: '60px 20px' }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{ width: 48, height: 48, margin: '0 auto 16px', color: 'var(--gray-400)' }}
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <h3 style={{ marginBottom: 8, color: 'var(--primary)' }}>Aucun produit trouvé</h3>
          <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>
            Essayez de modifier vos filtres ou vos termes de recherche.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onResetFilters}
          >
            Réinitialiser les filtres
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="pub-product-grid" id="publicProductGrid">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          isInWishlist={wishlist.includes(product.id)}
          onToggleWishlist={onToggleWishlist}
          onAddToCart={onAddToCart}
          onOpen={onOpenProduct}
        />
      ))}
    </div>
  )
}
