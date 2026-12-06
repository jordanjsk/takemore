import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Pagination } from '../Pagination'
import { ADMIN_PAGE_SIZE } from '../../types/admin'
import {
  createProduct,
  deleteProduct,
  fetchCategories,
  fetchProducts,
  updateProduct,
  uploadProductImage,
  validateProductImageFile,
} from '../../services/products'
import { useFormatMoney } from '../../hooks/useShopSettings'
import type { Category, Product } from '../../types/product'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../../utils/image'

type ProductFormSection = 'info' | 'price' | 'image' | 'description'

const PRODUCT_FORM_SECTIONS: ReadonlyArray<{ id: ProductFormSection; label: string }> = [
  { id: 'info', label: 'Informations' },
  { id: 'price', label: 'Prix et stock' },
  { id: 'image', label: 'Image' },
  { id: 'description', label: 'Description' },
]

interface ProductFormState {
  name: string
  price: string
  stock: string
  category: string
  rating: string
  description: string
  image: string
}

function emptyFormState(): ProductFormState {
  return {
    name: '',
    price: '',
    stock: '0',
    category: '',
    rating: '0',
    description: '',
    image: '',
  }
}

function displayProductName(name: unknown): string {
  return typeof name === 'string' ? name : ''
}

function readLoadError(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message.trim()
    ? reason.message
    : fallback
}

function toFormState(product: Product): ProductFormState {
  return {
    name: displayProductName(product.name),
    price: String(product.price ?? 0),
    stock: String(product.stock ?? 0),
    category: product.category ?? '',
    rating: String(product.rating ?? 0),
    description: product.description ?? '',
    image: product.image ?? '',
  }
}

function ProductThumb({ image, name }: { image: string | null; name: string }) {
  const [src, setSrc] = useState(() => getProductImageUrl(image))

  useEffect(() => {
    setSrc(getProductImageUrl(image))
  }, [image])

  return (
    <img
      src={src}
      alt={name}
      className="admin-product-thumb"
      onError={() => {
        setSrc((current) => (current === PLACEHOLDER_IMAGE ? current : PLACEHOLDER_IMAGE))
      }}
    />
  )
}

export function AdminProductsSection() {
  const formatMoney = useFormatMoney()
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [categoriesError, setCategoriesError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [page, setPage] = useState(1)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [form, setForm] = useState<ProductFormState>(emptyFormState)
  const [formSection, setFormSection] = useState<ProductFormSection>('info')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const isSavingRef = useRef(false)
  const uploadedImageRef = useRef<{ file: File; filename: string } | null>(null)

  const [deletingTarget, setDeletingTarget] = useState<Product | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const isDeletingRef = useRef(false)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)
    setCategoriesError(null)

    Promise.allSettled([fetchProducts(), fetchCategories()])
      .then(([productsResult, categoriesResult]) => {
        if (!active) return

        if (productsResult.status === 'fulfilled') {
          setProducts(productsResult.value)
        } else {
          setProducts([])
          setError(readLoadError(
            productsResult.reason,
            'Impossible de charger les produits.',
          ))
        }

        if (categoriesResult.status === 'fulfilled') {
          setCategories(categoriesResult.value)
        } else {
          setCategories([])
          setCategoriesError(readLoadError(
            categoriesResult.reason,
            'Impossible de charger les catégories.',
          ))
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const categoryOptions = useMemo(() => {
    const names = new Set<string>()
    categories.forEach((cat) => {
      if (cat.name?.trim()) names.add(cat.name.trim())
    })
    products.forEach((product) => {
      if (product.category?.trim()) names.add(product.category.trim())
    })
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [categories, products])

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    const category = selectedCategory.trim().toLowerCase()

    return products.filter((product) => {
      const matchesName =
        !term || displayProductName(product.name).toLowerCase().includes(term)
      const matchesCategory =
        !category || (product.category ?? '').trim().toLowerCase() === category
      return matchesName && matchesCategory
    })
  }, [products, searchTerm, selectedCategory])

  useEffect(() => {
    setPage(1)
  }, [searchTerm, selectedCategory])

  const productPageCount = Math.max(1, Math.ceil(filteredProducts.length / ADMIN_PAGE_SIZE))
  const safeProductPage = Math.min(page, productPageCount)
  const visibleProducts = filteredProducts.slice(
    (safeProductPage - 1) * ADMIN_PAGE_SIZE,
    safeProductPage * ADMIN_PAGE_SIZE,
  )

  function clearSelectedFile() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    setPreviewUrl(null)
    setSelectedFile(null)
  }

  function forgetUploadedImage() {
    uploadedImageRef.current = null
  }

  function openCreateModal() {
    clearSelectedFile()
    forgetUploadedImage()
    setEditingProduct(null)
    setForm(emptyFormState())
    setFormSection('info')
    setFormError(null)
    setIsModalOpen(true)
  }

  function openEditModal(product: Product) {
    clearSelectedFile()
    forgetUploadedImage()
    setEditingProduct(product)
    setForm(toFormState(product))
    setFormSection('info')
    setFormError(null)
    setIsModalOpen(true)
  }

  function closeModal() {
    if (isSaving) return
    clearSelectedFile()
    forgetUploadedImage()
    setIsModalOpen(false)
    setEditingProduct(null)
    setFormError(null)
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    clearSelectedFile()
    setFormError(null)

    if (uploadedImageRef.current?.file !== file) {
      forgetUploadedImage()
    }

    if (!file) return

    const validationError = validateProductImageFile(file)
    if (validationError) {
      setFormError(validationError)
      event.target.value = ''
      forgetUploadedImage()
      return
    }

    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSavingRef.current) return

    setFormError(null)

    const cleanName = form.name.trim()
    if (!cleanName) {
      setFormSection('info')
      setFormError('Le nom du produit est requis.')
      return
    }

    const parsedPrice = Number(form.price)
    if (!form.price.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormSection('price')
      setFormError('Le prix doit être un nombre positif ou nul.')
      return
    }

    const parsedStock = Number(form.stock)
    if (
      !form.stock.trim() ||
      !Number.isInteger(parsedStock) ||
      parsedStock < 0
    ) {
      setFormSection('price')
      setFormError('Le stock doit être un entier positif ou nul.')
      return
    }

    const parsedRating = form.rating.trim() === '' ? 0 : Number(form.rating)
    if (!Number.isFinite(parsedRating) || parsedRating < 0 || parsedRating > 5) {
      setFormSection('price')
      setFormError('La note doit être comprise entre 0 et 5.')
      return
    }

    isSavingRef.current = true
    setIsSaving(true)
    try {
      let imageName = form.image.trim()
      if (selectedFile) {
        const remembered = uploadedImageRef.current
        if (remembered?.file === selectedFile) {
          imageName = remembered.filename
        } else {
          forgetUploadedImage()
          imageName = await uploadProductImage(selectedFile)
          uploadedImageRef.current = { file: selectedFile, filename: imageName }
        }
      }

      const payload = {
        name: cleanName,
        price: parsedPrice,
        stock: parsedStock,
        description: form.description.trim(),
        category: form.category.trim(),
        image: imageName,
        rating: parsedRating,
      }

      if (editingProduct) {
        await updateProduct(editingProduct.id, payload)
      } else {
        await createProduct(payload)
      }

      clearSelectedFile()
      forgetUploadedImage()
      setIsModalOpen(false)
      setEditingProduct(null)
      setReloadKey((k) => k + 1)
    } catch (reason: unknown) {
      setFormError(
        reason instanceof Error
          ? reason.message
          : 'Impossible d’enregistrer le produit.',
      )
    } finally {
      isSavingRef.current = false
      setIsSaving(false)
    }
  }

  function askDelete(product: Product) {
    if (isDeletingRef.current) return
    setDeleteError(null)
    setDeletingTarget(product)
  }

  async function handleConfirmDelete() {
    if (isDeletingRef.current || !deletingTarget) return
    const product = deletingTarget
    isDeletingRef.current = true
    setIsDeleting(true)
    setDeleteError(null)

    try {
      await deleteProduct(product.id)
      if (editingProduct?.id === product.id) {
        closeModal()
      }
      setDeletingTarget(null)
      setReloadKey((k) => k + 1)
    } catch (reason: unknown) {
      setDeleteError(
        reason instanceof Error
          ? reason.message
          : 'Impossible de supprimer le produit.',
      )
    } finally {
      isDeletingRef.current = false
      setIsDeleting(false)
    }
  }

  const activePreviewSrc = previewUrl
    ? previewUrl
    : form.image
      ? getProductImageUrl(form.image)
      : null

  return (
    <div className="admin-products">
      <div className="data-table-container">
        <div className="table-header admin-products-toolbar">
          <div>
            <h3>Produits</h3>
            <p className="admin-table-subtitle">
              {isLoading
                ? 'Chargement…'
                : `${filteredProducts.length} produit${filteredProducts.length !== 1 ? 's' : ''} affiché${filteredProducts.length !== 1 ? 's' : ''} sur ${products.length}`}
            </p>
          </div>

          <div className="admin-products-actions">
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={isLoading}
            >
              Actualiser
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={openCreateModal}
            >
              + Ajouter un produit
            </button>
          </div>
        </div>

        <div className="admin-products-filters">
          <input
            type="text"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Rechercher un produit par nom..."
            aria-label="Rechercher un produit par nom"
          />

          <select
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
            aria-label="Filtrer par catégorie"
          >
            <option value="">Toutes les catégories</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {!isLoading && categoriesError && (
          <div className="admin-categories-error" role="alert">
            <p className="admin-table-error">
              Les catégories n’ont pas pu être chargées. Les produits restent affichés.
              {' '}
              {categoriesError}
            </p>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Réessayer les catégories
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="admin-table-state">
            <p>Chargement des produits…</p>
          </div>
        ) : error ? (
          <div className="admin-table-state" role="alert">
            <p className="admin-table-error">{error}</p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              Réessayer
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="admin-table-state">
            <p>
              {products.length === 0
                ? 'Aucun produit enregistré pour le moment.'
                : 'Aucun produit ne correspond à votre recherche.'}
            </p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Nom</th>
                  <th>Catégorie</th>
                  <th>Prix</th>
                  <th>Stock</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => {
                  const stockValue = product.stock ?? 0
                  const ratingValue = Number(product.rating ?? 0)
                  return (
                    <tr key={product.id}>
                      <td>
                        <ProductThumb image={product.image} name={displayProductName(product.name)} />
                      </td>
                      <td>
                        <strong>{displayProductName(product.name)}</strong>
                      </td>
                      <td>{product.category || '—'}</td>
                      <td>
                        <strong>{formatMoney(product.price)}</strong>
                      </td>
                      <td>
                        <span
                          className={`status-badge ${
                            stockValue <= 0
                              ? 'cancelled'
                              : stockValue <= 5
                                ? 'pending'
                                : 'completed'
                          }`}
                        >
                          {stockValue}
                        </span>
                      </td>
                      <td>{ratingValue > 0 ? `★ ${ratingValue.toFixed(1)}` : '—'}</td>
                      <td>
                        <div className="action-btns admin-product-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => openEditModal(product)}
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => askDelete(product)}
                            disabled={isDeleting}
                          >
                            Supprimer
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          currentPage={safeProductPage}
          totalPages={productPageCount}
          onPageChange={setPage}
        />
      </div>

      {isModalOpen && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeModal()
          }}
        >
          <div
            className="modal modal-large admin-product-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="productModalTitle"
          >
            <div className="modal-header">
              <h3 id="productModalTitle">
                {editingProduct ? `Modifier : ${displayProductName(editingProduct.name)}` : 'Ajouter un produit'}
              </h3>
              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                aria-label="Fermer"
                disabled={isSaving}
              >
                ✕
              </button>
            </div>

            <form className="admin-product-form-shell" onSubmit={handleSave}>
              <div className="modal-body">
                <div className="admin-product-layout">
                  <nav className="admin-product-nav" aria-label="Sections du produit">
                    {PRODUCT_FORM_SECTIONS.map((section) => (
                      <button
                        key={section.id}
                        type="button"
                        className={formSection === section.id ? 'active' : ''}
                        aria-current={formSection === section.id ? 'true' : undefined}
                        onClick={() => setFormSection(section.id)}
                        disabled={isSaving}
                      >
                        {section.label}
                      </button>
                    ))}
                  </nav>

                  <div className="admin-product-panel">
                    {formSection === 'info' && (
                      <>
                        <div className="form-group">
                          <label htmlFor="adminProductName">Nom *</label>
                          <input
                            id="adminProductName"
                            type="text"
                            value={form.name}
                            onChange={(e) => setForm({ ...form, name: e.target.value })}
                            disabled={isSaving}
                          />
                        </div>
                        <div className="form-group">
                          <label htmlFor="adminProductCategory">Catégorie</label>
                          <input
                            id="adminProductCategory"
                            type="text"
                            list="adminCategorySuggestions"
                            value={form.category}
                            onChange={(e) => setForm({ ...form, category: e.target.value })}
                            placeholder="Ex: Montres, Accessoires..."
                            disabled={isSaving}
                          />
                          <datalist id="adminCategorySuggestions">
                            {categoryOptions.map((cat) => (
                              <option key={cat} value={cat} />
                            ))}
                          </datalist>
                        </div>
                      </>
                    )}

                    {formSection === 'price' && (
                      <>
                        <div className="form-group">
                          <label htmlFor="adminProductPrice">Prix ($) *</label>
                          <input
                            id="adminProductPrice"
                            type="number"
                            min="0"
                            step="0.01"
                            value={form.price}
                            onChange={(e) => setForm({ ...form, price: e.target.value })}
                            disabled={isSaving}
                          />
                        </div>
                        <div className="form-group">
                          <label htmlFor="adminProductStock">Stock *</label>
                          <input
                            id="adminProductStock"
                            type="number"
                            min="0"
                            step="1"
                            value={form.stock}
                            onChange={(e) => setForm({ ...form, stock: e.target.value })}
                            disabled={isSaving}
                          />
                        </div>
                        <div className="form-group">
                          <label htmlFor="adminProductRating">Note (0 à 5)</label>
                          <input
                            id="adminProductRating"
                            type="number"
                            min="0"
                            max="5"
                            step="0.1"
                            value={form.rating}
                            onChange={(e) => setForm({ ...form, rating: e.target.value })}
                            disabled={isSaving}
                          />
                        </div>
                      </>
                    )}

                    {formSection === 'image' && (
                      <>
                        <div className="form-group">
                          <label htmlFor="adminProductImage">
                            Image (PNG, JPG, GIF, WEBP — max 16 Mo)
                          </label>
                          <input
                            id="adminProductImage"
                            className="admin-product-file"
                            type="file"
                            accept=".png,.jpg,.jpeg,.gif,.webp"
                            onChange={handleFileChange}
                            disabled={isSaving}
                          />
                        </div>
                        {activePreviewSrc && (
                          <div className="admin-image-preview">
                            <img
                              src={activePreviewSrc}
                              alt="Aperçu du produit"
                              onError={(event) => {
                                event.currentTarget.src = PLACEHOLDER_IMAGE
                              }}
                            />
                            <span className="admin-table-subtitle">
                              {selectedFile
                                ? `Nouvelle image sélectionnée : ${selectedFile.name}`
                                : `Image actuelle : ${form.image}`}
                            </span>
                          </div>
                        )}
                      </>
                    )}

                    {formSection === 'description' && (
                      <div className="form-group">
                        <label htmlFor="adminProductDescription">Description</label>
                        <textarea
                          id="adminProductDescription"
                          rows={5}
                          value={form.description}
                          onChange={(e) => setForm({ ...form, description: e.target.value })}
                          disabled={isSaving}
                        />
                      </div>
                    )}

                    {formError && (
                      <p className="auth-message auth-message-error" role="alert">
                        {formError}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeModal}
                  disabled={isSaving}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  {isSaving
                    ? 'Enregistrement…'
                    : editingProduct
                      ? 'Enregistrer les modifications'
                      : 'Créer le produit'}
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
            if (!isDeleting && event.target === event.currentTarget) {
              setDeletingTarget(null)
            }
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deleteProductTitle"
          >
            <div className="modal-header">
              <h3 id="deleteProductTitle">Confirmer la suppression</h3>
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
                Voulez-vous vraiment supprimer le produit{' '}
                <strong>{displayProductName(deletingTarget.name)}</strong> ?
              </p>
              <p>
                Les lignes de commande liées à ce produit seront aussi retirées.
                Si des avis y sont attachés, la suppression peut être refusée.
              </p>
              {deleteError && (
                <p className="auth-message auth-message-error" role="alert">
                  {deleteError}
                </p>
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
                onClick={() => {
                  void handleConfirmDelete()
                }}
                disabled={isDeleting}
              >
                {isDeleting ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .admin-products-toolbar {
          flex-wrap: wrap;
          gap: 1rem;
        }

        .admin-products-actions {
          display: flex;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .admin-products-filters {
          display: flex;
          gap: var(--space-4);
          padding: var(--space-4) var(--space-6);
          border-bottom: 1px solid var(--gray-100);
          flex-wrap: wrap;
        }

        .admin-products-filters input,
        .admin-products-filters select {
          flex: 1 1 220px;
          padding: var(--space-3) var(--space-4);
          border: 1px solid var(--gray-200);
          border-radius: var(--radius-md);
          font-size: var(--font-size-sm);
          background: var(--white);
        }

        .admin-product-thumb {
          width: 48px;
          height: 48px;
          object-fit: cover;
          border-radius: var(--radius-md);
          background: var(--gray-100);
        }

        .admin-product-dialog {
          max-height: min(90vh, 760px);
        }

        .admin-product-form-shell {
          display: flex;
          flex-direction: column;
          min-height: 0;
          flex: 1;
          overflow: hidden;
        }

        .admin-product-layout {
          display: grid;
          grid-template-columns: 11rem minmax(0, 1fr);
          gap: var(--space-5);
          align-items: start;
        }

        .admin-product-nav {
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
        }

        .admin-product-nav button {
          text-align: left;
          border: none;
          background: transparent;
          color: var(--primary);
          border-radius: var(--radius-md);
          padding: 0.65rem 0.75rem;
          cursor: pointer;
          font-weight: var(--font-weight-semibold);
        }

        .admin-product-nav button.active {
          background: var(--primary);
          color: var(--white);
        }

        .form-group input.admin-product-file {
          display: block;
          width: 100%;
          height: auto;
          padding: 0.75rem;
          background: var(--white);
          border: 2px dashed var(--gray-200);
          cursor: pointer;
        }

        @media (max-width: 640px) {
          .admin-product-layout {
            grid-template-columns: 1fr;
          }

          .admin-product-nav {
            flex-direction: row;
            overflow-x: auto;
          }

          .admin-product-nav button {
            white-space: nowrap;
          }
        }

        .admin-image-preview {
          display: flex;
          align-items: center;
          gap: var(--space-4);
          margin-bottom: var(--space-4);
          padding: var(--space-3);
          background: var(--gray-50);
          border-radius: var(--radius-md);
        }

        .admin-image-preview img {
          width: 72px;
          height: 72px;
          object-fit: cover;
          border-radius: var(--radius-md);
        }

        .admin-product-actions {
          flex-wrap: wrap;
          align-items: center;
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

        .admin-categories-error {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: var(--space-3);
          padding: var(--space-4) var(--space-6);
          border-bottom: 1px solid var(--gray-100);
          background: var(--gray-50);
        }

        .admin-categories-error p {
          margin: 0;
        }

        .admin-table-error {
          color: var(--danger);
        }

        .admin-table-subtitle {
          margin: 0.2rem 0 0;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        @media (max-width: 640px) {
          .admin-products-actions {
            width: 100%;
          }

          .admin-products-actions .btn {
            flex: 1 1 auto;
          }

          .admin-products-filters {
            padding: var(--space-4);
          }

          .admin-product-form-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  )
}
