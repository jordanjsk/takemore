import { useEffect, useState } from 'react'
import { fetchAdminOrders, fetchAdminStats } from '../../services/admin'
import { fetchVisitStats } from '../../services/visits'
import type { AdminOrder, AdminStats } from '../../types/admin'
import { useFormatMoney } from '../../hooks/useShopSettings'

function statusClass(status: string): string {
  const normalized = status.trim().toLowerCase()
  if (normalized === 'en attente') return 'pending'
  if (normalized === 'en cours') return 'processing'
  if (normalized === 'expédiée' || normalized === 'expediee') return 'shipped'
  if (normalized === 'livrée' || normalized === 'livree') return 'completed'
  if (normalized === 'annulée' || normalized === 'annulee') return 'cancelled'
  return ''
}

interface AdminDashboardSectionProps {
  onViewOrder: (orderId: number) => void
  onViewAllOrders: () => void
  onOpenAnalytics: () => void
}

export function AdminDashboardSection({
  onViewOrder,
  onViewAllOrders,
  onOpenAnalytics,
}: AdminDashboardSectionProps) {
  const formatMoney = useFormatMoney()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)

  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)

  const [reloadKey, setReloadKey] = useState(0)
  const [visitsToday, setVisitsToday] = useState<number | null>(null)
  const [visitsReady, setVisitsReady] = useState(false)

  useEffect(() => {
    let active = true

    setStatsLoading(true)
    setStatsError(null)
    fetchAdminStats()
      .then((data) => {
        if (active) setStats(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setStats(null)
        setStatsError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger les statistiques.',
        )
      })
      .finally(() => {
        if (active) setStatsLoading(false)
      })

    setOrdersLoading(true)
    setOrdersError(null)
    setVisitsReady(false)
    fetchVisitStats()
      .then((data) => {
        if (active) setVisitsToday(data.today)
      })
      .catch(() => {
        if (active) setVisitsToday(null)
      })
      .finally(() => {
        if (active) setVisitsReady(true)
      })

    fetchAdminOrders()
      .then((data) => {
        if (active) setOrders(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setOrders([])
        setOrdersError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger les commandes récentes.',
        )
      })
      .finally(() => {
        if (active) setOrdersLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  const recentOrders = orders.slice(0, 10)

  return (
    <div className="admin-dashboard">
      {statsError ? (
        <div className="admin-dashboard-alert" role="alert">
          <p>{statsError}</p>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Réessayer
          </button>
        </div>
      ) : (
        <section className="stats-grid" aria-label="Indicateurs principaux">
          <article className="stat-card">
            <div className="stat-card-header">
              <span>Chiffre d’affaires</span>
              <div className="stat-icon green" aria-hidden="true">
                $
              </div>
            </div>
            <div className="stat-value">
              {statsLoading || !stats ? '…' : formatMoney(stats.revenue)}
            </div>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <span>Commandes</span>
              <div className="stat-icon blue" aria-hidden="true">
                #
              </div>
            </div>
            <div className="stat-value">
              {statsLoading || !stats ? '…' : stats.orders}
            </div>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <span>Produits</span>
              <div className="stat-icon orange" aria-hidden="true">
                P
              </div>
            </div>
            <div className="stat-value">
              {statsLoading || !stats ? '…' : stats.products}
            </div>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <span>Utilisateurs</span>
              <div className="stat-icon purple" aria-hidden="true">
                U
              </div>
            </div>
            <div className="stat-value">
              {statsLoading || !stats ? '…' : stats.users}
            </div>
          </article>

          <article className="stat-card">
            <div className="stat-card-header">
              <span>Visites aujourd’hui</span>
            </div>
            <div className="stat-value">
              {!visitsReady ? '…' : visitsToday === null ? '—' : visitsToday}
            </div>
            <button type="button" className="btn btn-sm btn-secondary" onClick={onOpenAnalytics}>
              Voir le détail
            </button>
          </article>
        </section>
      )}

      <section className="data-table-container" aria-label="Commandes récentes">
        <div className="table-header">
          <div>
            <h3>Commandes récentes</h3>
            <p className="admin-table-subtitle">
              {ordersLoading
                ? 'Chargement…'
                : `${recentOrders.length} commande${recentOrders.length !== 1 ? 's' : ''} affichée${recentOrders.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <div className="admin-dashboard-actions">
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={statsLoading || ordersLoading}
            >
              Actualiser
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onViewAllOrders}
            >
              Voir tout
            </button>
          </div>
        </div>

        {ordersLoading ? (
          <div className="admin-table-state">
            <p>Chargement des commandes récentes…</p>
          </div>
        ) : ordersError ? (
          <div className="admin-table-state" role="alert">
            <p className="admin-table-error">{ordersError}</p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              Réessayer
            </button>
          </div>
        ) : recentOrders.length === 0 ? (
          <div className="admin-table-state">
            <p>Aucune commande enregistrée pour le moment.</p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Commande</th>
                  <th>Client</th>
                  <th>Date</th>
                  <th>Montant</th>
                  <th>Statut</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>#{order.id}</strong>
                    </td>
                    <td>
                      <div>{order.clientName}</div>
                      {order.clientEmail !== 'N/A' && (
                        <div className="admin-cell-sub">{order.clientEmail}</div>
                      )}
                    </td>
                    <td>{order.createdAt || '—'}</td>
                    <td>
                      <strong>{formatMoney(order.totalPrice)}</strong>
                    </td>
                    <td>
                      <span className={`status-badge ${statusClass(order.status)}`}>
                        {order.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => onViewOrder(order.id)}
                      >
                        Voir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <style>{`
        .admin-dashboard-alert {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          background: var(--white);
          border: 1px solid var(--danger);
          color: var(--danger);
          border-radius: var(--radius-lg);
          padding: var(--space-5);
          margin-bottom: var(--space-6);
        }

        .admin-dashboard-alert p {
          margin: 0;
        }

        .stat-icon {
          font-weight: var(--font-weight-bold);
          font-size: 1.1rem;
        }

        .admin-dashboard-actions {
          display: flex;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .admin-table-subtitle {
          margin: 0.2rem 0 0;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-table-scroll {
          width: 100%;
          overflow-x: auto;
        }

        .admin-table-state {
          padding: var(--space-8);
          text-align: center;
          color: var(--text-muted);
        }

        .admin-table-state p {
          margin: 0 0 var(--space-4);
        }

        .admin-table-error {
          color: var(--danger);
        }

        .admin-cell-sub {
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }
      `}</style>
    </div>
  )
}
