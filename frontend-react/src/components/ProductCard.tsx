import { useState } from 'react'
import { useFormatMoney } from '../hooks/useShopSettings'
import type { Product } from '../types/product'
import { getProductImageUrl, getProductBadges, PLACEHOLDER_IMAGE } from '../utils/image'

interface ProductCardProps {
  product: Product
  isInWishlist: boolean
  onToggleWishlist: (productId: number) => void
  onAddToCart: (product: Product) => void
  onOpen: (product: Product) => void
  onRemove?: (productId: number) => void
}

export function ProductCard({
  product,
  isInWishlist,
  onToggleWishlist,
  onAddToCart,
  onOpen,
  onRemove,
}: ProductCardProps) {
  const formatMoney = useFormatMoney()
  const [imageSrc, setImageSrc] = useState<string>(() =>
    getProductImageUrl(product.image),
  )
  const [addedAnimation, setAddedAnimation] = useState(false)

  const badges = getProductBadges(product)
  const ratingValue = Number(product.rating ?? 0)
  const starCount = Math.max(0, Math.min(5, Math.floor(ratingValue)))
  const formattedPrice = formatMoney(Number(product.price ?? 0))
  const isOutOfStock = product.stock !== null && product.stock <= 0

  function handleAddToCart(e: React.MouseEvent) {
    e.stopPropagation()
    onAddToCart(product)
    setAddedAnimation(true)
    setTimeout(() => setAddedAnimation(false), 600)
  }

  return (
    <div
      className="pub-product-card"
      style={{ position: 'relative', cursor: 'pointer' }}
      onClick={() => onOpen(product)}
    >
      {/* Badges */}
      {badges.map((b) => (
        <span key={b.type} className={`product-badge ${b.type}`}>
          {b.label}
        </span>
      ))}

      {/* Wishlist button */}
      <button
        type="button"
        className={`wishlist-btn ${isInWishlist ? 'active' : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          onToggleWishlist(product.id)
        }}
        title={isInWishlist ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      >
        {isInWishlist ? '❤️' : '🤍'}
      </button>

      {onRemove && (
        <button
          type="button"
          className="wishlist-remove-btn"
          aria-label={`Retirer ${product.name} des favoris`}
          title="Retirer des favoris"
          onClick={(e) => {
            e.stopPropagation()
            onRemove(product.id)
          }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path
              d="M3 3l8 8M11 3L3 11"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}

      {/* Product Image */}
      <img
        src={imageSrc}
        alt={product.name}
        loading="lazy"
        onError={() => {
          if (imageSrc !== PLACEHOLDER_IMAGE) {
            setImageSrc(PLACEHOLDER_IMAGE)
          }
        }}
      />

      {/* Product Info */}
      <div className="pub-product-info">
        <h3>{product.name}</h3>

        <div className="pub-product-rating">
          {'★'.repeat(starCount)}
          {'☆'.repeat(5 - starCount)}{' '}
          <span>{ratingValue > 0 ? ratingValue.toFixed(1) : ''}</span>
        </div>

        <div className="pub-product-price">{formattedPrice}</div>

        <button
          type="button"
          className={`pub-add-cart ${addedAnimation ? 'cart-bounce' : ''}`}
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          style={isOutOfStock ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
        >
          {isOutOfStock ? 'Rupture de stock' : 'Ajouter au panier'}
        </button>
      </div>
    </div>
  )
}
