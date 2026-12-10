import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  fetchProducts,
} from '../../services/products'
import type { Category } from '../../types/product'

function readError(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message.trim()
    ? reason.message
    : fallback
}

export function AdminCategoriesSection() {
  const [categories, setCategories] = useState<Category[]>([])
  const [productCounts, setProductCounts] = useState<Record<string, number>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const isSavingRef = useRef(false)

  const [deletingTarget, setDeletingTarget] = useState<Category | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const isDeletingRef = useRef(false)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)

    Promise.allSettled([fetchCategories(), fetchProducts()])
      .then(([categoriesResult, productsResult]) => {
        if (!active) return
        if (categoriesResult.status === 'fulfilled') {
          setCategories(categoriesResult.value)
        } else {
          setCategories([])
          setError(readError(
            categoriesResult.reason,
            'Impossible de charger les catégories.',
          ))
        }

        const counts: Record<string, number> = {}
        if (productsResult.status === 'fulfilled') {
          for (const product of productsResult.value) {
            const key = (product.category ?? '').trim().toLowerCase()
            if (!key) continue
            counts[key] = (counts[key] ?? 0) + 1
          }
        }
        setProductCounts(counts)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  function openForm() {
    if (isSavingRef.current) return
    setName('')
    setIcon('')
    setFormError(null)
    setIsFormOpen(true)
  }

  function closeForm() {
    if (isSavingRef.current) return
    setIsFormOpen(false)
    setFormError(null)
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSavingRef.current) return
    const cleanName = name.trim()
    if (!cleanName) {
      setFormError('Le nom de la catégorie est requis.')
      return
    }

    isSavingRef.current = true
    setIsSaving(true)
    setFormError(null)
    try {
      await createCategory(cleanName, icon)
      setIsFormOpen(false)
      setReloadKey((key) => key + 1)
    } catch (reason: unknown) {
      setFormError(readError(reason, 'Impossible de créer la catégorie.'))
    } finally {
      isSavingRef.current = false
      setIsSaving(false)
    }
  }

  function askDelete(category: Category) {
    if (isDeletingRef.current) return
    setDeleteError(null)
    setDeletingTarget(category)
  }

  async function confirmDelete() {
    if (isDeletingRef.current || !deletingTarget) return
    isDeletingRef.current = true
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deleteCategory(deletingTarget.id)
      setDeletingTarget(null)
      setReloadKey((key) => key + 1)
    } catch (reason: unknown) {
      setDeleteError(readError(reason, 'Impossible de supprimer la catégorie.'))
    } finally {
      isDeletingRef.current = false
      setIsDeleting(false)
    }
  }

  return (
    <div className="admin-categories">
      <div className="data-table-container">
        <div className="table-header admin-categories-toolbar">
          <div>
            <h3>Catégories</h3>
            <p className="admin-table-subtitle">
              {isLoading
                ? 'Chargement…'
                : `${categories.length} catégorie${categories.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <div className="admin-categories-actions">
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
              onClick={openForm}
              disabled={isSaving}
            >
              + Ajouter une catégorie
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="admin-table-state">
            <p>Chargement des catégories…</p>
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
        ) : categories.length === 0 ? (
          <div className="admin-table-state">
            <p>Aucune catégorie enregistrée pour le moment.</p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Icône</th>
                  <th>Nom</th>
                  <th>Produits</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => {
                  const count = productCounts[category.name.trim().toLowerCase()] ?? 0
                  return (
                    <tr key={category.id}>
                      <td>{category.icon?.trim() || '—'}</td>
                      <td>
                        <strong>{category.name}</strong>
                      </td>
                      <td>{count}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => askDelete(category)}
                          disabled={isDeleting}
                        >
                          Supprimer
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormOpen && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (!isSaving && event.target === event.currentTarget) closeForm()
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="categoryFormTitle">
            <div className="modal-header">
              <h3 id="categoryFormTitle">Ajouter une catégorie</h3>
              <button
                type="button"
                className="modal-close"
                onClick={closeForm}
                disabled={isSaving}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={(event) => { void handleCreate(event) }}>
              <div className="modal-body">
                <div className="form-group">
                  <label htmlFor="categoryName">Nom</label>
                  <input
                    id="categoryName"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    disabled={isSaving}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="categoryIcon">Icône</label>
                  <input
                    id="categoryIcon"
                    value={icon}
                    onChange={(event) => setIcon(event.target.value)}
                    disabled={isSaving}
                    placeholder="📦"
                  />
                </div>
                {formError && (
                  <p className="auth-message auth-message-error" role="alert">{formError}</p>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeForm} disabled={isSaving}>
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  {isSaving ? 'Enregistrement…' : 'Ajouter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingTarget && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (!isDeleting && event.target === event.currentTarget) setDeletingTarget(null)
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="deleteCategoryTitle">
            <div className="modal-header">
              <h3 id="deleteCategoryTitle">Confirmer la suppression</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDeletingTarget(null)}
                disabled={isDeleting}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p>
                Voulez-vous vraiment supprimer la catégorie{' '}
                <strong>{deletingTarget.name}</strong> ?
              </p>
              <p>Les produits déjà classés dans cette catégorie conservent leur nom de catégorie.</p>
              {deleteError && (
                <p className="auth-message auth-message-error" role="alert">{deleteError}</p>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeletingTarget(null)}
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
        .admin-categories-toolbar,
        .admin-categories-actions {
          display: flex;
          gap: 0.75rem;
          flex-wrap: wrap;
          align-items: center;
        }

        .admin-categories-toolbar {
          justify-content: space-between;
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

        .admin-table-error {
          color: var(--danger);
        }
      `}</style>
    </div>
  )
}
