import { useEffect, useState, type FormEvent } from 'react'
import type { AuthUser } from '../services/auth'

interface HeaderProps {
  searchQuery: string
  onSearch: (query: string) => void
  onLogoClick: () => void
  onAccountClick: () => void
  onWishlistClick?: () => void
  isWishlistActive?: boolean
  wishlistCount?: number
  currentUser: AuthUser | null
  cartCount: number
  onCartClick: () => void
}

export function Header({
  searchQuery,
  onSearch,
  onLogoClick,
  onAccountClick,
  onWishlistClick,
  isWishlistActive = false,
  wishlistCount = 0,
  currentUser,
  cartCount,
  onCartClick,
}: HeaderProps) {
  const [localSearch, setLocalSearch] = useState(searchQuery)

  useEffect(() => {
    setLocalSearch(searchQuery)
  }, [searchQuery])

  function handleChange(value: string) {
    setLocalSearch(value)
    onSearch(value)
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    onSearch(localSearch)
  }

  const initials = currentUser?.name
    ? currentUser.name.slice(0, 2).toUpperCase()
    : 'TK'

  return (
    <header className="pub-header">
      <div className="pub-header-top" />
      <div className="pub-main-header">
        <div className="container">
          <a
            href="#"
            className="pub-logo"
            onClick={(e) => {
              e.preventDefault()
              onLogoClick()
            }}
          >
            Take<span>more</span>
          </a>

          <div className="pub-search">
            <form onSubmit={handleSubmit}>
              <input
                type="text"
                value={localSearch}
                onChange={(e) => handleChange(e.target.value)}
                placeholder="Rechercher un produit, une marque..."
                enterKeyHint="search"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              <button type="submit">Rechercher</button>
            </form>
          </div>

          <div className="pub-header-actions">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault()
                onAccountClick()
              }}
              className="pub-account"
              id="accountBtn"
            >
              {currentUser ? (
                <>
                  <div
                    className="user-avatar"
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: 'var(--white)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 'bold',
                    }}
                  >
                    {initials}
                  </div>
                  <div className="user-info">
                    <span>{currentUser.name || currentUser.email}</span>
                  </div>
                </>
              ) : (
                <>👤 Mon compte</>
              )}
            </a>

            {onWishlistClick && (
              <a
                href="#favoris"
                className={`pub-cart ${isWishlistActive ? 'pub-wishlist-active' : ''}`}
                onClick={(e) => {
                  e.preventDefault()
                  onWishlistClick()
                }}
                title="Mes favoris"
                aria-label={`Mes favoris, ${wishlistCount} produit${wishlistCount !== 1 ? 's' : ''}`}
                aria-current={isWishlistActive ? 'page' : undefined}
              >
                ❤️ <span className="pub-wishlist-label">Favoris</span>{' '}
                <span className="pub-cart-count">{wishlistCount}</span>
              </a>
            )}

            <a
              href="#"
              className="pub-cart"
              onClick={(e) => {
                e.preventDefault()
                onCartClick()
              }}
              title="Mon Panier"
              aria-label={`Ouvrir le panier, ${cartCount} article${cartCount !== 1 ? 's' : ''}`}
            >
              🛒 <span className="pub-cart-count">{cartCount}</span>
            </a>
          </div>
        </div>
      </div>

      <style>{`
        .pub-wishlist-active {
          background-color: var(--gray-100);
        }

        @media (max-width: 640px) {
          .pub-wishlist-label {
            display: none;
          }

          .pub-header-actions {
            gap: var(--space-2);
            flex-wrap: wrap;
          }

          .pub-account,
          .pub-cart {
            padding: var(--space-2) var(--space-3);
          }
        }
      `}</style>
    </header>
  )
}
