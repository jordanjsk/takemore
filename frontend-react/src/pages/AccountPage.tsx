import { useEffect, useState } from 'react'
import { logout, type AuthUser } from '../services/auth'
import { fetchMyOrders } from '../services/orders'
import type { CustomerOrder } from '../types/order'
import { useFormatMoney } from '../hooks/useShopSettings'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../utils/image'

interface AccountPageProps {
  user: AuthUser
  onBack: () => void
  onLoggedOut: () => void
}

function initialsOf(user: AuthUser): string {
  const source = user.name.trim() || user.email.trim()
  if (!source) return 'TK'
  return source.slice(0, 2).toUpperCase()
}

function roleLabel(role: string): string {
  return role === 'admin' ? 'Administrateur' : 'Client'
}

function statusClass(status: string): string {
  if (status === 'En attente') return 'pending'
  if (status === 'En cours') return 'processing'
  if (status === 'Expédiée') return 'shipped'
  if (status === 'Livrée') return 'completed'
  return ''
}

function OrderImage({ image, name }: { image: string | null; name: string }) {
  const [src, setSrc] = useState(() => getProductImageUrl(image))

  useEffect(() => {
    setSrc(getProductImageUrl(image))
  }, [image])

  return (
    <img
      src={src}
      alt={name}
      onError={() => {
        setSrc((current) => (current === PLACEHOLDER_IMAGE ? current : PLACEHOLDER_IMAGE))
      }}
    />
  )
}

export function AccountPage({ user, onBack, onLoggedOut }: AccountPageProps) {
  const formatMoney = useFormatMoney()
  const isAdmin = user.role === 'admin'
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [isLoading, setIsLoading] = useState(!isAdmin)
  const [error, setError] = useState<string | null>(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  useEffect(() => {
    if (isAdmin) return undefined

    let active = true
    setIsLoading(true)
    setError(null)

    fetchMyOrders(user.id)
      .then((data) => {
        if (active) setOrders(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setOrders([])
        setError(reason instanceof Error ? reason.message : 'Impossible de charger les commandes.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [isAdmin, user.id])

  const orderCount = orders.length
  const totalSpent = orders.reduce((sum, order) => sum + order.total, 0)
  const pendingCount = orders.filter((order) => order.status === 'En attente').length

  async function handleLogout() {
    setIsLoggingOut(true)
    setLogoutError(null)
    try {
      await logout()
      onLoggedOut()
    } catch (reason: unknown) {
      setLogoutError(reason instanceof Error ? reason.message : 'La déconnexion a échoué.')
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <div className="public-site">
      <header className="pub-header">
        <div className="pub-main-header">
          <div className="container account-topbar">
            <button type="button" className="btn btn-secondary" onClick={onBack}>
              ← Retour au catalogue
            </button>
            <strong className="account-brand">
              Take<span>more</span>
            </strong>
          </div>
        </div>
      </header>

      <main className="pub-section">
        <div className="container account-page">
          <section className="profile-header">
            <div className="profile-avatar-large">
              <div className="user-avatar" aria-hidden="true">
                {initialsOf(user)}
              </div>
            </div>
            <div className="profile-info-header">
              <h2>{user.name.trim() || 'Client'}</h2>
              <p>{user.email}</p>
              <span className="profile-badge">{roleLabel(user.role)}</span>
            </div>
          </section>

          <div className="account-actions">
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? 'Déconnexion…' : 'Se déconnecter'}
            </button>
            {logoutError && <p className="account-error">{logoutError}</p>}
          </div>

          {isAdmin ? (
            <section className="profile-section">
              <h3>Historique</h3>
              <div className="profile-orders">
                <p>
                  L’historique client n’est pas affiché pour un administrateur. Cet espace utilisera
                  une vue dédiée plus tard.
                </p>
              </div>
            </section>
          ) : (
            <>
              <section className="profile-stats" aria-label="Statistiques des commandes">
                <article className="profile-stat-card">
                  <div className="stat-label">Commandes</div>
                  <div className="stat-value">{isLoading ? '…' : orderCount}</div>
                </article>
                <article className="profile-stat-card">
                  <div className="stat-label">Total dépensé</div>
                  <div className="stat-value">{isLoading ? '…' : formatMoney(totalSpent)}</div>
                </article>
                <article className="profile-stat-card">
                  <div className="stat-label">En attente</div>
                  <div className="stat-value">{isLoading ? '…' : pendingCount}</div>
                </article>
              </section>

              <section className="profile-section">
                <h3>Mes commandes</h3>
                {isLoading && <p className="account-status">Chargement des commandes…</p>}
                {error && (
                  <div className="profile-orders" role="alert">
                    <p className="account-error">{error}</p>
                  </div>
                )}
                {!isLoading && !error && orders.length === 0 && (
                  <div className="profile-orders">
                    <p>Aucune commande</p>
                  </div>
                )}
                {!isLoading && !error && orders.length > 0 && (
                  <div className="account-order-list">
                    {orders.map((order) => (
                      <article key={order.id} className="account-order">
                        <div className="account-order-top">
                          <div>
                            <h4>Commande n° {order.id}</h4>
                            {order.date && <p className="account-muted">{order.date}</p>}
                            {order.phone && <p className="account-muted">Téléphone : {order.phone}</p>}
                          </div>
                          <div className="account-order-side">
                            {order.status && (
                              <span className={`status-badge ${statusClass(order.status)}`}>
                                {order.status}
                              </span>
                            )}
                            <strong>{formatMoney(order.total)}</strong>
                          </div>
                        </div>

                        {order.items.length === 0 ? (
                          <p className="account-muted">Aucun produit enregistré pour cette commande.</p>
                        ) : (
                          <ul className="account-lines">
                            {order.items.map((item, index) => (
                              <li key={`${order.id}-${index}`} className="account-line">
                                <div className="account-line-photo">
                                  <OrderImage image={item.image} name={item.name} />
                                </div>
                                <div>
                                  <strong>{item.name}</strong>
                                  <p className="account-muted">
                                    Quantité : {item.qty} · Prix unitaire : {formatMoney(item.price)}
                                  </p>
                                </div>
                                <p className="account-line-total">
                                  Sous-total
                                  <br />
                                  {formatMoney(item.price * item.qty)}
                                </p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>

      <style>{`
        .account-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          min-height: 72px;
        }

        .account-brand {
          color: var(--white);
          font-size: 1.4rem;
        }

        .account-brand span {
          color: var(--accent);
        }

        .account-page {
          padding-top: var(--space-8);
          padding-bottom: var(--space-16);
        }

        .account-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 1rem;
          margin-bottom: var(--space-8);
        }

        .account-error {
          color: var(--danger);
          margin: 0;
        }

        .account-status,
        .account-muted {
          color: var(--text-muted);
        }

        .account-order-list {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }

        .account-order {
          background: var(--white);
          border: 1px solid var(--gray-100);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
        }

        .account-order-top,
        .account-order-side {
          display: flex;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          align-items: flex-start;
        }

        .account-order-side {
          align-items: flex-end;
          flex-direction: column;
        }

        .account-order h4 {
          margin: 0 0 0.35rem;
        }

        .account-lines {
          list-style: none;
          margin: var(--space-4) 0 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
        }

        .account-line {
          display: grid;
          grid-template-columns: 72px minmax(0, 1fr) auto;
          gap: var(--space-3);
          align-items: center;
          padding-top: var(--space-3);
          border-top: 1px solid var(--gray-100);
        }

        .account-line-photo {
          width: 72px;
          height: 72px;
          border-radius: var(--radius-md);
          overflow: hidden;
          background: var(--gray-50);
        }

        .account-line-photo img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .account-line-total {
          margin: 0;
          text-align: right;
          font-weight: var(--font-weight-bold);
        }

        @media (max-width: 1024px) {
          .account-page {
            padding-top: var(--space-6);
          }
        }

        @media (max-width: 640px) {
          .account-topbar {
            align-items: flex-start;
            flex-direction: column;
            padding-top: 0.75rem;
            padding-bottom: 0.75rem;
          }

          .account-line {
            grid-template-columns: 64px minmax(0, 1fr);
          }

          .account-line-photo {
            width: 64px;
            height: 64px;
          }

          .account-line-total {
            grid-column: 2;
            text-align: left;
          }

          .account-order-side {
            align-items: flex-start;
          }
        }
      `}</style>
    </div>
  )
}
