import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Product, Review } from '../types/product'
import { fetchReviews, submitReview } from '../services/products'
import { useFormatMoney } from '../hooks/useShopSettings'
import { getProductBadges, getProductImageUrl, PLACEHOLDER_IMAGE } from '../utils/image'
import { ProductCard } from './ProductCard'

type DetailTab = 'description' | 'specs' | 'reviews'

interface ProductDetailModalProps {
  product: Product | null
  allProducts?: readonly Product[]
  wishlist?: readonly number[]
  currentUserName: string | null
  onClose: () => void
  onAddToCart: (product: Product) => void
  onToggleWishlist?: (productId: number) => void
  onSelectProduct?: (product: Product) => void
}

function stockLabel(stock: number | null): { text: string; className: string } {
  if (stock === null) {
    return { text: 'Disponible', className: 'in-stock' }
  }
  if (stock <= 0) {
    return { text: 'Rupture de stock', className: 'out-of-stock' }
  }
  if (stock <= 5) {
    return { text: `Stock faible · ${stock} unités`, className: 'low-stock' }
  }
  return { text: `En stock · ${stock} unités`, className: 'in-stock' }
}

export function ProductDetailModal({
  product,
  allProducts = [],
  wishlist = [],
  currentUserName,
  onClose,
  onAddToCart,
  onToggleWishlist,
  onSelectProduct,
}: ProductDetailModalProps) {
  const formatMoney = useFormatMoney()
  const [tab, setTab] = useState<DetailTab>('description')
  const [imageSrc, setImageSrc] = useState(PLACEHOLDER_IMAGE)
  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewsError, setReviewsError] = useState<string | null>(null)
  const [reviewsLoading, setReviewsLoading] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const modalBodyRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const similarProducts = useMemo(() => {
    if (!product) return []
    const currentCategory = (product.category ?? '').trim().toLowerCase()
    if (!currentCategory) return []

    return allProducts
      .filter(
        (candidate) =>
          candidate.id !== product.id &&
          (candidate.category ?? '').trim().toLowerCase() === currentCategory,
      )
      .slice(0, 4)
  }, [allProducts, product])

  useEffect(() => {
    if (!product) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseRef.current()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [product])

  useEffect(() => {
    if (!product) return undefined

    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0
    }
    setTab('description')
    setImageSrc(getProductImageUrl(product.image))
    setShowForm(false)
    setRating(0)
    setComment('')
    setFormError(null)
    setReviews([])
    setReviewsError(null)
    setReviewsLoading(true)

    let active = true
    fetchReviews(product.id)
      .then((data) => {
        if (active) setReviews(data)
      })
      .catch((error: unknown) => {
        if (!active) return
        setReviewsError(
          error instanceof Error ? error.message : 'Impossible de charger les avis.',
        )
      })
      .finally(() => {
        if (active) setReviewsLoading(false)
      })

    return () => {
      active = false
    }
  }, [product])

  if (!product) return null

  const badges = getProductBadges(product)
  const ratingValue = Number(product.rating ?? 0)
  const starCount = Math.max(0, Math.min(5, Math.round(ratingValue)))
  const stock = stockLabel(product.stock)
  const isOutOfStock = product.stock !== null && product.stock <= 0
  const isFavorite = wishlist.includes(product.id)
  const specs = [
    { label: 'Catégorie', value: product.category || 'N/A' },
    { label: 'Prix', value: formatMoney(product.price) },
    {
      label: 'Stock',
      value: product.stock !== null && product.stock > 0
        ? `${product.stock} unités`
        : product.stock === null
          ? 'Non communiqué'
          : 'Rupture de stock',
    },
    { label: 'Note', value: `${ratingValue || 0}/5` },
    { label: 'Garantie', value: '1 an' },
    { label: 'Livraison', value: 'Offerte' },
  ]

  async function reloadReviews() {
    setReviewsLoading(true)
    setReviewsError(null)
    try {
      setReviews(await fetchReviews(product!.id))
    } catch (error: unknown) {
      setReviewsError(
        error instanceof Error ? error.message : 'Impossible de charger les avis.',
      )
    } finally {
      setReviewsLoading(false)
    }
  }

  async function handleSubmitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (rating < 1 || !comment.trim()) {
      setFormError('Choisissez une note et écrivez un commentaire.')
      return
    }

    setIsSubmitting(true)
    setFormError(null)
    try {
      await submitReview({
        product_id: product!.id,
        user_name: currentUserName?.trim() || 'Anonyme',
        rating,
        comment: comment.trim(),
      })
      setShowForm(false)
      setRating(0)
      setComment('')
      await reloadReviews()
    } catch (error: unknown) {
      setFormError(
        error instanceof Error ? error.message : 'Impossible d’enregistrer l’avis.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="modal-overlay active"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="modal modal-large product-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detailName"
      >
        <div className="modal-header">
          <h3 id="detailName">{product.name}</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="modal-body" ref={modalBodyRef}>
          <div className="product-detail-content">
            <div className="product-detail-left">
              <img
                src={imageSrc}
                alt={product.name}
                onError={() => {
                  if (imageSrc !== PLACEHOLDER_IMAGE) setImageSrc(PLACEHOLDER_IMAGE)
                }}
              />
            </div>
            <div className="product-detail-right">
              {badges.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                  {badges.map((badge) => (
                    <span
                      key={badge.type}
                      className={`product-badge ${badge.type}`}
                      style={{ position: 'static' }}
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>
              )}
              <div className="detail-rating">
                {'★'.repeat(starCount)}
                {'☆'.repeat(5 - starCount)} {ratingValue > 0 ? `${ratingValue.toFixed(1)}/5` : 'Pas encore noté'}
              </div>
              <div className="detail-price">{formatMoney(product.price)}</div>
              <div className={`detail-stock ${stock.className}`}>{stock.text}</div>
              <div className="detail-category">
                Catégorie: <span>{product.category || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: '1 1 200px' }}
                  disabled={isOutOfStock}
                  onClick={() => onAddToCart(product)}
                >
                  {isOutOfStock ? 'Rupture de stock' : 'Ajouter au panier'}
                </button>
                {onToggleWishlist && (
                  <button
                    type="button"
                    className={`btn btn-secondary ${isFavorite ? 'wishlist-detail-active' : ''}`}
                    onClick={() => onToggleWishlist(product.id)}
                    aria-pressed={isFavorite}
                  >
                    {isFavorite ? '❤️ Retirer des favoris' : '🤍 Ajouter aux favoris'}
                  </button>
                )}
              </div>

              <div className="detail-tabs">
                <div className="tab-buttons" role="tablist">
                  {(
                    [
                      ['description', 'Description'],
                      ['specs', 'Spécifications'],
                      ['reviews', 'Avis'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={tab === id}
                      className={tab === id ? 'tab-btn active' : 'tab-btn'}
                      onClick={() => setTab(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {tab === 'description' && (
                  <div className="tab-pane active" role="tabpanel">
                    {product.description?.trim() || 'Aucune description disponible'}
                  </div>
                )}

                {tab === 'specs' && (
                  <div className="tab-pane active" role="tabpanel">
                    <table className="specs-table">
                      <tbody>
                        {specs.map((row) => (
                          <tr key={row.label}>
                            <td>{row.label}</td>
                            <td>{row.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {tab === 'reviews' && (
                  <div className="tab-pane active" role="tabpanel">
                    {reviewsLoading && <p>Chargement des avis…</p>}
                    {reviewsError && (
                      <p style={{ color: 'var(--danger)' }}>{reviewsError}</p>
                    )}
                    {!reviewsLoading && !reviewsError && reviews.length === 0 && !showForm && (
                      <p style={{ color: '#999', marginBottom: 20 }}>Aucun avis pour le moment</p>
                    )}
                    {!showForm && reviews.length > 0 && (
                      <div className="reviews-list">
                        {reviews.map((review) => (
                          <article key={review.id} className="review-item">
                            <div className="review-header">
                              <strong>{review.user_name}</strong>
                              <span className="review-rating">
                                {'★'.repeat(review.rating)}
                                {'☆'.repeat(5 - review.rating)}
                              </span>
                            </div>
                            {review.date && <p className="review-date">{review.date}</p>}
                            <p className="review-comment">{review.comment}</p>
                          </article>
                        ))}
                      </div>
                    )}

                    {showForm ? (
                      <form className="review-form" onSubmit={handleSubmitReview}>
                        <h4>Laisser un avis</h4>
                        <div className="star-rating" role="radiogroup" aria-label="Note">
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              type="button"
                              className={value <= rating ? 'star filled' : 'star'}
                              onClick={() => setRating(value)}
                              aria-label={`${value} étoile${value > 1 ? 's' : ''}`}
                              style={{
                                background: 'none',
                                border: 'none',
                                fontSize: 28,
                                color: value <= rating ? '#FCA311' : '#ccc',
                              }}
                            >
                              {value <= rating ? '★' : '☆'}
                            </button>
                          ))}
                        </div>
                        <textarea
                          value={comment}
                          onChange={(event) => setComment(event.target.value)}
                          placeholder="Votre avis..."
                          rows={4}
                          maxLength={2000}
                          style={{
                            width: '100%',
                            margin: '15px 0',
                            padding: 10,
                            border: '2px solid #E5E5E5',
                            borderRadius: 8,
                          }}
                        />
                        {formError && (
                          <p style={{ color: 'var(--danger)', marginBottom: 12 }}>{formError}</p>
                        )}
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                            {isSubmitting ? 'Envoi…' : 'Envoyer'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => {
                              setShowForm(false)
                              setFormError(null)
                            }}
                            disabled={isSubmitting}
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ marginTop: reviews.length > 0 ? 20 : 0 }}
                        onClick={() => setShowForm(true)}
                      >
                        Laisser un avis
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {similarProducts.length > 0 && (
            <section className="similar-products-section" aria-label="Vous aimerez aussi">
              <h4 className="similar-products-title">Vous aimerez aussi</h4>
              <div className="similar-products-grid">
                {similarProducts.map((similar) => (
                  <ProductCard
                    key={similar.id}
                    product={similar}
                    isInWishlist={wishlist.includes(similar.id)}
                    onToggleWishlist={(id) => onToggleWishlist?.(id)}
                    onAddToCart={(item) => onAddToCart(item)}
                    onOpen={(item) => onSelectProduct?.(item)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <style>{`
        .similar-products-section {
          margin-top: var(--space-8);
          padding-top: var(--space-6);
          border-top: 1px solid var(--gray-100);
        }

        .similar-products-title {
          font-size: 1.2rem;
          color: var(--primary);
          margin: 0 0 var(--space-4);
        }

        .similar-products-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: var(--space-4);
        }

        .similar-products-grid .pub-product-card img {
          height: 150px;
        }

        .similar-products-grid .pub-product-info {
          padding: var(--space-3);
        }

        .similar-products-grid .pub-product-info h3 {
          font-size: 0.95rem;
        }

        @media (max-width: 900px) {
          .similar-products-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 420px) {
          .similar-products-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  )
}
