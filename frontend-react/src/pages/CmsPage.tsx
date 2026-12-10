import { useEffect, useState } from 'react'
import { Footer } from '../components/Footer'
import { fetchPageBySlug } from '../services/pages'
import { recordVisit } from '../services/visits'
import type { CmsPageData } from '../types/page'
import { isExternalUrl, sanitizeCmsHtml } from '../utils/cmsHtml'

interface CmsPageProps {
  slug: string
  onBack: () => void
  onOpenPage: (slug: string) => void
}

export function CmsPage({ slug, onBack, onOpenPage }: CmsPageProps) {
  const [page, setPage] = useState<CmsPageData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isNotFound, setIsNotFound] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    recordVisit('page', slug)
  }, [slug])

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)
    setIsNotFound(false)

    fetchPageBySlug(slug)
      .then((data) => {
        if (!active) return
        setPage(data)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setPage(null)
        const message =
          reason instanceof Error
            ? reason.message
            : 'Erreur lors du chargement de la page.'
        if (message === 'Page not found' || message.includes('404')) {
          setIsNotFound(true)
        } else {
          setError(message)
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [slug, reloadKey])

  const trimmedContent = page?.content.trim() ?? ''
  const externalLink = page && isExternalUrl(trimmedContent) ? trimmedContent : null

  return (
    <div className="public-site cms-page-shell">
      <header className="pub-header">
        <div className="pub-main-header">
          <div className="container cms-topbar">
            <button type="button" className="btn btn-secondary" onClick={onBack}>
              ← Retour au catalogue
            </button>
            <strong className="cms-brand">
              Take<span>more</span>
            </strong>
          </div>
        </div>
      </header>

      <main className="pub-section cms-main">
        <div className="container">
          <article className="cms-card">
            {isLoading ? (
              <p className="cms-status" role="status">
                Chargement de la page…
              </p>
            ) : isNotFound ? (
              <div className="cms-empty">
                <h1>Page introuvable</h1>
                <p>
                  Le contenu demandé (<code>{slug}</code>) n’est pas disponible pour le
                  moment.
                </p>
                <button type="button" className="btn btn-primary" onClick={onBack}>
                  Retour au catalogue
                </button>
              </div>
            ) : error ? (
              <div className="cms-empty" role="alert">
                <h1>Erreur de chargement</h1>
                <p className="cms-error-text">{error}</p>
                <div className="cms-empty-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setReloadKey((k) => k + 1)}
                  >
                    Réessayer
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onBack}>
                    Retour au catalogue
                  </button>
                </div>
              </div>
            ) : page ? (
              <>
                <h1 className="cms-title">{page.title || page.slug}</h1>

                {externalLink ? (
                  <div className="cms-external">
                    <p>Cette rubrique pointe vers un lien externe :</p>
                    <a
                      href={externalLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                    >
                      Ouvrir {page.title || 'le lien'}
                    </a>
                  </div>
                ) : trimmedContent ? (
                  <div
                    className="cms-content"
                    dangerouslySetInnerHTML={{
                      __html: sanitizeCmsHtml(page.content),
                    }}
                  />
                ) : (
                  <p className="cms-status">Cette page ne contient pas encore de texte.</p>
                )}
              </>
            ) : null}
          </article>
        </div>
      </main>

      <Footer onOpenPage={onOpenPage} />

      <style>{`
        .cms-page-shell {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
        }

        .cms-main {
          flex: 1;
          padding-top: var(--space-8);
          padding-bottom: var(--space-16);
        }

        .cms-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          min-height: 72px;
        }

        .cms-brand {
          color: var(--white);
          font-size: 1.4rem;
        }

        .cms-brand span {
          color: var(--accent);
        }

        .cms-card {
          max-width: 820px;
          margin: 0 auto;
          background: var(--white);
          border: 1px solid var(--gray-100);
          border-radius: var(--radius-xl);
          padding: var(--space-10);
          box-shadow: var(--shadow-md);
        }

        .cms-title {
          font-size: 2rem;
          color: var(--primary);
          margin: 0 0 var(--space-6);
          padding-bottom: var(--space-4);
          border-bottom: 1px solid var(--gray-100);
        }

        .cms-content {
          font-size: 1.05rem;
          line-height: 1.8;
          color: var(--text);
          word-break: break-word;
        }

        .cms-content h2,
        .cms-content h3 {
          color: var(--primary);
          margin-top: var(--space-6);
          margin-bottom: var(--space-3);
        }

        .cms-content p {
          margin-bottom: var(--space-4);
        }

        .cms-content ul,
        .cms-content ol {
          margin-left: var(--space-6);
          margin-bottom: var(--space-4);
        }

        .cms-content a {
          color: var(--primary);
          text-decoration: underline;
        }

        .cms-status {
          color: var(--text-muted);
          text-align: center;
          padding: var(--space-8) 0;
          margin: 0;
        }

        .cms-empty {
          text-align: center;
          padding: var(--space-6) 0;
        }

        .cms-empty h1 {
          margin: 0 0 var(--space-3);
          color: var(--primary);
        }

        .cms-empty p {
          margin: 0 0 var(--space-6);
          color: var(--text-muted);
        }

        .cms-error-text {
          color: var(--danger) !important;
        }

        .cms-empty-actions {
          display: flex;
          justify-content: center;
          flex-wrap: wrap;
          gap: 0.75rem;
        }

        .cms-external {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: var(--space-4);
        }

        @media (max-width: 640px) {
          .cms-topbar {
            flex-direction: column;
            align-items: flex-start;
            padding-top: 0.75rem;
            padding-bottom: 0.75rem;
          }

          .cms-main {
            padding-top: var(--space-6);
            padding-bottom: var(--space-10);
          }

          .cms-card {
            padding: var(--space-5);
          }

          .cms-title {
            font-size: 1.5rem;
          }
        }
      `}</style>
    </div>
  )
}
