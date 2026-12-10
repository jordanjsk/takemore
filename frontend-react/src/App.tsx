import { useEffect, useState, type FormEvent } from 'react'
import { fetchCurrentUser, login, logout, register, type AuthUser, type FetchUserResult } from './services/auth'
import { CatalogPage } from './pages/CatalogPage'
import { AccountPage } from './pages/AccountPage'
import { CmsPage } from './pages/CmsPage'
import { AdminPage } from './pages/AdminPage'

type UserType = 'client' | 'admin'
type CurrentView = 'catalog' | 'auth' | 'account' | 'page' | 'admin'

function App() {
  const [currentView, setCurrentView] = useState<CurrentView>('catalog')
  const [activePageSlug, setActivePageSlug] = useState<string | null>(null)
  const [userType, setUserType] = useState<UserType>('client')
  const [isRegister, setIsRegister] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    let active = true

    fetchCurrentUser()
      .then((result: FetchUserResult) => {
        if (!active) return

        switch (result.errorType) {
          case 'none':
            // Session valide, utilisateur connecté
            if (result.user) {
              setCurrentUser(result.user)
            }
            break
          case 'unauthenticated':
            // Pas de session ou session invalide - utilisateur déconnecté
            setCurrentUser(null)
            break
          case 'network':
            // Erreur réseau / CORS / timeout - NE PAS déconnecter l'utilisateur
            // On garde l'état actuel (currentUser reste tel quel si déjà défini)
            // Ou on pourrait déclencher une retry silencieuse
            console.warn('[Auth] Erreur réseau lors de la vérification de session')
            break
          case 'server':
            // Erreur serveur (5xx) - NE PAS déconnecter l'utilisateur
            console.warn('[Auth] Erreur serveur lors de la vérification de session')
            break
          case 'invalid_response':
            // Réponse invalide - traiter comme non authentifié
            setCurrentUser(null)
            break
        }
      })
      .finally(() => {
        if (active) {
          setIsCheckingSession(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  function changeUserType(type: UserType) {
    setUserType(type)
    setIsRegister(false)
    setMessage('')
    setIsError(false)
  }

  function toggleForm() {
    setIsRegister(!isRegister)
    setMessage('')
    setIsError(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    const name = String(formData.get('name') ?? '').trim()

    setIsLoading(true)
    setMessage('')
    setIsError(false)

    try {
      const user =
        isRegister && userType === 'client'
          ? await register(name, email, password)
          : await login(email, password)

      if (userType === 'admin' && user.role !== 'admin') {
        await logout()
        throw new Error(
          'Ce compte n’a pas les droits administrateur. Utilisez l’onglet Client.',
        )
      }

      setCurrentUser(user)
      form.reset()
      setMessage('')
      // Ouvrir la vue adaptée selon le rôle après connexion réussie
      if (user.role === 'admin') {
        setCurrentView('admin')
      } else {
        setCurrentView('catalog')
      }
    } catch (error) {
      setIsError(true)
      setMessage(
        error instanceof Error
          ? error.message
          : 'Une erreur est survenue.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleLogout() {
    setIsLoading(true)
    setMessage('')
    setIsError(false)

    try {
      await logout()
      setCurrentUser(null)
      setCurrentView('catalog')
    } catch (error) {
      setIsError(true)
      setMessage(
        error instanceof Error
          ? error.message
          : 'La déconnexion a échoué.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  function openCmsPage(slug: string) {
    setActivePageSlug(slug)
    setCurrentView('page')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (isCheckingSession) {
    return (
      <main className="auth-container" aria-busy="true">
        <section className="auth-box" style={{ textAlign: 'center' }}>
          <header className="auth-logo">
            <h1>
              Take<span>more</span>
            </h1>
            <p>Vérification de la session…</p>
          </header>
        </section>
      </main>
    )
  }

  // Vue principale : Catalogue Public
  if (currentView === 'catalog') {
    return (
      <CatalogPage
        onOpenAuth={() =>
          setCurrentView(currentUser?.role === 'admin' ? 'admin' : 'auth')
        }
        onOpenAccount={() => setCurrentView('account')}
        onOpenPage={openCmsPage}
        currentUser={currentUser}
      />
    )
  }

  if (currentView === 'admin' && currentUser && currentUser.role === 'admin') {
    return (
      <AdminPage
        user={currentUser}
        onBackToCatalog={() => setCurrentView('catalog')}
        onOpenPublicPage={openCmsPage}
        onLoggedOut={() => {
          setCurrentUser(null)
          setCurrentView('catalog')
        }}
      />
    )
  }

  if (currentView === 'page' && activePageSlug) {
    return (
      <CmsPage
        slug={activePageSlug}
        onBack={() => setCurrentView('catalog')}
        onOpenPage={openCmsPage}
      />
    )
  }

  if (currentView === 'account' && currentUser && currentUser.role !== 'admin') {
    return (
      <AccountPage
        user={currentUser}
        onBack={() => setCurrentView('catalog')}
        onLoggedOut={() => {
          setCurrentUser(null)
          setCurrentView('catalog')
        }}
      />
    )
  }

  // Vue Authentification (préservée à l'identique de l'étape précédente)
  if (currentUser) {
    const isAdmin = currentUser.role === 'admin'

    return (
      <main className="auth-container">
        <section className="auth-box">
          <header className="auth-logo">
            <h1>
              Take<span>more</span>
            </h1>
            <p>
              {isAdmin
                ? 'Espace administration'
                : 'Connexion client réussie'}
            </p>
          </header>

          <p className="auth-message" role="status">
            Bonjour {currentUser.name || currentUser.email}. Session Flask
            active.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCurrentView('catalog')}
            >
              ← Retour au catalogue
            </button>

            <button
              type="button"
              className={isLoading ? 'btn btn-primary loading' : 'btn btn-primary'}
              onClick={handleLogout}
              disabled={isLoading}
            >
              Se déconnecter
            </button>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="auth-container">
      <section className="auth-box">
        <header className="auth-logo">
          <h1>
            Take<span>more</span>
          </h1>
          <p>Gérez votre marketplace</p>
        </header>

        <div className="login-toggle">
          <button
            type="button"
            className={userType === 'client' ? 'active' : ''}
            onClick={() => changeUserType('client')}
            disabled={isLoading}
          >
            Client
          </button>

          <button
            type="button"
            className={userType === 'admin' ? 'active' : ''}
            onClick={() => changeUserType('admin')}
            disabled={isLoading}
          >
            Administration
          </button>
        </div>

        {isRegister && userType === 'client' ? (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="registerName">Nom complet</label>
              <input
                id="registerName"
                name="name"
                type="text"
                placeholder="Votre nom complet"
                autoComplete="name"
                required
                disabled={isLoading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="registerEmail">Adresse e-mail</label>
              <input
                id="registerEmail"
                name="email"
                type="email"
                placeholder="exemple@email.com"
                autoComplete="email"
                required
                disabled={isLoading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="registerPassword">Mot de passe</label>
              <input
                id="registerPassword"
                name="password"
                type="password"
                placeholder="Créer un mot de passe (8+ car., maj, min, chiffre)"
                autoComplete="new-password"
                required
                minLength={8}
                pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}"
                title="Au moins 8 caractères, une majuscule, une minuscule et un chiffre"
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              className={isLoading ? 'btn btn-primary loading' : 'btn btn-primary'}
              disabled={isLoading}
            >
              S'inscrire
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="loginEmail">Adresse e-mail</label>
              <input
                id="loginEmail"
                name="email"
                type="email"
                placeholder="exemple@email.com"
                autoComplete="email"
                required
                disabled={isLoading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="loginPassword">Mot de passe</label>
              <input
                id="loginPassword"
                name="password"
                type="password"
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                required
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              className={isLoading ? 'btn btn-primary loading' : 'btn btn-primary'}
              disabled={isLoading}
            >
              Se connecter
            </button>
          </form>
        )}

        {message && (
          <p
            role="status"
            className={isError ? 'auth-message auth-message-error' : 'auth-message'}
          >
            {message}
          </p>
        )}

        {userType === 'client' && (
          <div className="auth-toggle">
            <span>
              {isRegister ? 'Déjà un compte ? ' : 'Pas de compte ? '}
            </span>
            <a
              href="#"
              onClick={(event) => {
                event.preventDefault()
                if (!isLoading) {
                  toggleForm()
                }
              }}
            >
              {isRegister ? 'Se connecter' : "S'inscrire"}
            </a>
          </div>
        )}

        <div className="auth-footer" style={{ marginTop: '20px', textAlign: 'center' }}>
          <a
            href="#"
            onClick={(event) => {
              event.preventDefault()
              setCurrentView('catalog')
            }}
          >
            ← Retour au catalogue
          </a>
        </div>
      </section>
    </main>
  )
}

export default App
