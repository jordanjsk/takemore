import { useState } from 'react'
import { AdminAnalyticsSection } from '../components/admin/AdminAnalyticsSection'
import { AdminCarouselSection } from '../components/admin/AdminCarouselSection'
import { AdminCategoriesSection } from '../components/admin/AdminCategoriesSection'
import { AdminCmsSection } from '../components/admin/AdminCmsSection'
import { AdminDashboardSection } from '../components/admin/AdminDashboardSection'
import { AdminNotifications } from '../components/admin/AdminNotifications'
import { AdminOrdersSection } from '../components/admin/AdminOrdersSection'
import { AdminProductsSection } from '../components/admin/AdminProductsSection'
import { AdminSettingsSection } from '../components/admin/AdminSettingsSection'
import { AdminUsersSection } from '../components/admin/AdminUsersSection'
import { logout, type AuthUser } from '../services/auth'
import type { AdminOrderFocus, AdminSection, AdminSectionMeta } from '../types/admin'

interface AdminPageProps {
  user: AuthUser
  onBackToCatalog: () => void
  onLoggedOut: () => void
  onOpenPublicPage: (slug: string) => void
}

const ADMIN_SECTIONS: readonly AdminSectionMeta[] = [
  {
    id: 'dashboard',
    label: 'Tableau de bord',
    title: 'Tableau de bord',
    description:
      'Chiffre d’affaires, commandes, produits, clients et accès aux visites.',
  },
  {
    id: 'analytics',
    label: 'Statistiques',
    title: 'Statistiques de visite',
    description:
      'Visites réelles du catalogue, des fiches produit et des pages.',
  },
  {
    id: 'products',
    label: 'Produits',
    title: 'Gestion des produits',
    description:
      'Emplacement réservé au catalogue administrateur (création, édition, suppression et upload image).',
  },
  {
    id: 'orders',
    label: 'Commandes',
    title: 'Gestion des commandes',
    description:
      'Emplacement réservé au suivi des commandes, statuts, export Excel et factures PDF.',
  },
  {
    id: 'users',
    label: 'Clients',
    title: 'Gestion des clients',
    description:
      'Emplacement réservé à la consultation et au filtrage des comptes clients (GET /api/users).',
  },
  {
    id: 'categories',
    label: 'Catégories',
    title: 'Gestion des catégories',
    description:
      'Emplacement réservé à l’ajout et la suppression des catégories de la boutique.',
  },
  {
    id: 'carousel',
    label: 'Carrousel',
    title: 'Gestion du carrousel',
    description:
      'Emplacement réservé aux bannières de la page d’accueil (/api/carousel).',
  },
  {
    id: 'pages',
    label: 'Pages CMS',
    title: 'Gestion des pages CMS',
    description:
      'Création, édition, aperçu et suppression des pages publiques.',
  },
  {
    id: 'settings',
    label: 'Paramètres',
    title: 'Paramètres administrateur',
    description:
      'Nom de la boutique, contact, devise et mot de passe administrateur.',
  },
]

export function AdminPage({
  user,
  onBackToCatalog,
  onLoggedOut,
  onOpenPublicPage,
}: AdminPageProps) {
  const [activeSection, setActiveSection] = useState<AdminSection>('dashboard')
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [cmsHasUnsavedChanges, setCmsHasUnsavedChanges] = useState(false)
  const [settingsHasUnsavedChanges, setSettingsHasUnsavedChanges] = useState(false)
  const [orderFocus, setOrderFocus] = useState<AdminOrderFocus | null>(null)

  if (user.role !== 'admin') {
    return (
      <main className="auth-container">
        <section className="auth-box" style={{ textAlign: 'center' }}>
          <header className="auth-logo">
            <h1>
              Take<span>more</span>
            </h1>
            <p>Accès refusé</p>
          </header>
          <p className="auth-message auth-message-error" role="alert">
            Cette interface est réservée aux comptes administrateur.
          </p>
          <button type="button" className="btn btn-primary" onClick={onBackToCatalog}>
            ← Retour au catalogue
          </button>
        </section>
      </main>
    )
  }

  const currentMeta =
    ADMIN_SECTIONS.find((section) => section.id === activeSection) ?? ADMIN_SECTIONS[0]

  function confirmLeaveAdmin(): boolean {
    if (!cmsHasUnsavedChanges && !settingsHasUnsavedChanges) return true
    const subject = settingsHasUnsavedChanges ? 'des paramètres' : 'des pages CMS'
    return window.confirm(
      `Des modifications non enregistrées ${subject} seront perdues. Voulez-vous quitter ?`,
    )
  }

  async function handleLogout() {
    if (!confirmLeaveAdmin()) return
    setIsLoggingOut(true)
    setLogoutError(null)
    try {
      await logout()
      onLoggedOut()
    } catch (reason: unknown) {
      setLogoutError(
        reason instanceof Error ? reason.message : 'La déconnexion a échoué.',
      )
    } finally {
      setIsLoggingOut(false)
    }
  }

  function selectSection(sectionId: AdminSection) {
    if (sectionId !== activeSection && !confirmLeaveAdmin()) return
    setActiveSection(sectionId)
    setIsSidebarOpen(false)
  }

  function leaveToCatalog() {
    if (!confirmLeaveAdmin()) return
    onBackToCatalog()
  }

  function openOrders() {
    if (!confirmLeaveAdmin()) return
    setActiveSection('orders')
    setIsSidebarOpen(false)
  }

  function openOrder(orderId: number) {
    if (!confirmLeaveAdmin()) return
    setOrderFocus({ id: orderId, token: Date.now() })
    setActiveSection('orders')
    setIsSidebarOpen(false)
  }

  return (
    <div className="admin-layout active" id="adminLayout">
      {isSidebarOpen && (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar ${isSidebarOpen ? 'active' : ''}`}
        aria-label="Navigation administration"
      >
        <div className="sidebar-header">
          <h2>
            Take<span style={{ color: 'var(--accent)' }}>more</span>
          </h2>
          <p>Administration</p>
        </div>

        <nav className="sidebar-nav">
          {ADMIN_SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#admin-${section.id}`}
              className={activeSection === section.id ? 'active' : ''}
              aria-current={activeSection === section.id ? 'page' : undefined}
              onClick={(event) => {
                event.preventDefault()
                selectSection(section.id)
              }}
            >
              <span>{section.label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-footer">
          <a
            href="#catalogue"
            onClick={(event) => {
              event.preventDefault()
              leaveToCatalog()
            }}
          >
            <span>← Retour au catalogue</span>
          </a>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-header">
          <div className="admin-header-left">
            <button
              type="button"
              className="btn btn-secondary admin-menu-toggle"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              aria-label="Ouvrir le menu d’administration"
              aria-expanded={isSidebarOpen}
            >
              ☰
            </button>
            <div>
              <h1>{currentMeta.title}</h1>
              <p className="admin-user-subtitle">
                Connecté en tant que <strong>{user.name || user.email}</strong> (Administrateur)
              </p>
            </div>
          </div>

          <div className="header-actions">
            <AdminNotifications onOpenOrder={openOrder} onOpenOrders={openOrders} />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={leaveToCatalog}
            >
              ← Retour au catalogue
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? 'Déconnexion…' : 'Se déconnecter'}
            </button>
          </div>
        </header>

        <main className="admin-content">
          {logoutError && (
            <p className="auth-message auth-message-error" role="alert" style={{ marginBottom: 16 }}>
              {logoutError}
            </p>
          )}

          {activeSection === 'dashboard' ? (
            <AdminDashboardSection
              onViewOrder={openOrder}
              onViewAllOrders={openOrders}
              onOpenAnalytics={() => selectSection('analytics')}
            />
          ) : activeSection === 'analytics' ? (
            <AdminAnalyticsSection />
          ) : activeSection === 'products' ? (
            <AdminProductsSection />
          ) : activeSection === 'orders' ? (
            <AdminOrdersSection focusOrder={orderFocus} />
          ) : activeSection === 'users' ? (
            <AdminUsersSection />
          ) : activeSection === 'categories' ? (
            <AdminCategoriesSection />
          ) : activeSection === 'carousel' ? (
            <AdminCarouselSection />
          ) : activeSection === 'pages' ? (
            <AdminCmsSection
              onUnsavedChangesChange={setCmsHasUnsavedChanges}
              onOpenPublicPage={(slug) => {
                if (!confirmLeaveAdmin()) return
                onOpenPublicPage(slug)
              }}
            />
          ) : activeSection === 'settings' ? (
            <AdminSettingsSection onUnsavedChangesChange={setSettingsHasUnsavedChanges} />
          ) : (
            <section className="admin-section-placeholder" aria-label={currentMeta.title}>
              <h2>{currentMeta.title}</h2>
              <p>{currentMeta.description}</p>
              <p className="admin-section-note">
                Structure prête — le module métier sera branché à l’étape suivante.
              </p>
            </section>
          )}
        </main>
      </div>

      <style>{`
        .admin-header-left {
          display: flex;
          align-items: center;
          gap: var(--space-4);
        }

        .admin-user-subtitle {
          margin: 0.2rem 0 0;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-menu-toggle {
          display: none;
        }

        .admin-content {
          padding: var(--space-8) var(--space-10);
        }

        .admin-section-placeholder {
          background: var(--white);
          border: 1px solid var(--gray-100);
          border-radius: var(--radius-lg);
          padding: var(--space-8);
          box-shadow: var(--shadow-sm);
        }

        .admin-section-placeholder h2 {
          margin: 0 0 var(--space-3);
          color: var(--primary);
        }

        .admin-section-placeholder p {
          margin: 0 0 var(--space-3);
          color: var(--text);
        }

        .admin-section-note {
          color: var(--text-muted) !important;
          font-size: var(--font-size-sm);
          margin-bottom: 0 !important;
        }

        .admin-sidebar-backdrop {
          display: none;
        }

        @media (max-width: 1024px) {
          .sidebar {
            transform: translateX(-100%);
          }

          .sidebar.active {
            transform: translateX(0);
          }

          .admin-main {
            margin-left: 0;
          }

          .admin-menu-toggle {
            display: inline-flex;
          }

          .admin-sidebar-backdrop {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.45);
            z-index: calc(var(--z-fixed) - 1);
          }

          .admin-header {
            padding: var(--space-4) var(--space-5);
          }

          .admin-content {
            padding: var(--space-5);
          }
        }

        @media (max-width: 640px) {
          .header-actions {
            width: 100%;
          }

          .header-actions .btn {
            flex: 1 1 auto;
          }
        }
      `}</style>
    </div>
  )
}
