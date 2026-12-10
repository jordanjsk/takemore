import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  createCarouselSlide,
  deleteCarouselSlide,
  fetchAdminCarouselSlides,
} from '../../services/carousel'
import { uploadProductImage, validateProductImageFile } from '../../services/products'
import type { AdminCarouselSlide } from '../../types/carousel'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../../utils/image'

function displayText(value: string): string {
  return value.trim() || '—'
}

function readError(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message.trim() ? reason.message : fallback
}

function SlideThumb({ image, title }: { image: string; title: string }) {
  const [src, setSrc] = useState(() => getProductImageUrl(image))

  useEffect(() => {
    setSrc(getProductImageUrl(image))
  }, [image])

  return (
    <img
      src={src}
      alt={title.trim() || 'Diapositive'}
      className="admin-carousel-thumb"
      onError={() => {
        setSrc((current) => (current === PLACEHOLDER_IMAGE ? current : PLACEHOLDER_IMAGE))
      }}
    />
  )
}

export function AdminCarouselSection() {
  const [slides, setSlides] = useState<AdminCarouselSlide[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [position, setPosition] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const [pendingDelete, setPendingDelete] = useState<AdminCarouselSlide | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const savingRef = useRef(false)
  const deletingRef = useRef(false)
  const uploadedImageRef = useRef<{ file: File; filename: string } | null>(null)
  const previewUrlRef = useRef<string | null>(null)
  previewUrlRef.current = previewUrl

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [])

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)

    fetchAdminCarouselSlides()
      .then((data) => {
        if (active) setSlides(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setSlides([])
        setError(readError(reason, 'Impossible de charger les diapositives.'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  function replacePreview(next: string | null) {
    setPreviewUrl((current) => {
      if (current && current !== next) URL.revokeObjectURL(current)
      return next
    })
  }

  function resetForm() {
    setTitle('')
    setText('')
    setPosition('')
    setSelectedFile(null)
    replacePreview(null)
    setFormError(null)
    uploadedImageRef.current = null
  }

  function openForm() {
    resetForm()
    setIsFormOpen(true)
  }

  function closeForm() {
    if (savingRef.current) return
    resetForm()
    setIsFormOpen(false)
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    setSelectedFile(null)
    replacePreview(null)
    setFormError(null)
    if (uploadedImageRef.current?.file !== file) {
      uploadedImageRef.current = null
    }
    if (!file) return

    const validationError = validateProductImageFile(file)
    if (validationError) {
      setFormError(validationError)
      event.target.value = ''
      uploadedImageRef.current = null
      return
    }

    setSelectedFile(file)
    replacePreview(URL.createObjectURL(file))
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current) return
    setFormError(null)

    const parsedPosition = Number(position)
    if (position.trim() === '' || !Number.isSafeInteger(parsedPosition)) {
      setFormError('La position doit être un entier.')
      return
    }
    if (!selectedFile) {
      setFormError('L’image est requise.')
      return
    }

    const validationError = validateProductImageFile(selectedFile)
    if (validationError) {
      setFormError(validationError)
      return
    }

    savingRef.current = true
    setIsSaving(true)
    try {
      let filename = ''
      const remembered = uploadedImageRef.current
      if (remembered?.file === selectedFile) {
        filename = remembered.filename
      } else {
        filename = await uploadProductImage(selectedFile)
        uploadedImageRef.current = { file: selectedFile, filename }
      }

      await createCarouselSlide({
        title: title.trim(),
        text: text.trim(),
        image: filename,
        position: parsedPosition,
      })

      resetForm()
      setIsFormOpen(false)
      setReloadKey((key) => key + 1)
    } catch (reason: unknown) {
      setFormError(readError(reason, 'Impossible d’ajouter la diapositive.'))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  function askDelete(slide: AdminCarouselSlide) {
    if (slide.id === null || deletingRef.current) return
    setDeleteError(null)
    setPendingDelete(slide)
  }

  function cancelDelete() {
    if (deletingRef.current) return
    setPendingDelete(null)
    setDeleteError(null)
  }

  async function confirmDelete() {
    if (deletingRef.current || !pendingDelete || pendingDelete.id === null) return
    const id = pendingDelete.id
    deletingRef.current = true
    setIsDeleting(true)
    setDeleteError(null)

    try {
      await deleteCarouselSlide(id)
      setPendingDelete(null)
      setReloadKey((key) => key + 1)
    } catch (reason: unknown) {
      setDeleteError(readError(reason, 'Impossible de supprimer la diapositive.'))
    } finally {
      deletingRef.current = false
      setIsDeleting(false)
    }
  }

  return (
    <div className="admin-carousel">
      <div className="data-table-container">
        <div className="table-header admin-carousel-toolbar">
          <div>
            <h3>Carrousel</h3>
            <p className="admin-table-subtitle">
              {isLoading
                ? 'Chargement…'
                : `${slides.length} diapositive${slides.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <div className="admin-carousel-actions">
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
              + Ajouter une diapositive
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="admin-table-state">
            <p>Chargement des diapositives…</p>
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
        ) : slides.length === 0 ? (
          <div className="admin-table-state">
            <p>Aucune diapositive enregistrée pour le moment.</p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Identifiant</th>
                  <th>Titre</th>
                  <th>Texte</th>
                  <th>Position</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {slides.map((slide, index) => (
                  <tr key={`${slide.id ?? 'invalide'}-${index}`}>
                    <td>
                      <SlideThumb image={slide.image} title={slide.title} />
                    </td>
                    <td>{slide.id === null ? '—' : `#${slide.id}`}</td>
                    <td>{displayText(slide.title)}</td>
                    <td className="admin-carousel-text">{displayText(slide.text)}</td>
                    <td>{slide.position}</td>
                    <td>
                      {slide.id === null ? (
                        <div className="admin-carousel-blocked">
                          <button type="button" className="btn btn-sm btn-secondary" disabled>
                            Supprimer
                          </button>
                          <p className="admin-carousel-note">
                            Identifiant invalide : suppression impossible.
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => askDelete(slide)}
                          disabled={isDeleting}
                        >
                          Supprimer
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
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
            if (event.target === event.currentTarget) closeForm()
          }}
        >
          <div
            className="modal modal-large admin-carousel-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="carouselFormTitle"
          >
            <div className="modal-header">
              <h3 id="carouselFormTitle">Ajouter une diapositive</h3>
              <button
                type="button"
                className="modal-close"
                onClick={closeForm}
                aria-label="Fermer"
                disabled={isSaving}
              >
                ✕
              </button>
            </div>
            <form
              className="admin-carousel-form-shell"
              onSubmit={(event) => { void handleCreate(event) }}
            >
              <div className="modal-body">
                <div className="admin-carousel-form">
                  <div className="form-group">
                    <label htmlFor="carouselImage">Image de la diapositive</label>
                    <input
                      id="carouselImage"
                      className="admin-carousel-file"
                      type="file"
                      accept=".png,.jpg,.jpeg,.gif,.webp,image/png,image/jpeg,image/gif,image/webp"
                      onChange={handleFileChange}
                      disabled={isSaving}
                    />
                    <p className="admin-carousel-file-hint">
                      {selectedFile
                        ? selectedFile.name
                        : 'PNG, JPG, JPEG, GIF ou WEBP, 16 Mo maximum.'}
                    </p>
                    {previewUrl && (
                      <img
                        src={previewUrl}
                        alt="Aperçu de la nouvelle diapositive"
                        className="admin-carousel-preview"
                      />
                    )}
                  </div>
                  <div className="form-group">
                    <label htmlFor="carouselTitle">Titre</label>
                    <input
                      id="carouselTitle"
                      type="text"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="carouselText">Texte</label>
                    <textarea
                      id="carouselText"
                      rows={2}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="carouselPosition">Position</label>
                    <input
                      id="carouselPosition"
                      type="number"
                      step={1}
                      value={position}
                      onChange={(event) => setPosition(event.target.value)}
                      disabled={isSaving}
                    />
                  </div>
                </div>
                {formError && (
                  <p className="auth-message auth-message-error" role="alert">
                    {formError}
                  </p>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeForm}
                  disabled={isSaving}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  {isSaving ? 'Enregistrement…' : 'Ajouter la diapositive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingDelete && pendingDelete.id !== null && (
        <div className="modal-overlay active" role="presentation">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="carouselDeleteTitle"
          >
            <div className="modal-header">
              <h3 id="carouselDeleteTitle">Confirmer la suppression</h3>
            </div>
            <div className="modal-body">
              <p>
                Supprimer la diapositive #{pendingDelete.id} ? Seule la ligne du carrousel
                est retirée. Le fichier image n’est pas effacé.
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
                onClick={cancelDelete}
                disabled={isDeleting}
              >
                Annuler
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => { void confirmDelete() }}
                disabled={isDeleting}
              >
                {isDeleting ? 'Suppression…' : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .admin-carousel-toolbar {
          flex-wrap: wrap;
          gap: 1rem;
        }

        .admin-carousel-actions {
          display: flex;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .admin-carousel-thumb {
          width: 96px;
          height: 56px;
          object-fit: cover;
          border-radius: var(--radius-md);
          background: var(--gray-100);
        }

        .admin-carousel-text {
          max-width: 280px;
          overflow-wrap: anywhere;
        }

        .admin-carousel-blocked {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 0.35rem;
        }

        .admin-carousel-note {
          margin: 0;
          max-width: 220px;
          color: var(--text-muted);
          font-size: var(--font-size-xs);
        }

        .admin-carousel-dialog {
          max-height: min(90vh, 760px);
        }

        .admin-carousel-form-shell {
          display: flex;
          flex-direction: column;
          min-height: 0;
          flex: 1;
          overflow: hidden;
        }

        .admin-carousel-form {
          display: flex;
          flex-direction: column;
          gap: var(--space-4);
        }

        .form-group input.admin-carousel-file {
          display: block;
          width: 100%;
          height: auto;
          padding: 0.75rem;
          background: var(--white);
          border: 2px dashed var(--gray-200);
          border-radius: var(--radius-md);
          color: var(--text);
          cursor: pointer;
        }

        .admin-carousel-file-hint {
          margin: 0.4rem 0 0;
          color: var(--text-muted);
          font-size: var(--font-size-xs);
        }

        .admin-carousel-preview {
          display: block;
          width: min(100%, 320px);
          height: 140px;
          margin-top: var(--space-3);
          object-fit: cover;
          border-radius: var(--radius-md);
          background: var(--gray-100);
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

        @media (max-width: 640px) {
          .admin-carousel-actions {
            width: 100%;
          }

          .admin-carousel-actions .btn {
            flex: 1 1 auto;
          }
        }
      `}</style>
    </div>
  )
}
