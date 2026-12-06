import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FOOTER_PAGES, footerLabelForSlug } from '../../data/footerPages'
import { createPage, deletePage, fetchPages, updatePage } from '../../services/pages'
import type { CmsPageData } from '../../types/page'
import { isExternalUrl, sanitizeCmsHtml } from '../../utils/cmsHtml'

type SaveFeedback = {
  type: 'success' | 'error'
  message: string
}

function displayText(value: string): string {
  return value.trim() || '—'
}

function readError(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message.trim() ? reason.message : fallback
}

function toEditablePage(page: CmsPageData): CmsPageData {
  return {
    slug: page.slug,
    title: page.title,
    content: page.content,
  }
}

function findEditablePage(pages: CmsPageData[], slug: string): CmsPageData | null {
  const match = pages.find((page) => page.slug === slug)
  return match ? toEditablePage(match) : null
}

interface CreateDraft {
  slug: string
  title: string
  content: string
  slugLocked: boolean
}

const EMPTY_CREATE_DRAFT: CreateDraft = {
  slug: '',
  title: '',
  content: '',
  slugLocked: false,
}

interface AdminCmsSectionProps {
  onUnsavedChangesChange: (hasUnsavedChanges: boolean) => void
  onOpenPublicPage: (slug: string) => void
}

export function AdminCmsSection({
  onUnsavedChangesChange,
  onOpenPublicPage,
}: AdminCmsSectionProps) {
  const [pages, setPages] = useState<CmsPageData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [hasLoadedPages, setHasLoadedPages] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadError, setReloadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedPage, setSelectedPage] = useState<CmsPageData | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveFeedback, setSaveFeedback] = useState<SaveFeedback | null>(null)
  const [showPreview, setShowPreview] = useState(true)
  const [createDraft, setCreateDraft] = useState<CreateDraft | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [deletingPage, setDeletingPage] = useState<CmsPageData | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const savingRef = useRef(false)
  const creatingRef = useRef(false)
  const deletingRef = useRef(false)
  const hasChangesRef = useRef(false)
  const hasLoadedPagesRef = useRef(false)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)
    setReloadError(null)

    fetchPages()
      .then((data) => {
        if (!active) return
        hasLoadedPagesRef.current = true
        setHasLoadedPages(true)
        setPages(data)
        if (hasChangesRef.current) return
        setSelectedPage((current) => {
          if (!current) return null
          return findEditablePage(data, current.slug)
        })
      })
      .catch((reason: unknown) => {
        if (!active) return
        const message = readError(reason, 'Impossible de charger les pages.')
        if (hasLoadedPagesRef.current) {
          setReloadError(
            'Impossible d’actualiser les pages. Les données affichées sont conservées.',
          )
          return
        }
        setError(message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  useEffect(() => {
    setDraftTitle(selectedPage?.title ?? '')
    setDraftContent(selectedPage?.content ?? '')
  }, [selectedPage])

  const hasChanges = selectedPage
    ? draftTitle !== selectedPage.title || draftContent !== selectedPage.content
    : false
  hasChangesRef.current = hasChanges

  useEffect(() => {
    onUnsavedChangesChange(hasChanges)
  }, [hasChanges, onUnsavedChangesChange])

  useEffect(() => {
    return () => onUnsavedChangesChange(false)
  }, [onUnsavedChangesChange])

  function changeTitle(value: string) {
    setDraftTitle(value)
    setSaveFeedback(null)
  }

  function changeContent(value: string) {
    setDraftContent(value)
    setSaveFeedback(null)
  }

  function cancelEdits() {
    if (!selectedPage || savingRef.current) return
    setDraftTitle(selectedPage.title)
    setDraftContent(selectedPage.content)
    setSaveFeedback(null)
  }

  function selectPage(page: CmsPageData) {
    if (savingRef.current) return
    if (selectedPage?.slug === page.slug) return
    if (
      hasChanges &&
      !window.confirm(
        'Des modifications non enregistrées seront perdues. Voulez-vous changer de page ?',
      )
    ) {
      return
    }
    setSaveFeedback(null)
    setSelectedPage(toEditablePage(page))
  }

  function openCreate(prefill?: { slug: string; title: string }) {
    if (savingRef.current || creatingRef.current) return
    if (
      hasChanges &&
      !window.confirm(
        'Des modifications non enregistrées seront perdues. Voulez-vous créer une page ?',
      )
    ) {
      return
    }
    setCreateError(null)
    setCreateDraft(
      prefill
        ? { slug: prefill.slug, title: prefill.title, content: '', slugLocked: true }
        : EMPTY_CREATE_DRAFT,
    )
  }

  function closeCreate() {
    if (creatingRef.current) return
    setCreateDraft(null)
    setCreateError(null)
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!createDraft || creatingRef.current) return
    const slug = createDraft.slug.trim().toLowerCase()
    const title = createDraft.title.trim()
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setCreateError('Le slug doit contenir des lettres, des chiffres et des tirets.')
      return
    }
    if (!title) {
      setCreateError('Le titre est requis.')
      return
    }

    creatingRef.current = true
    setIsCreating(true)
    setCreateError(null)
    try {
      const created = await createPage({
        slug,
        title,
        content: createDraft.content,
      })
      setPages((current) =>
        [...current, created].sort((left, right) => left.slug.localeCompare(right.slug)),
      )
      setSelectedPage(created)
      setSaveFeedback({ type: 'success', message: 'Page créée.' })
      setCreateDraft(null)
    } catch (reason: unknown) {
      setCreateError(readError(reason, 'Impossible de créer la page.'))
    } finally {
      creatingRef.current = false
      setIsCreating(false)
    }
  }

  function askDelete(page: CmsPageData) {
    if (savingRef.current || deletingRef.current) return
    setDeleteError(null)
    setDeletingPage(page)
  }

  async function confirmDelete() {
    if (!deletingPage || deletingRef.current) return
    const slug = deletingPage.slug
    deletingRef.current = true
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deletePage(slug)
      setPages((current) => current.filter((page) => page.slug !== slug))
      setSelectedPage((current) => (current?.slug === slug ? null : current))
      setSaveFeedback(null)
      setDeletingPage(null)
    } catch (reason: unknown) {
      setDeleteError(readError(reason, 'Impossible de supprimer la page.'))
    } finally {
      deletingRef.current = false
      setIsDeleting(false)
    }
  }

  async function savePage() {
    if (!selectedPage || savingRef.current) return
    if (draftTitle === selectedPage.title && draftContent === selectedPage.content) return
    if (!draftTitle.trim()) {
      setSaveFeedback({ type: 'error', message: 'Le titre est requis.' })
      return
    }

    const slug = selectedPage.slug
    const title = draftTitle.trim()
    const content = draftContent
    savingRef.current = true
    setIsSaving(true)
    setSaveFeedback(null)

    try {
      const result = await updatePage(slug, { title, content })
      if (result.success !== true) {
        throw new Error('Réponse inattendue lors de la mise à jour de la page.')
      }

      const saved = toEditablePage({ slug, title, content })
      setPages((current) => current.map((page) => (page.slug === slug ? saved : page)))
      setSelectedPage(saved)
      setSaveFeedback({ type: 'success', message: 'Page enregistrée.' })
    } catch (reason: unknown) {
      setSaveFeedback({
        type: 'error',
        message: readError(reason, 'Impossible d’enregistrer la page.'),
      })
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  function handleEditorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void savePage()
  }

  const knownSlugs = new Set(pages.map((page) => page.slug))
  const missingFooterPages = FOOTER_PAGES.filter((page) => !knownSlugs.has(page.slug))
  const previewContent = draftContent.trim()
  const previewIsLink = isExternalUrl(previewContent)

  return (
    <div className="admin-cms">
      <div className="data-table-container">
        <div className="table-header admin-cms-toolbar">
          <div>
            <h3>Pages CMS</h3>
            <p className="admin-table-subtitle">
              {isLoading
                ? 'Chargement…'
                : `${pages.length} page${pages.length !== 1 ? 's' : ''}`}
            </p>
            {selectedPage && (
              <p className="admin-cms-selection" role="status">
                Page sélectionnée : {selectedPage.slug}
              </p>
            )}
          </div>
          <div className="admin-cms-toolbar-actions">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => openCreate()}
            disabled={isLoading || isSaving || isCreating}
          >
            Nouvelle page
          </button>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={isLoading || isSaving || hasChanges}
            title={
              hasChanges
                ? 'Enregistrez ou annulez les modifications avant d’actualiser.'
                : undefined
            }
          >
            Actualiser
          </button>
          </div>
        </div>

        {hasLoadedPages && missingFooterPages.length > 0 && (
          <div className="admin-cms-missing">
            <p>
              {missingFooterPages.length === 1
                ? '1 lien du pied de page n’a pas encore de contenu.'
                : `${missingFooterPages.length} liens du pied de page n’ont pas encore de contenu.`}
            </p>
            <div className="admin-cms-missing-list">
              {missingFooterPages.map((page) => (
                <button
                  key={page.slug}
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => openCreate({ slug: page.slug, title: page.label })}
                  disabled={isSaving || isCreating}
                >
                  Créer {page.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {reloadError && (
          <div className="admin-table-state" role="alert">
            <p className="admin-table-error">{reloadError}</p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setReloadKey((key) => key + 1)}
              disabled={isLoading || isSaving}
            >
              Réessayer
            </button>
          </div>
        )}

        {!hasLoadedPages && isLoading ? (
          <div className="admin-table-state">
            <p>Chargement des pages…</p>
          </div>
        ) : !hasLoadedPages && error ? (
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
        ) : pages.length === 0 ? (
          <div className="admin-table-state">
            <p>Aucune page enregistrée pour le moment.</p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Titre</th>
                  <th>Slug</th>
                  <th>Emplacement</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page, index) => {
                  const isSelected = selectedPage?.slug === page.slug
                  return (
                    <tr
                      key={`${page.slug}-${index}`}
                      className={isSelected ? 'admin-cms-selected' : undefined}
                    >
                      <td>
                        <strong>{displayText(page.title)}</strong>
                      </td>
                      <td className="admin-cms-slug">{page.slug}</td>
                      <td>{footerLabelForSlug(page.slug) ? 'Pied de page' : 'Page libre'}</td>
                      <td>
                        <div className="admin-cms-row-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            aria-pressed={isSelected}
                            disabled={isSaving || isDeleting}
                            onClick={() => selectPage(page)}
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            disabled={isSaving || isDeleting}
                            onClick={() => askDelete(page)}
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
      </div>

      {selectedPage && (
        <form className="admin-cms-editor" onSubmit={handleEditorSubmit}>
          <div className="table-header">
            <div>
              <h3>Édition de la page</h3>
              <p className="admin-cms-editor-slug">
                Slug : <code>{selectedPage.slug}</code>
              </p>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="adminCmsTitle">Titre</label>
            <input
              id="adminCmsTitle"
              type="text"
              value={draftTitle}
              disabled={isSaving}
              onChange={(event) => changeTitle(event.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="adminCmsContent">
              Contenu HTML, ou une URL https pour un réseau social
            </label>
            <textarea
              id="adminCmsContent"
              rows={12}
              value={draftContent}
              spellCheck={false}
              disabled={isSaving}
              onChange={(event) => changeContent(event.target.value)}
            />
          </div>

          <div className="admin-cms-preview-bar">
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setShowPreview((current) => !current)}
            >
              {showPreview ? 'Masquer l’aperçu' : 'Afficher l’aperçu'}
            </button>
          </div>
          {showPreview && (
            <div className="admin-cms-preview" aria-label="Aperçu de la page">
              <h4>{draftTitle.trim() || selectedPage.slug}</h4>
              {previewIsLink ? (
                <p>
                  Lien externe :{' '}
                  <a href={previewContent} target="_blank" rel="noopener noreferrer">
                    {previewContent}
                  </a>
                </p>
              ) : previewContent ? (
                <div
                  className="cms-content"
                  dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(draftContent) }}
                />
              ) : (
                <p>Cette page ne contient pas encore de texte.</p>
              )}
            </div>
          )}

          {saveFeedback && (
            <p
              className={
                saveFeedback.type === 'error'
                  ? 'admin-cms-feedback admin-table-error'
                  : 'admin-cms-feedback admin-cms-feedback-success'
              }
              role={saveFeedback.type === 'error' ? 'alert' : 'status'}
            >
              {saveFeedback.message}
            </p>
          )}

          <div className="admin-cms-editor-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={cancelEdits}
              disabled={isSaving || !hasChanges}
            >
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onOpenPublicPage(selectedPage.slug)}
              disabled={isSaving}
            >
              Voir sur le site
            </button>
            <button
              type="submit"
              className={isSaving ? 'btn btn-primary loading' : 'btn btn-primary'}
              disabled={isSaving || !hasChanges}
            >
              {isSaving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      {createDraft && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (!isCreating && event.target === event.currentTarget) closeCreate()
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="createPageTitle">
            <div className="modal-header">
              <h3 id="createPageTitle">Nouvelle page</h3>
              <button
                type="button"
                className="modal-close"
                onClick={closeCreate}
                disabled={isCreating}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={(event) => { void submitCreate(event) }}>
              <div className="modal-body">
                <div className="form-group">
                  <label htmlFor="adminCmsNewSlug">Slug</label>
                  <input
                    id="adminCmsNewSlug"
                    value={createDraft.slug}
                    disabled={isCreating || createDraft.slugLocked}
                    onChange={(event) =>
                      setCreateDraft({ ...createDraft, slug: event.target.value })
                    }
                    placeholder="ex. mentions-legales"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="adminCmsNewTitle">Titre</label>
                  <input
                    id="adminCmsNewTitle"
                    value={createDraft.title}
                    disabled={isCreating}
                    onChange={(event) =>
                      setCreateDraft({ ...createDraft, title: event.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="adminCmsNewContent">Contenu</label>
                  <textarea
                    id="adminCmsNewContent"
                    rows={6}
                    value={createDraft.content}
                    disabled={isCreating}
                    onChange={(event) =>
                      setCreateDraft({ ...createDraft, content: event.target.value })
                    }
                  />
                </div>
                {createError && (
                  <p className="auth-message auth-message-error" role="alert">
                    {createError}
                  </p>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeCreate}
                  disabled={isCreating}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={isCreating}>
                  {isCreating ? 'Création…' : 'Créer la page'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingPage && (
        <div
          className="modal-overlay active"
          role="presentation"
          onClick={(event) => {
            if (!isDeleting && event.target === event.currentTarget) setDeletingPage(null)
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="deletePageTitle">
            <div className="modal-header">
              <h3 id="deletePageTitle">Confirmer la suppression</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDeletingPage(null)}
                disabled={isDeleting}
                aria-label="Fermer"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p>
                Voulez-vous vraiment supprimer la page{' '}
                <strong>{deletingPage.title || deletingPage.slug}</strong> ?
              </p>
              <p>Le lien public {deletingPage.slug} affichera ensuite une page introuvable.</p>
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
                onClick={() => setDeletingPage(null)}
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
        .admin-cms-toolbar,
        .admin-cms-toolbar-actions,
        .admin-cms-row-actions,
        .admin-cms-editor-actions,
        .admin-cms-missing-list {
          display: flex;
          flex-wrap: wrap;
          gap: 0.75rem;
        }

        .admin-cms-toolbar {
          justify-content: space-between;
          align-items: flex-start;
        }

        .admin-cms-missing {
          margin: 0 var(--space-6) var(--space-4);
          padding: var(--space-4);
          border: 1px solid var(--gray-200);
          border-radius: var(--radius-md);
          background: var(--gray-50, #f8fafc);
        }

        .admin-cms-missing p {
          margin: 0 0 0.75rem;
        }

        .admin-cms-preview {
          margin-top: var(--space-4);
          padding: var(--space-4);
          border: 1px dashed var(--gray-200);
          border-radius: var(--radius-md);
          background: var(--white);
          overflow-wrap: anywhere;
        }

        .admin-cms-preview h4 {
          margin: 0 0 var(--space-3);
        }

        .admin-cms-preview-bar {
          margin-top: var(--space-3);
        }

        .admin-cms-selection {
          margin: 0.45rem 0 0;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-cms-slug {
          overflow-wrap: anywhere;
          color: var(--text-muted);
        }

        .data-table tbody tr.admin-cms-selected {
          background-color: var(--gray-100);
          box-shadow: inset 3px 0 0 var(--accent);
        }

        .data-table tbody tr.admin-cms-selected:hover {
          background-color: var(--gray-100);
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

        .admin-cms-editor {
          margin-top: var(--space-6);
          padding: var(--space-6);
          background: var(--white);
          border: 1px solid var(--gray-200);
          border-radius: var(--radius-lg);
        }

        .admin-cms-editor-slug {
          margin: 0.35rem 0 0;
          font-size: var(--font-size-sm);
          color: var(--text-muted);
          overflow-wrap: anywhere;
        }

        .admin-cms-editor-slug code {
          color: var(--text-main);
        }

        .admin-cms-editor textarea {
          min-height: 220px;
          font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
          white-space: pre-wrap;
        }

        .admin-cms-editor-actions {
          display: flex;
          justify-content: flex-end;
          gap: var(--space-3);
          margin-top: var(--space-4);
        }

        .admin-cms-feedback {
          margin: var(--space-4) 0 0;
          font-size: var(--font-size-sm);
        }

        .admin-cms-feedback-success {
          color: var(--success-dark);
        }
      `}</style>
    </div>
  )
}
