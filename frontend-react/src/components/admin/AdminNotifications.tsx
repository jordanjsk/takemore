import { useEffect, useState } from 'react'
import { fetchAdminOrders } from '../../services/admin'
import type { AdminOrder } from '../../types/admin'
import { useFormatMoney } from '../../hooks/useShopSettings'

interface AdminNotificationsProps {
  onOpenOrder: (orderId: number) => void
  onOpenOrders: () => void
}

function isPending(order: AdminOrder): boolean {
  return order.status.trim().toLowerCase() === 'en attente'
}

export function AdminNotifications({ onOpenOrder, onOpenOrders }: AdminNotificationsProps) {
  const formatMoney = useFormatMoney()
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)
    fetchAdminOrders()
      .then((data) => {
        if (active) setOrders(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setOrders([])
        setError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger les notifications.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const pending = orders.filter(isPending)

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary admin-notification-btn"
        onClick={() => {
          setIsOpen(true)
          setReloadKey((key) => key + 1)
        }}
        aria-label={
          pending.length > 0
            ? `Notifications, ${pending.length} commande${pending.length !== 1 ? 's' : ''} en attente`
            : 'Notifications'
        }
      >
        Notifications
        {pending.length > 0 && (
          <span className="admin-notification-badge">{pending.length}</span>
        )}
      </button>

      {isOpen && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false)
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="adminNotificationsTitle">
            <div className="modal-header">
              <h3 id="adminNotificationsTitle">Commandes en attente</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setIsOpen(false)}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              {isLoading ? (
                <p>Chargement…</p>
              ) : error ? (
                <p className="auth-message auth-message-error" role="alert">{error}</p>
              ) : pending.length === 0 ? (
                <p>Aucune commande en attente.</p>
              ) : (
                <ul className="admin-notification-list">
                  {pending.map((order) => (
                    <li key={order.id}>
                      <button
                        type="button"
                        className="admin-notification-item"
                        onClick={() => {
                          setIsOpen(false)
                          onOpenOrder(order.id)
                        }}
                      >
                        <strong>Commande #{order.id}</strong>
                        <span>
                          {order.clientName} · {formatMoney(order.totalPrice)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsOpen(false)}
              >
                Fermer
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setIsOpen(false)
                  onOpenOrders()
                }}
              >
                Voir toutes les commandes
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .admin-notification-btn {
          position: relative;
        }

        .admin-notification-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 1.25rem;
          height: 1.25rem;
          margin-left: 0.4rem;
          padding: 0 0.35rem;
          border-radius: 999px;
          background: var(--danger);
          color: var(--white);
          font-size: 0.75rem;
          font-weight: var(--font-weight-bold);
        }

        .admin-notification-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .admin-notification-item {
          width: 100%;
          text-align: left;
          border: 1px solid var(--gray-100);
          background: var(--white);
          border-radius: var(--radius-md);
          padding: 0.75rem 1rem;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
        }

        .admin-notification-item span {
          color: var(--text-muted);
          font-size: var(--font-size-sm);
        }
      `}</style>
    </>
  )
}
