import { useEffect, useMemo, useState } from 'react'
import { Pagination } from '../Pagination'
import { fetchAdminOrders, fetchAdminUsers } from '../../services/admin'
import type { AdminOrder, AdminUser } from '../../types/admin'
import { ADMIN_PAGE_SIZE } from '../../types/admin'
import { useFormatMoney } from '../../hooks/useShopSettings'

const ROLE_FILTERS = [
  { value: 'user', label: 'Client' },
  { value: 'admin', label: 'Administrateur' },
] as const

type RoleFilter = (typeof ROLE_FILTERS)[number]['value']

function roleKey(role: string): string {
  return role.trim().toLowerCase()
}

function roleLabel(role: string): string {
  const key = roleKey(role)
  if (key === 'user') return 'Client'
  if (key === 'admin') return 'Administrateur'
  return role.trim()
}

function roleClass(role: string): string {
  const key = roleKey(role)
  if (key === 'admin') return 'processing'
  if (key === 'user') return 'active'
  return ''
}

function isRoleFilter(value: string): value is RoleFilter {
  return ROLE_FILTERS.some((item) => item.value === value)
}

function displayText(value: string): string {
  return value.trim() || '—'
}

function statusClass(status: string): string {
  const normalized = status.trim().toLowerCase()
  if (normalized === 'en attente') return 'pending'
  if (normalized === 'en cours') return 'processing'
  if (normalized === 'expédiée' || normalized === 'expediee') return 'shipped'
  if (normalized === 'livrée' || normalized === 'livree') return 'completed'
  if (normalized === 'annulée' || normalized === 'annulee') return 'cancelled'
  return ''
}

function matchesSearch(user: AdminUser, term: string): boolean {
  if (!term) return true
  const idText = String(user.id)
  return (
    idText.includes(term) ||
    `#${idText}`.includes(term) ||
    user.name.toLowerCase().includes(term) ||
    user.email.toLowerCase().includes(term)
  )
}

export function AdminUsersSection() {
  const formatMoney = useFormatMoney()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedRole, setSelectedRole] = useState<RoleFilter | ''>('')
  const [page, setPage] = useState(1)
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null)
  const [clientOrders, setClientOrders] = useState<AdminOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [ordersReloadKey, setOrdersReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)

    fetchAdminUsers()
      .then((data) => {
        if (active) setUsers(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setUsers([])
        setError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger les clients.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  useEffect(() => {
    if (!selectedUser) return
    const userId = selectedUser.id
    let active = true
    setClientOrders([])
    setOrdersLoading(true)
    setOrdersError(null)

    fetchAdminOrders()
      .then((data) => {
        if (!active) return
        setClientOrders(data.filter((order) => order.userId === userId))
      })
      .catch((reason: unknown) => {
        if (!active) return
        setClientOrders([])
        setOrdersError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger les commandes de ce client.',
        )
      })
      .finally(() => {
        if (active) setOrdersLoading(false)
      })

    return () => {
      active = false
    }
  }, [selectedUser, ordersReloadKey])

  function closeDetail() {
    setSelectedUser(null)
    setClientOrders([])
    setOrdersError(null)
    setOrdersLoading(false)
  }

  const filteredUsers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    const role = roleKey(selectedRole)
    return users.filter((user) => {
      const matchesRole = !role || roleKey(user.role) === role
      return matchesRole && matchesSearch(user, term)
    })
  }, [users, searchTerm, selectedRole])

  useEffect(() => {
    setPage(1)
  }, [searchTerm, selectedRole])

  const userPageCount = Math.max(1, Math.ceil(filteredUsers.length / ADMIN_PAGE_SIZE))
  const safeUserPage = Math.min(page, userPageCount)
  const visibleUsers = filteredUsers.slice(
    (safeUserPage - 1) * ADMIN_PAGE_SIZE,
    safeUserPage * ADMIN_PAGE_SIZE,
  )

  const ordersTotal = clientOrders.reduce((sum, order) => sum + order.totalPrice, 0)
  const roleText = selectedUser ? roleLabel(selectedUser.role) : ''

  return (
    <div className="admin-users">
      {selectedUser ? (
        <section className="data-table-container" aria-label="Fiche du client">
          <div className="table-header admin-users-toolbar">
            <div>
              <h3>
                {selectedUser.name.trim()
                  ? selectedUser.name.trim()
                  : `Client #${selectedUser.id}`}
              </h3>
              <p className="admin-table-subtitle">
                {ordersLoading ? 'Chargement…' : 'Fiche du client'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={closeDetail}
            >
              Retour à la liste
            </button>
          </div>

          <div className="admin-user-detail">
            <dl className="admin-user-meta">
              <div>
                <dt>Identifiant</dt>
                <dd>#{selectedUser.id}</dd>
              </div>
              <div>
                <dt>Nom</dt>
                <dd>{displayText(selectedUser.name)}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{displayText(selectedUser.email)}</dd>
              </div>
              <div>
                <dt>Rôle</dt>
                <dd>
                  {roleText ? (
                    <span className={`status-badge ${roleClass(selectedUser.role)}`}>
                      {roleText}
                    </span>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt>Nombre de commandes</dt>
                <dd>
                  {ordersLoading ? '…' : ordersError ? '—' : clientOrders.length}
                </dd>
              </div>
              <div>
                <dt>Montant total</dt>
                <dd>
                  {ordersLoading ? '…' : ordersError ? '—' : formatMoney(ordersTotal)}
                </dd>
              </div>
            </dl>

            <h4 className="admin-user-orders-title">Commandes</h4>

            {ordersLoading ? (
              <div className="admin-table-state">
                <p>Chargement des commandes…</p>
              </div>
            ) : ordersError ? (
              <div className="admin-table-state" role="alert">
                <p className="admin-table-error">{ordersError}</p>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setOrdersReloadKey((key) => key + 1)}
                >
                  Réessayer
                </button>
              </div>
            ) : clientOrders.length === 0 ? (
              <p className="admin-user-empty">Ce client n’a aucune commande.</p>
            ) : (
              <div className="admin-table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Commande</th>
                      <th>Date</th>
                      <th>Total</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientOrders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <strong>#{order.id}</strong>
                        </td>
                        <td>{displayText(order.createdAt)}</td>
                        <td>
                          <strong>{formatMoney(order.totalPrice)}</strong>
                        </td>
                        <td>
                          {order.status.trim() ? (
                            <span className={`status-badge ${statusClass(order.status)}`}>
                              {order.status}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : (
      <div className="data-table-container">
        <div className="table-header admin-users-toolbar">
          <div>
            <h3>Clients</h3>
            <p className="admin-table-subtitle">
              {isLoading
                ? 'Chargement…'
                : `${filteredUsers.length} client${filteredUsers.length !== 1 ? 's' : ''} affiché${filteredUsers.length !== 1 ? 's' : ''} sur ${users.length}`}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={isLoading}
          >
            Actualiser
          </button>
        </div>

        <div className="admin-users-filters">
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Numéro, nom ou e-mail…"
            aria-label="Rechercher un client par numéro, nom ou e-mail"
          />
          <select
            value={selectedRole}
            onChange={(event) => {
              const value = event.target.value
              setSelectedRole(isRoleFilter(value) ? value : '')
            }}
            aria-label="Filtrer par rôle"
          >
            <option value="">Tous</option>
            {ROLE_FILTERS.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div className="admin-table-state">
            <p>Chargement des clients…</p>
          </div>
        ) : error ? (
          <div className="admin-table-state" role="alert">
            <p className="admin-table-error">{error}</p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Réessayer
            </button>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="admin-table-state">
            <p>
              {users.length === 0
                ? 'Aucun client enregistré pour le moment.'
                : 'Aucun client ne correspond à votre recherche.'}
            </p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Identifiant</th>
                  <th>Nom</th>
                  <th>E-mail</th>
                  <th>Rôle</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.map((user) => {
                  const label = roleLabel(user.role)
                  return (
                    <tr key={user.id}>
                      <td>
                        <strong>#{user.id}</strong>
                      </td>
                      <td>{displayText(user.name)}</td>
                      <td>{displayText(user.email)}</td>
                      <td>
                        {label ? (
                          <span className={`status-badge ${roleClass(user.role)}`}>
                            {label}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => setSelectedUser(user)}
                        >
                          Voir la fiche
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          currentPage={safeUserPage}
          totalPages={userPageCount}
          onPageChange={setPage}
        />
      </div>
      )}

      <style>{`
        .admin-users-toolbar {
          flex-wrap: wrap;
          gap: 1rem;
        }

        .admin-users-filters {
          display: flex;
          gap: var(--space-4);
          padding: var(--space-4) var(--space-6);
          border-bottom: 1px solid var(--gray-100);
          flex-wrap: wrap;
        }

        .admin-users-filters input,
        .admin-users-filters select {
          flex: 1 1 220px;
          padding: var(--space-3) var(--space-4);
          border: 1px solid var(--gray-200);
          border-radius: var(--radius-md);
          font-size: var(--font-size-sm);
          background: var(--white);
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

        .admin-table-subtitle {
          margin: 0.2rem 0 0;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-user-detail {
          padding: var(--space-6);
        }

        .admin-user-meta {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: var(--space-4);
          margin: 0 0 var(--space-6);
        }

        .admin-user-meta div {
          min-width: 0;
        }

        .admin-user-meta dt {
          margin: 0 0 0.2rem;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-user-meta dd {
          margin: 0;
          font-weight: var(--font-weight-bold);
          overflow-wrap: anywhere;
        }

        .admin-user-orders-title {
          margin: 0 0 var(--space-4);
          font-size: var(--font-size-lg);
        }

        .admin-user-empty {
          margin: 0;
          color: var(--text-muted);
          font-size: var(--font-size-sm);
        }

        .admin-user-detail .admin-table-state {
          padding: var(--space-4) 0 var(--space-2);
        }

        @media (max-width: 640px) {
          .admin-users-filters {
            padding: var(--space-4);
          }

          .admin-user-meta {
            grid-template-columns: 1fr;
          }

          .admin-user-detail {
            padding: var(--space-4);
          }
        }
      `}</style>
    </div>
  )
}
