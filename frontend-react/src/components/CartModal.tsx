import { useState, type FormEvent } from 'react'
import { useCart } from '../hooks/useCart'
import { useFormatMoney } from '../hooks/useShopSettings'
import { toCheckoutLines, type ConfirmedOrder } from '../types/order'
import { createOrder } from '../services/orders'
import type { AuthUser } from '../services/auth'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../utils/image'
import { CheckoutLines } from './CheckoutLines'

type CartView = 'cart' | 'checkout' | 'confirmation'

interface CartModalProps {
  isOpen: boolean
  onClose: () => void
  currentUser: AuthUser | null
  onRequireAuth: () => void
}

export function CartModal({ isOpen, onClose, currentUser, onRequireAuth }: CartModalProps) {
  const formatMoney = useFormatMoney()
  const {
    items,
    cartCount,
    subtotal,
    taxes,
    shipping,
    total,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart()
  const [view, setView] = useState<CartView>('cart')
  const [phone, setPhone] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [confirmation, setConfirmation] = useState<ConfirmedOrder | null>(null)

  if (!isOpen) return null

  const isAdmin = currentUser?.role === 'admin'
  const checkoutLines = toCheckoutLines(items)

  function closeModal() {
    setView('cart')
    setPhone('')
    setFormError(null)
    setConfirmation(null)
    onClose()
  }

  function openCheckout() {
    if (!currentUser) {
      onRequireAuth()
      return
    }
    setFormError(null)
    setView('checkout')
  }

  async function handleConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentUser) {
      onRequireAuth()
      return
    }
    if (isAdmin) {
      setFormError('Le compte administrateur ne peut pas passer de commande.')
      return
    }

    const trimmedPhone = phone.trim()
    if (!trimmedPhone) {
      setFormError('Veuillez entrer un numéro de téléphone.')
      return
    }
    if (items.length === 0) {
      setFormError('Votre panier est vide.')
      return
    }

    const lines = toCheckoutLines(items)
    setIsSubmitting(true)
    setFormError(null)

    try {
      const result = await createOrder(
        trimmedPhone,
        lines.map((line) => ({ id: line.id, quantity: line.quantity })),
      )
      setConfirmation({
        id: result.id,
        totalPaye: result.totalPaye,
        lines,
      })
      setView('confirmation')
      clearCart()
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : 'La commande n’a pas abouti.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      closeModal()
    }
  }

  const title =
    view === 'confirmation'
      ? 'Commande confirmée'
      : view === 'checkout'
        ? 'Finaliser la commande'
        : `🛒 Votre Panier (${cartCount} article${cartCount !== 1 ? 's' : ''})`

  return (
    <div className="cart-modal-overlay" onClick={handleOverlayClick}>
      <div className="cart-modal" onClick={e => e.stopPropagation()}>
        <div className="cart-modal-header">
          <h3>{title}</h3>
          <button className="cart-modal-close" onClick={closeModal} aria-label="Fermer le panier">
            ×
          </button>
        </div>

        <div className="cart-modal-body">
          {view === 'confirmation' && confirmation ? (
            <div>
              <p className="checkout-order-id">Commande n° {confirmation.id}</p>
              <CheckoutLines lines={confirmation.lines} />
              <div className="cart-summary">
                <div className="cart-summary-row cart-summary-total">
                  <strong>Montant enregistré</strong>
                  <strong>{formatMoney(confirmation.totalPaye)}</strong>
                </div>
              </div>
              <button type="button" className="btn btn-primary checkout-done" onClick={closeModal}>
                Continuer vos achats
              </button>
            </div>
          ) : view === 'checkout' ? (
            <form onSubmit={handleConfirm}>
              <CheckoutLines lines={checkoutLines} />
              <div className="cart-summary">
                <div className="cart-summary-row cart-summary-total">
                  <strong>Total du panier</strong>
                  <strong>{formatMoney(total)}</strong>
                </div>
              </div>
              <label className="checkout-phone" htmlFor="checkoutPhone">
                Numéro de téléphone (WhatsApp)
                <input
                  id="checkoutPhone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="Ex: +243..."
                  autoComplete="tel"
                  disabled={isSubmitting || isAdmin}
                  required
                />
              </label>
              {isAdmin && (
                <p className="checkout-error" role="alert">
                  Le compte administrateur ne peut pas passer de commande.
                </p>
              )}
              {formError && (
                <p className="checkout-error" role="alert">
                  {formError}
                </p>
              )}
              <div className="cart-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFormError(null)
                    setView('cart')
                  }}
                  disabled={isSubmitting}
                >
                  Retour au panier
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSubmitting || isAdmin || checkoutLines.length === 0}
                >
                  {isSubmitting ? 'Envoi…' : 'Confirmer la commande'}
                </button>
              </div>
            </form>
          ) : items.length === 0 ? (
            <div className="cart-empty">
              <p>Votre panier est vide</p>
              <button className="btn btn-primary" onClick={closeModal}>
                Continuer vos achats
              </button>
            </div>
          ) : (
            <>
              <div className="cart-items">
                {items.map(item => (
                  <div key={item.id} className="cart-item">
                    <div className="cart-item-image">
                      <img
                        src={getProductImageUrl(item.image)}
                        alt={item.name}
                        onError={(event) => {
                          event.currentTarget.src = PLACEHOLDER_IMAGE
                        }}
                      />
                    </div>
                    <div className="cart-item-details">
                      <h4 className="cart-item-name">{item.name}</h4>
                      <p className="cart-item-price">{formatMoney(item.price)}</p>
                      <div className="cart-item-quantity">
                        <button
                          type="button"
                          className="quantity-btn"
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label="Réduire la quantité"
                        >
                          −
                        </button>
                        <span className="quantity-value">{item.quantity}</span>
                        <button
                          type="button"
                          className="quantity-btn"
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          disabled={item.maxStock !== undefined && item.quantity >= item.maxStock}
                          aria-label="Augmenter la quantité"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="cart-item-actions">
                      <button
                        type="button"
                        className="cart-item-remove"
                        onClick={() => removeItem(item.id)}
                        aria-label="Supprimer l'article"
                      >
                        ×
                      </button>
                      <p className="cart-item-total">{formatMoney(item.price * item.quantity)}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="cart-summary">
                <div className="cart-summary-row">
                  <span>Sous-total</span>
                  <span>{formatMoney(subtotal)}</span>
                </div>
                <div className="cart-summary-row">
                  <span>Taxes</span>
                  <span>{formatMoney(taxes)}</span>
                </div>
                <div className="cart-summary-row">
                  <span>Livraison</span>
                  <span>{shipping === 0 ? 'Gratuite' : formatMoney(shipping)}</span>
                </div>
                <div className="cart-summary-row cart-summary-total">
                  <strong>Total</strong>
                  <strong>{formatMoney(total)}</strong>
                </div>
              </div>

              <div className="cart-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={clearCart}
                  disabled={items.length === 0}
                >
                  Vider le panier
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openCheckout}
                  disabled={items.length === 0}
                >
                  Commander ({formatMoney(total)})
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        .cart-modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          justify-content: flex-end;
          z-index: 1000;
          animation: fadeIn 0.2s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .cart-modal {
          background: white;
          width: 100%;
          max-width: 450px;
          height: 100%;
          display: flex;
          flex-direction: column;
          animation: slideIn 0.3s ease;
        }

        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }

        .cart-modal-header {
          padding: 1.5rem;
          border-bottom: 1px solid #e5e7eb;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .cart-modal-header h3 {
          margin: 0;
          font-size: 1.25rem;
          font-weight: 600;
        }

        .cart-modal-close {
          background: none;
          border: none;
          font-size: 1.5rem;
          cursor: pointer;
          color: #6b7280;
          padding: 0.5rem;
          line-height: 1;
        }

        .cart-modal-close:hover {
          color: #374151;
        }

        .cart-modal-body {
          flex: 1;
          overflow-y: auto;
          padding: 1.5rem;
        }

        .cart-empty {
          text-align: center;
          padding: 3rem 1rem;
        }

        .cart-empty p {
          color: #6b7280;
          margin-bottom: 1.5rem;
        }

        .cart-items {
          margin-bottom: 2rem;
        }

        .cart-item {
          display: flex;
          gap: 1rem;
          padding: 1rem 0;
          border-bottom: 1px solid #e5e7eb;
        }

        .cart-item:last-child {
          border-bottom: none;
        }

        .cart-item-image {
          width: 80px;
          height: 80px;
          flex-shrink: 0;
          background: #f3f4f6;
          border-radius: 0.5rem;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .cart-item-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .cart-item-image-placeholder {
          font-size: 2rem;
          color: #9ca3af;
        }

        .cart-item-details {
          flex: 1;
          min-width: 0;
        }

        .cart-item-name {
          margin: 0 0 0.5rem 0;
          font-weight: 500;
          font-size: 0.95rem;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .cart-item-price {
          margin: 0 0 0.75rem 0;
          color: #374151;
          font-weight: 600;
        }

        .cart-item-quantity {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        .quantity-btn {
          width: 28px;
          height: 28px;
          border: 1px solid #d1d5db;
          background: white;
          border-radius: 4px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1rem;
          line-height: 1;
        }

        .quantity-btn:hover:not(:disabled) {
          background: #f3f4f6;
        }

        .quantity-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .quantity-value {
          min-width: 2rem;
          text-align: center;
          font-weight: 500;
        }

        .cart-item-actions {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          justify-content: space-between;
        }

        .cart-item-remove {
          background: none;
          border: none;
          color: #9ca3af;
          cursor: pointer;
          font-size: 1.25rem;
          padding: 0.25rem;
          line-height: 1;
        }

        .cart-item-remove:hover {
          color: #ef4444;
        }

        .cart-item-total {
          margin: 0;
          font-weight: 600;
          color: #111827;
        }

        .cart-summary {
          background: #f9fafb;
          border-radius: 0.5rem;
          padding: 1.5rem;
          margin-bottom: 1.5rem;
        }

        .cart-summary-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 0.75rem;
        }

        .cart-summary-row:last-child {
          margin-bottom: 0;
        }

        .cart-summary-total {
          padding-top: 0.75rem;
          border-top: 1px solid #e5e7eb;
          font-size: 1.125rem;
        }

        .cart-actions {
          display: flex;
          gap: 1rem;
        }

        .cart-actions .btn {
          flex: 1;
        }

        .checkout-line .cart-item-name {
          white-space: normal;
        }

        .checkout-line-meta {
          margin: 0.2rem 0 0;
          color: #4b5563;
          font-size: 0.875rem;
        }

        .checkout-order-id {
          margin: 0 0 1rem;
          font-weight: 600;
        }

        .checkout-phone {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          margin-bottom: 1rem;
          font-weight: 600;
        }

        .checkout-phone input {
          width: 100%;
          font-weight: 400;
          padding: 0.75rem;
          border: 2px solid #e5e7eb;
          border-radius: 0.5rem;
        }

        .checkout-line .cart-item-total {
          text-align: right;
          flex-shrink: 0;
        }

        .checkout-done {
          width: 100%;
        }

        .checkout-error {
          color: #b91c1c;
          margin: 0 0 1rem;
        }

        @media (max-width: 640px) {
          .cart-modal {
            max-width: 100%;
          }
          
          .cart-item {
            padding: 0.75rem 0;
          }
          
          .cart-item-image {
            width: 60px;
            height: 60px;
          }
          
          .cart-actions {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  )
}