import { useEffect, useMemo, useRef, useState } from 'react'
import { Pagination } from '../Pagination'
import {
  deleteAdminOrder,
  downloadAdminOrderInvoice,
  downloadAdminOrdersExcel,
  fetchAdminOrderDetails,
  fetchAdminOrders,
  updateAdminOrderStatus,
} from '../../services/admin'
import type { AdminOrder, AdminOrderFocus, AdminOrderItem } from '../../types/admin'
import { ADMIN_PAGE_SIZE } from '../../types/admin'
import { useFormatMoney } from '../../hooks/useShopSettings'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../../utils/image'

const ORDER_STATUS_FILTERS = ['En attente', 'En cours', 'Expédiée', 'Livrée', 'Validée', 'Annulée'] as const

type OrderStatus = (typeof ORDER_STATUS_FILTERS)[number]

function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUS_FILTERS as readonly string[]).includes(value)
}

function canonicalOrderStatus(status: string): OrderStatus | '' {
  const key = statusKey(status)
  return ORDER_STATUS_FILTERS.find((item) => statusKey(item) === key) ?? ''
}

function statusClass(status: string): string {
  const normalized = status.trim().toLowerCase()
  if (normalized === 'en attente') return 'pending'
  if (normalized === 'en cours') return 'processing'
  if (normalized === 'expédiée' || normalized === 'expediee') return 'shipped'
  if (normalized === 'livrée' || normalized === 'livree') return 'completed'
  if (normalized === 'validée' || normalized === 'validee') return 'completed'
  if (normalized === 'annulée' || normalized === 'annulee') return 'cancelled'
  return ''
}

function statusKey(status: string): string {
  const normalized = status.trim().toLowerCase()
  if (normalized === 'expédiée' || normalized === 'expediee') return 'expédiée'
  if (normalized === 'livrée' || normalized === 'livree') return 'livrée'
  if (normalized === 'validée' || normalized === 'validee') return 'validée'
  if (normalized === 'annulée' || normalized === 'annulee') return 'annulée'
  return normalized
}

function whatsAppPhone(phone: string): string | null {
  const raw = phone.trim()
  if (!raw || raw === 'N/A') return null
  let digits = raw.replace(/[^0-9+]/g, '')
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`
  const normalized = digits.replace(/^\+/, '')
  return normalized ? normalized : null
}

function whatsAppMessage(
  order: AdminOrder,
  formatAmount: (amount: number) => string,
): string {
  const clientName = order.clientName.startsWith('Client #') ? 'Client' : order.clientName
  const lines = order.items.map(
    (item) => `- ${itemName(item)} (Quantité : ${item.quantity}, Prix : ${formatAmount(item.price)})`,
  )
  return [
    `Bonjour ${clientName},`,
    '',
    'Vous avez commandé :',
    ...lines,
    '',
    `Pour un total de : ${formatAmount(order.totalPrice)}`,
    '',
    'Les délais de livraison sont compris entre 24 et 72 heures, avec une garantie de 7 jours.',
    '',
    'Pouvons-nous procéder au paiement ?',
    'Merci pour votre confiance.',
  ].join('\n')
}

function itemName(item: AdminOrderItem): string {
  return item.name.trim() || 'Produit indisponible'
}

function OrderItemImage({ image, name }: { image: string | null; name: string }) {
  const src = getProductImageUrl(image)
  return (
    <img
      src={src}
      alt={name}
      onError={(event) => {
        if (event.currentTarget.src !== PLACEHOLDER_IMAGE) {
          event.currentTarget.src = PLACEHOLDER_IMAGE
        }
      }}
    />
  )
}

function matchesSearch(order: AdminOrder, term: string): boolean {
  if (!term) return true
  const idText = String(order.id)
  return (
    idText.includes(term) ||
    `#${idText}`.includes(term) ||
    order.clientName.toLowerCase().includes(term) ||
    order.clientEmail.toLowerCase().includes(term)
  )
}

interface AdminOrdersSectionProps {
  focusOrder?: AdminOrderFocus | null
}

export function AdminOrdersSection({ focusOrder = null }: AdminOrdersSectionProps) {
  const formatMoney = useFormatMoney()
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [page, setPage] = useState(1)
  const [deletingOrder, setDeletingOrder] = useState<AdminOrder | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const isDeletingRef = useRef(false)
  const [whatsAppBusyId, setWhatsAppBusyId] = useState<number | null>(null)
  const whatsAppRef = useRef(false)
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null)
  const [detail, setDetail] = useState<AdminOrder | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailReloadKey, setDetailReloadKey] = useState(0)
  const [statusDraft, setStatusDraft] = useState<OrderStatus | ''>('')
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null)
  const [excelBusy, setExcelBusy] = useState(false)
  const [excelError, setExcelError] = useState<string | null>(null)
  const [excelMessage, setExcelMessage] = useState<string | null>(null)
  const [invoiceBusy, setInvoiceBusy] = useState(false)
  const [invoiceError, setInvoiceError] = useState<string | null>(null)
  const statusSaveRef = useRef(false)
  const excelBusyRef = useRef(false)
  const invoiceBusyRef = useRef(false)
  const viewedOrderIdRef = useRef<number | null>(null)
  viewedOrderIdRef.current = selectedOrderId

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
            : 'Impossible de charger les commandes.',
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
    if (!focusOrder) return
    setSelectedOrderId(focusOrder.id)
  }, [focusOrder])

  useEffect(() => {
    setPage(1)
  }, [searchTerm, selectedStatus])

  useEffect(() => {
    if (selectedOrderId === null) return
    let active = true
    setDetail(null)
    setDetailLoading(true)
    setDetailError(null)
    setPendingStatus(null)
    setStatusError(null)
    setStatusSuccess(null)
    setStatusDraft('')
    setInvoiceError(null)

    fetchAdminOrderDetails(selectedOrderId)
      .then((order) => {
        if (active) setDetail(order)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setDetail(null)
        setDetailError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger le détail de la commande.',
        )
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })

    return () => {
      active = false
    }
  }, [selectedOrderId, detailReloadKey])

  useEffect(() => {
    if (!detail || statusSaveRef.current) return
    setStatusDraft(canonicalOrderStatus(detail.status))
  }, [detail])

  function closeDetail() {
    if (statusSaveRef.current) return
    setSelectedOrderId(null)
    setDetail(null)
    setDetailError(null)
    setDetailLoading(false)
    setPendingStatus(null)
    setStatusError(null)
    setStatusSuccess(null)
    setStatusDraft('')
    setInvoiceError(null)
    viewedOrderIdRef.current = null
  }

  async function exportExcel() {
    if (excelBusyRef.current) return
    excelBusyRef.current = true
    setExcelBusy(true)
    setExcelError(null)
    setExcelMessage(null)

    try {
      await downloadAdminOrdersExcel()
      setExcelMessage('Export Excel téléchargé.')
    } catch (reason: unknown) {
      setExcelMessage(null)
      setExcelError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de télécharger l’export Excel.',
      )
    } finally {
      excelBusyRef.current = false
      setExcelBusy(false)
    }
  }

  async function downloadInvoice() {
    if (invoiceBusyRef.current || !detail) return
    const orderId = detail.id
    invoiceBusyRef.current = true
    setInvoiceBusy(true)
    setInvoiceError(null)

    try {
      await downloadAdminOrderInvoice(orderId)
    } catch (reason: unknown) {
      if (viewedOrderIdRef.current !== orderId) return
      setInvoiceError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de télécharger la facture.',
      )
    } finally {
      invoiceBusyRef.current = false
      setInvoiceBusy(false)
    }
  }

  function requestStatusChange() {
    if (statusSaveRef.current || !detail || !isOrderStatus(statusDraft)) return
    if (statusDraft === canonicalOrderStatus(detail.status)) return
    setStatusError(null)
    setStatusSuccess(null)
    setPendingStatus(statusDraft)
  }

  async function confirmStatusChange() {
    if (statusSaveRef.current || !detail || !pendingStatus) return
    const orderId = detail.id
    const previousStatus = detail.status
    const nextStatus = pendingStatus
    statusSaveRef.current = true
    setStatusSaving(true)
    setStatusError(null)
    setStatusSuccess(null)

    try {
      const savedStatus = await updateAdminOrderStatus(orderId, nextStatus)
      const applied = canonicalOrderStatus(savedStatus) || nextStatus
      setDetail((current) => (
        current && current.id === orderId ? { ...current, status: applied } : current
      ))
      setOrders((current) => current.map((order) => (
        order.id === orderId ? { ...order, status: applied } : order
      )))
      setStatusDraft(applied)
      setPendingStatus(null)
      setStatusSuccess(`Statut mis à jour : ${applied}.`)
    } catch (reason: unknown) {
      setStatusDraft(canonicalOrderStatus(previousStatus))
      setPendingStatus(null)
      setStatusSuccess(null)
      setStatusError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de modifier le statut.',
      )
    } finally {
      statusSaveRef.current = false
      setStatusSaving(false)
    }
  }

  function askDelete(order: AdminOrder) {
    if (isDeletingRef.current) return
    setDeleteError(null)
    setDeletingOrder(order)
  }

  async function confirmDelete() {
    if (isDeletingRef.current || !deletingOrder) return
    const orderId = deletingOrder.id
    isDeletingRef.current = true
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deleteAdminOrder(orderId)
      if (selectedOrderId === orderId) {
        setSelectedOrderId(null)
      }
      setDeletingOrder(null)
      setReloadKey((key) => key + 1)
    } catch (reason: unknown) {
      setDeleteError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de supprimer la commande.',
      )
    } finally {
      isDeletingRef.current = false
      setIsDeleting(false)
    }
  }

  async function validateOnWhatsApp(order: AdminOrder) {
    if (whatsAppRef.current) return
    const phone = whatsAppPhone(order.phone)
    if (!phone) return
    const accepted = window.confirm(
      `Valider la commande #${order.id} et ouvrir WhatsApp pour le ${phone} ?`,
    )
    if (!accepted) return
    whatsAppRef.current = true
    setWhatsAppBusyId(order.id)
    try {
      await updateAdminOrderStatus(order.id, 'Validée')
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(whatsAppMessage(order, formatMoney))}`
      window.open(url, '_blank', 'noopener,noreferrer')
      setReloadKey((key) => key + 1)
      if (selectedOrderId === order.id) {
        setDetailReloadKey((key) => key + 1)
      }
    } catch (reason: unknown) {
      window.alert(
        reason instanceof Error
          ? reason.message
          : 'Impossible de valider la commande.',
      )
    } finally {
      whatsAppRef.current = false
      setWhatsAppBusyId(null)
    }
  }

  const filteredOrders = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    const status = statusKey(selectedStatus)
    return orders.filter((order) => {
      const matchesStatus = !status || statusKey(order.status) === status
      return matchesStatus && matchesSearch(order, term)
    })
  }, [orders, searchTerm, selectedStatus])

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ADMIN_PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visibleOrders = filteredOrders.slice(
    (safePage - 1) * ADMIN_PAGE_SIZE,
    safePage * ADMIN_PAGE_SIZE,
  )

  const savedStatus = detail ? canonicalOrderStatus(detail.status) : ''
  const canSubmitStatus = isOrderStatus(statusDraft) && statusDraft !== savedStatus && !statusSaving

  return (
    <div className="admin-orders">
      {selectedOrderId !== null ? (
        <section className="data-table-container" aria-label="Détail de la commande">
          <div className="table-header admin-orders-toolbar">
            <div>
              <h3>
                {detail ? `Commande #${detail.id}` : `Commande #${selectedOrderId}`}
              </h3>
              <p className="admin-table-subtitle">
                {detailLoading ? 'Chargement…' : 'Détail de la commande'}
              </p>
              {invoiceError && (
                <p className="admin-orders-note admin-table-error" role="alert">{invoiceError}</p>
              )}
            </div>
            <div className="admin-orders-actions">
              {detail && (
                <>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => {
                      void downloadInvoice()
                    }}
                    disabled={invoiceBusy}
                    aria-busy={invoiceBusy}
                  >
                    {invoiceBusy ? 'Téléchargement…' : 'Télécharger la facture'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => { void validateOnWhatsApp(detail) }}
                    disabled={whatsAppBusyId === detail.id || !whatsAppPhone(detail.phone)}
                    title={whatsAppPhone(detail.phone) ? 'Valider et contacter sur WhatsApp' : 'Aucun téléphone enregistré'}
                  >
                    {whatsAppBusyId === detail.id ? 'WhatsApp…' : 'WhatsApp'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => askDelete(detail)}
                    disabled={isDeleting}
                  >
                    Supprimer
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={closeDetail}
                disabled={statusSaving}
              >
                Retour à la liste
              </button>
            </div>
          </div>

          {detailLoading ? (
            <div className="admin-table-state">
              <p>Chargement du détail…</p>
            </div>
          ) : detailError ? (
            <div className="admin-table-state" role="alert">
              <p className="admin-table-error">{detailError}</p>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setDetailReloadKey((key) => key + 1)}
              >
                Réessayer
              </button>
            </div>
          ) : detail ? (
            <div className="admin-order-detail">
              <dl className="admin-order-meta">
                <div>
                  <dt>Numéro</dt>
                  <dd>#{detail.id}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>{detail.createdAt || '—'}</dd>
                </div>
                <div>
                  <dt>Statut</dt>
                  <dd>
                    <span className={`status-badge ${statusClass(detail.status)}`}>
                      {detail.status}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Client</dt>
                  <dd>{detail.clientName}</dd>
                </div>
                <div>
                  <dt>E-mail</dt>
                  <dd>{detail.clientEmail !== 'N/A' ? detail.clientEmail : '—'}</dd>
                </div>
                <div>
                  <dt>Téléphone</dt>
                  <dd>{detail.phone !== 'N/A' ? detail.phone : '—'}</dd>
                </div>
              </dl>

              <form
                className="admin-order-status"
                onSubmit={(event) => {
                  event.preventDefault()
                  requestStatusChange()
                }}
              >
                <label htmlFor="adminOrderStatus">Modifier le statut</label>
                <div className="admin-order-status-controls">
                  <select
                    id="adminOrderStatus"
                    value={statusDraft}
                    onChange={(event) => {
                      const value = event.target.value
                      setStatusDraft(isOrderStatus(value) ? value : '')
                      setStatusError(null)
                      setStatusSuccess(null)
                    }}
                    disabled={statusSaving || pendingStatus !== null}
                  >
                    {statusDraft === '' && (
                      <option value="">Choisir un statut</option>
                    )}
                    {ORDER_STATUS_FILTERS.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="btn btn-sm btn-primary"
                    disabled={!canSubmitStatus || pendingStatus !== null}
                  >
                    {statusSaving ? 'Enregistrement…' : 'Enregistrer le statut'}
                  </button>
                </div>
                {statusError && (
                  <p className="admin-table-error" role="alert">{statusError}</p>
                )}
                {statusSuccess && (
                  <p className="admin-order-status-success" role="status">{statusSuccess}</p>
                )}
              </form>

              {detail.items.length === 0 ? (
                <p className="admin-order-empty">Aucun produit enregistré pour cette commande.</p>
              ) : (
                <ul className="admin-order-lines">
                  {detail.items.map((item, index) => {
                    const name = itemName(item)
                    return (
                      <li key={`${item.productId ?? 'item'}-${index}`} className="admin-order-line">
                        <OrderItemImage image={item.imageUrl} name={name} />
                        <div className="admin-order-line-info">
                          <strong>{name}</strong>
                          <span>Quantité : {item.quantity}</span>
                          <span>Prix unitaire : {formatMoney(item.price)}</span>
                        </div>
                        <strong>Sous-total : {formatMoney(item.price * item.quantity)}</strong>
                      </li>
                    )
                  })}
                </ul>
              )}

              <p className="admin-order-total">
                Total <strong>{formatMoney(detail.totalPrice)}</strong>
              </p>
            </div>
          ) : null}

          {detail && pendingStatus && (
            <div className="modal-overlay active" role="presentation">
              <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="orderStatusTitle"
              >
                <div className="modal-header">
                  <h3 id="orderStatusTitle">Confirmer le statut</h3>
                </div>
                <div className="modal-body">
                  {pendingStatus === 'Livrée' ? (
                    <p>
                      Le passage au statut Livrée déclenche une tentative d’envoi de la facture
                      par e-mail au client. Confirmer cette modification ?
                    </p>
                  ) : (
                    <p>
                      Confirmer le statut « {pendingStatus} » pour la commande #{detail.id} ?
                    </p>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setPendingStatus(null)}
                    disabled={statusSaving}
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      void confirmStatusChange()
                    }}
                    disabled={statusSaving}
                  >
                    {statusSaving ? 'Enregistrement…' : 'Confirmer'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
      <div className="data-table-container">
        <div className="table-header admin-orders-toolbar">
          <div>
            <h3>Commandes</h3>
            <p className="admin-table-subtitle">
              {isLoading
                ? 'Chargement…'
                : `${filteredOrders.length} commande${filteredOrders.length !== 1 ? 's' : ''} affichée${filteredOrders.length !== 1 ? 's' : ''} sur ${orders.length}`}
            </p>
            {excelError ? (
              <p className="admin-orders-note admin-table-error" role="alert">{excelError}</p>
            ) : excelMessage ? (
              <p className="admin-orders-note admin-order-status-success" role="status">{excelMessage}</p>
            ) : null}
          </div>
          <div className="admin-orders-actions">
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={isLoading}
            >
              Actualiser
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                void exportExcel()
              }}
              disabled={excelBusy}
              aria-busy={excelBusy}
            >
              {excelBusy ? 'Export…' : 'Exporter Excel'}
            </button>
          </div>
        </div>

        <div className="admin-orders-filters">
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Numéro, nom ou e-mail…"
            aria-label="Rechercher une commande par numéro, nom ou e-mail"
          />
          <select
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(event.target.value)}
            aria-label="Filtrer par statut"
          >
            <option value="">Tous</option>
            {ORDER_STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div className="admin-table-state">
            <p>Chargement des commandes…</p>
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
        ) : filteredOrders.length === 0 ? (
          <div className="admin-table-state">
            <p>
              {orders.length === 0
                ? 'Aucune commande enregistrée pour le moment.'
                : 'Aucune commande ne correspond à votre recherche.'}
            </p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Commande</th>
                  <th>Client</th>
                  <th>E-mail</th>
                  <th>Téléphone</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Statut</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>#{order.id}</strong>
                    </td>
                    <td>{order.clientName}</td>
                    <td>{order.clientEmail !== 'N/A' ? order.clientEmail : '—'}</td>
                    <td>{order.phone !== 'N/A' ? order.phone : '—'}</td>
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
                      <div className="admin-orders-row-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => setSelectedOrderId(order.id)}
                        >
                          Voir le détail
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => { void validateOnWhatsApp(order) }}
                          disabled={whatsAppBusyId === order.id || !whatsAppPhone(order.phone)}
                          title={whatsAppPhone(order.phone) ? 'Valider et contacter sur WhatsApp' : 'Aucun téléphone enregistré'}
                        >
                          {whatsAppBusyId === order.id ? 'WhatsApp…' : 'WhatsApp'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => askDelete(order)}
                          disabled={isDeleting}
                        >
                          Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setPage}
        />
      </div>
      )}

      {deletingOrder && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (!isDeleting && event.target === event.currentTarget) setDeletingOrder(null)
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="deleteOrderTitle">
            <div className="modal-header">
              <h3 id="deleteOrderTitle">Confirmer la suppression</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDeletingOrder(null)}
                disabled={isDeleting}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p>
                Voulez-vous vraiment supprimer la commande <strong>#{deletingOrder.id}</strong> ?
              </p>
              <p>Ses lignes de commande seront également retirées.</p>
              {deleteError && (
                <p className="auth-message auth-message-error" role="alert">{deleteError}</p>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeletingOrder(null)}
                disabled={isDeleting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => { void confirmDelete() }}
                disabled={isDeleting}
              >
                {isDeleting ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .admin-orders-toolbar {
          flex-wrap: wrap;
          gap: 1rem;
        }

        .admin-orders-actions,
        .admin-orders-row-actions {
          display: flex;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .admin-orders-note {
          margin: 0.45rem 0 0;
          font-size: var(--font-size-sm);
          overflow-wrap: anywhere;
        }

        .admin-orders-filters {
          display: flex;
          gap: var(--space-4);
          padding: var(--space-4) var(--space-6);
          border-bottom: 1px solid var(--gray-100);
          flex-wrap: wrap;
        }

        .admin-orders-filters input,
        .admin-orders-filters select {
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

        .admin-order-detail {
          padding: var(--space-6);
        }

        .admin-order-meta {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: var(--space-4);
          margin: 0 0 var(--space-6);
        }

        .admin-order-meta div {
          min-width: 0;
        }

        .admin-order-meta dt {
          margin: 0 0 0.2rem;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-order-meta dd {
          margin: 0;
          font-weight: var(--font-weight-bold);
          overflow-wrap: anywhere;
        }

        .admin-order-lines {
          list-style: none;
          margin: 0;
          padding: 0;
          border-top: 1px solid var(--gray-100);
        }

        .admin-order-line {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: var(--space-4);
          padding: var(--space-4) 0;
          border-bottom: 1px solid var(--gray-100);
        }

        .admin-order-line img {
          width: 56px;
          height: 56px;
          object-fit: cover;
          border-radius: var(--radius-md);
          background: var(--gray-100);
          flex: 0 0 auto;
        }

        .admin-order-line-info {
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
          flex: 1;
          min-width: 0;
        }

        .admin-order-line-info span,
        .admin-order-empty {
          color: var(--text-muted);
          font-size: var(--font-size-sm);
        }

        .admin-order-empty {
          margin: 0 0 var(--space-4);
        }

        .admin-order-total {
          display: flex;
          justify-content: flex-end;
          gap: var(--space-4);
          margin: var(--space-4) 0 0;
          font-size: var(--font-size-lg);
        }

        .admin-order-status {
          display: flex;
          flex-direction: column;
          gap: var(--space-3);
          margin-bottom: var(--space-6);
          padding: var(--space-4);
          border: 1px solid var(--gray-100);
          border-radius: var(--radius-md);
          background: var(--gray-50);
        }

        .admin-order-status-controls {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-3);
        }

        .admin-order-status select {
          flex: 1 1 220px;
          padding: var(--space-3) var(--space-4);
          border: 1px solid var(--gray-200);
          border-radius: var(--radius-md);
          font-size: var(--font-size-sm);
          background: var(--white);
        }

        .admin-order-status p {
          margin: 0;
        }

        .admin-order-status-success {
          color: var(--success, #0f766e);
        }

        @media (max-width: 640px) {
          .admin-orders-actions {
            width: 100%;
          }

          .admin-orders-actions .btn {
            flex: 1 1 auto;
          }

          .admin-orders-filters {
            padding: var(--space-4);
          }

          .admin-order-meta {
            grid-template-columns: 1fr;
          }

          .admin-order-detail {
            padding: var(--space-4);
          }
        }
      `}</style>
    </div>
  )
}
