import type { Product } from '../types/product'
import { ProductCard } from './ProductCard'

interface WishlistViewProps {
  products: Product[]
  isLoading: boolean
  error: string | null
  onBackToCatalog: () => void
  onToggleWishlist: (productId: number) => void
  onClearWishlist: () => void
  onAddToCart: (product: Product) => void
  onOpenProduct: (product: Product) => void
  onRetry: () => void
}

export function WishlistView({
  products,
  isLoading,
  error,
  onBackToCatalog,
  onToggleWishlist,
  onClearWishlist,
  onAddToCart,
  onOpenProduct,
  onRetry,
}: WishlistViewProps) {
  return (
    <section className="pub-section wishlist-view" aria-label="Mes favoris">
      <div className="container">
        <div className="wishlist-header">
          <div>
            <h2>Mes favoris</h2>
            <span className="product-count-badge">
              {isLoading
                ? 'Chargement...'
                : `${products.length} produit${products.length !== 1 ? 's' : ''}`}
            </span>
          </div>

          <div className="wishlist-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onBackToCatalog}
            >
              ← Retour au catalogue
            </button>
            {products.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClearWishlist}
              >
                Vider les favoris
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="wishlist-empty">
            <p>Chargement de vos favoris…</p>
          </div>
        ) : error ? (
          <div className="wishlist-empty" role="alert">
            <p className="wishlist-error">{error}</p>
            <div className="wishlist-empty-actions">
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                Réessayer
              </button>
              <button type="button" className="btn btn-secondary" onClick={onBackToCatalog}>
                Retour au catalogue
              </button>
            </div>
          </div>
        ) : products.length === 0 ? (
          <div className="wishlist-empty">
            <p>Vous n’avez aucun produit en favoris pour le moment.</p>
            <button type="button" className="btn btn-primary" onClick={onBackToCatalog}>
              Découvrir le catalogue
            </button>
          </div>
        ) : (
          <div className="pub-product-grid">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isInWishlist={true}
                onToggleWishlist={onToggleWishlist}
                onRemove={onToggleWishlist}
                onAddToCart={onAddToCart}
                onOpen={onOpenProduct}
              />
            ))}
          </div>
        )}
      </div>

      <style>{`
        .wishlist-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: var(--space-6);
        }

        .wishlist-header h2 {
          margin: 0 0 0.35rem;
          color: var(--primary);
        }

        .wishlist-actions {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .wishlist-empty {
          background: var(--white);
          border: 1px solid var(--gray-100);
          border-radius: var(--radius-lg);
          padding: var(--space-10);
          text-align: center;
        }

        .wishlist-empty p {
          margin: 0 0 var(--space-5);
          color: var(--text-muted);
        }

        .wishlist-error {
          color: var(--danger) !important;
        }

        .wishlist-empty-actions {
          display: flex;
          justify-content: center;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .wishlist-remove-btn {
          position: absolute;
          top: calc(var(--space-3) + 46px);
          right: var(--space-3);
          width: 36px;
          height: 36px;
          border: none;
          border-radius: 50%;
          background: var(--white);
          color: var(--danger);
          box-shadow: var(--shadow-sm-md);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 5;
          padding: 0;
        }

        .wishlist-remove-btn:hover {
          background: var(--danger-light);
        }

        @media (max-width: 640px) {
          .wishlist-header {
            flex-direction: column;
            align-items: flex-start;
          }

          .wishlist-actions {
            width: 100%;
          }

          .wishlist-actions .btn {
            flex: 1 1 auto;
          }

          .wishlist-empty {
            padding: var(--space-6);
          }
        }
      `}</style>
    </section>
  )
}
