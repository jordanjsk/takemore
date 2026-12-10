import { useEffect, useState } from 'react'
import { fetchVisitStats } from '../../services/visits'
import type { VisitStats } from '../../types/visits'

function readError(reason: unknown): string {
  return reason instanceof Error && reason.message.trim()
    ? reason.message
    : 'Impossible de charger les visites.'
}

function dayLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('fr-FR', { weekday: 'short' })
}

function changeLabel(value: number | null): string {
  if (value === null) return 'Pas encore de mois précédent à comparer'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value} % par rapport au mois précédent`
}

export function AdminAnalyticsSection() {
  const [stats, setStats] = useState<VisitStats | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)
    fetchVisitStats()
      .then((data) => {
        if (active) setStats(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setStats(null)
        setError(readError(reason))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const maxDay = Math.max(1, ...(stats?.days.map((day) => day.count) ?? [1]))

  return (
    <div className="admin-analytics">
      <div className="admin-analytics-toolbar">
        <p>
          Chaque navigateur est compté une fois par jour pour le catalogue, pour une fiche produit et pour une page.
        </p>
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={() => setReloadKey((key) => key + 1)}
          disabled={isLoading}
        >
          Actualiser
        </button>
      </div>

      {isLoading ? (
        <p>Chargement des visites…</p>
      ) : error ? (
        <div role="alert">
          <p className="admin-table-error">{error}</p>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Réessayer
          </button>
        </div>
      ) : stats ? (
        <>
          <section className="stats-grid" aria-label="Visites">
            <article className="stat-card">
              <div className="stat-card-header"><span>Aujourd’hui</span></div>
              <div className="stat-value">{stats.today}</div>
            </article>
            <article className="stat-card">
              <div className="stat-card-header"><span>Ce mois</span></div>
              <div className="stat-value">{stats.month}</div>
              <p className="admin-analytics-note">{changeLabel(stats.monthChange)}</p>
            </article>
            <article className="stat-card">
              <div className="stat-card-header"><span>Commandes / visites catalogue</span></div>
              <div className="stat-value">
                {stats.conversion === null ? '—' : `${stats.conversion} %`}
              </div>
              <p className="admin-analytics-note">
                {stats.ordersMonth} commande{stats.ordersMonth !== 1 ? 's' : ''} pour{' '}
                {stats.catalogVisitsMonth} visite{stats.catalogVisitsMonth !== 1 ? 's' : ''} du catalogue ce mois.
              </p>
            </article>
          </section>

          <div className="charts-grid">
            <section className="chart-card" aria-label="Visites des sept derniers jours">
              <h3>Sept derniers jours</h3>
              <div className="admin-visit-chart">
                {stats.days.map((day) => (
                  <div key={day.date} className="admin-visit-col">
                    <span className="admin-visit-count">{day.count}</span>
                    <div className="admin-visit-track">
                      <div
                        className="admin-visit-bar"
                        style={{ height: `${Math.max(4, (day.count / maxDay) * 100)}%` }}
                      />
                    </div>
                    <span className="admin-visit-label">{dayLabel(day.date)}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="chart-card" aria-label="Produits les plus vus">
              <h3>Produits vus sur 30 jours</h3>
              {stats.products.length === 0 ? (
                <p className="admin-analytics-note">Aucune fiche produit consultée pour le moment.</p>
              ) : (
                <ol className="admin-visit-products">
                  {stats.products.map((product) => (
                    <li key={product.id}>
                      <span>{product.name}</span>
                      <strong>{product.views}</strong>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </>
      ) : null}

      <style>{`
        .admin-analytics-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: var(--space-5);
        }

        .admin-analytics-toolbar p,
        .admin-analytics-note {
          margin: 0.35rem 0 0;
          color: var(--text-muted);
          font-size: var(--font-size-sm);
        }

        .admin-visit-chart {
          display: grid;
          grid-template-columns: repeat(7, minmax(0, 1fr));
          gap: 0.5rem;
          min-height: 180px;
          align-items: end;
        }

        .admin-visit-col {
          display: flex;
          flex-direction: column;
          align-items: center;
          min-width: 0;
          height: 180px;
        }

        .admin-visit-count,
        .admin-visit-label {
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-visit-track {
          flex: 1;
          width: 100%;
          max-width: 2.2rem;
          display: flex;
          align-items: flex-end;
          background: var(--gray-100);
          border-radius: var(--radius-sm);
          overflow: hidden;
        }

        .admin-visit-bar {
          width: 100%;
          background: var(--primary);
          border-radius: var(--radius-sm);
        }

        .admin-visit-products {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          gap: 0.75rem;
        }

        .admin-visit-products li {
          display: flex;
          justify-content: space-between;
          gap: 1rem;
        }

        .admin-visit-products span {
          overflow-wrap: anywhere;
        }

        .admin-table-error {
          color: var(--danger);
        }
      `}</style>
    </div>
  )
}
