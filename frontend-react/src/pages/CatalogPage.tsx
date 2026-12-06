import { useEffect, useMemo, useState } from 'react'
import type { Product } from '../types/product'
import type { AuthUser } from '../services/auth'
import { useProducts } from '../hooks/useProducts'
import { useRecentlyViewed } from '../hooks/useRecentlyViewed'
import { Header } from '../components/Header'
import { CartModal } from '../components/CartModal'
import { CategoryNav } from '../components/CategoryNav'
import { HeroBanner } from '../components/HeroBanner'
import { ProductFilters } from '../components/ProductFilters'
import { ProductGrid } from '../components/ProductGrid'
import { ProductDetailModal } from '../components/ProductDetailModal'
import { Pagination } from '../components/Pagination'
import { Footer } from '../components/Footer'
import { WishlistView } from '../components/WishlistView'
import { useFormatMoney } from '../hooks/useShopSettings'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../utils/image'
import { recordVisit } from '../services/visits'

interface CatalogPageProps {
  onOpenAuth: () => void
  onOpenAccount: () => void
  onOpenPage: (slug: string) => void
  currentUser: AuthUser | null
}

export function CatalogPage({
  onOpenAuth,
  onOpenAccount,
  onOpenPage,
  currentUser,
}: CatalogPageProps) {
  const formatMoney = useFormatMoney()
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isWishlistView, setIsWishlistView] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const { ids: recentlyViewedIds, remember } = useRecentlyViewed()
  const {
    products,
    paginatedProducts,
    allCategoryNames,
    isLoading,
    error,
    reload,
    searchQuery,
    setSearchQuery,
    filters,
    updateFilters,
    resetFilters,
    selectCategory,
    currentPage,
    totalPages,
    itemsPerPage,
    setItemsPerPage,
    totalCount,
    wishlist,
    toggleWishlist,
    clearWishlist,
    cartCount,
    addToCart,
    goToPage,
    nextPage,
    prevPage,
  } = useProducts()

  const recentProducts = useMemo(() => {
    return recentlyViewedIds
      .map((id) => products.find((product) => product.id === id))
      .filter((product): product is Product => Boolean(product))
      .slice(0, 6)
  }, [products, recentlyViewedIds])

  const favoriteProducts = useMemo(() => {
    return products.filter((product) => wishlist.includes(product.id))
  }, [products, wishlist])

  useEffect(() => {
    recordVisit('catalog')
  }, [])

  function openProduct(product: Product) {
    remember(product.id)
    recordVisit('product', String(product.id))
    setSelectedProduct(product)
  }

  function handleLogoClick() {
    setIsWishlistView(false)
    resetFilters()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleSearchFromHeader(query: string) {
    setIsWishlistView(false)
    setSearchQuery(query)
  }

  function handleSelectCategory(category: string) {
    setIsWishlistView(false)
    selectCategory(category)
  }

  function handleScrollToProducts() {
    const el = document.querySelector('.pub-products')
    el?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="public-site" id="publicSite">
      <Header
        searchQuery={searchQuery}
        onSearch={handleSearchFromHeader}
        onLogoClick={handleLogoClick}
        onAccountClick={() => {
          if (currentUser && currentUser.role !== 'admin') {
            onOpenAccount()
            return
          }
          onOpenAuth()
        }}
        onWishlistClick={() => {
          setIsWishlistView((prev) => !prev)
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        isWishlistActive={isWishlistView}
        wishlistCount={isLoading ? wishlist.length : favoriteProducts.length}
        currentUser={currentUser}
        cartCount={cartCount}
        onCartClick={() => setIsCartOpen(true)}
      />

      <CategoryNav
        categories={allCategoryNames}
        selectedCategory={filters.category}
        onSelectCategory={handleSelectCategory}
      />

      {isWishlistView ? (
        <WishlistView
          products={favoriteProducts}
          isLoading={isLoading}
          error={error}
          onBackToCatalog={() => setIsWishlistView(false)}
          onToggleWishlist={toggleWishlist}
          onClearWishlist={clearWishlist}
          onAddToCart={(product) => {
            addToCart(product)
            setIsCartOpen(true)
          }}
          onOpenProduct={openProduct}
          onRetry={reload}
        />
      ) : (
        <>
          <HeroBanner onCtaClick={handleScrollToProducts} />

          <section className="pub-section pub-products">
        <div className="container">
          <ProductFilters
            filters={filters}
            categories={allCategoryNames}
            onUpdateFilters={updateFilters}
            onResetFilters={resetFilters}
          />

          <div className="products-header">
            <div>
              <h2>Produits populaires</h2>
              <span className="product-count-badge" id="productCountDisplay">
                {isLoading
                  ? 'Chargement...'
                  : `${totalCount} produit${totalCount !== 1 ? 's' : ''}`}
              </span>
            </div>

            <div className="products-controls">
              <div className="items-per-page">
                <label htmlFor="itemsPerPageSelect">Afficher :</label>
                <select
                  id="itemsPerPageSelect"
                  value={itemsPerPage}
                  onChange={(e) => setItemsPerPage(parseInt(e.target.value, 10))}
                >
                  <option value={12}>12</option>
                  <option value={24}>24</option>
                  <option value={48}>48</option>
                </select>
              </div>
            </div>
          </div>

          <ProductGrid
            products={paginatedProducts}
            isLoading={isLoading}
            error={error}
            wishlist={wishlist}
            onToggleWishlist={toggleWishlist}
            onAddToCart={(product) => {
              addToCart(product)
              setIsCartOpen(true)
            }}
            onOpenProduct={openProduct}
            onResetFilters={resetFilters}
            onRetry={reload}
          />

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={(page) => {
              goToPage(page)
              document.querySelector('.pub-products')?.scrollIntoView({ behavior: 'smooth' })
            }}
            onNextPage={nextPage}
            onPrevPage={prevPage}
          />

          {recentProducts.length > 0 && (
            <section className="recently-viewed" style={{ marginTop: 40, borderRadius: 16 }}>
              <h3>Récemment consultés</h3>
              <div className="recent-grid">
                {recentProducts.map((product) => (
                  <div
                    key={product.id}
                    className="pub-product-card"
                    onClick={() => openProduct(product)}
                  >
                    <img
                      src={getProductImageUrl(product.image)}
                      alt={product.name}
                      onError={(event) => {
                        event.currentTarget.src = PLACEHOLDER_IMAGE
                      }}
                    />
                    <div className="pub-product-info">
                      <h3>{product.name}</h3>
                      <div className="pub-product-price">{formatMoney(Number(product.price))}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </section>
        </>
      )}

      <Footer onOpenPage={onOpenPage} />

      <CartModal
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        currentUser={currentUser}
        onRequireAuth={() => {
          setIsCartOpen(false)
          onOpenAuth()
        }}
      />

      <ProductDetailModal
        product={selectedProduct}
        allProducts={products}
        wishlist={wishlist}
        currentUserName={currentUser?.name || null}
        onClose={() => setSelectedProduct(null)}
        onToggleWishlist={toggleWishlist}
        onSelectProduct={openProduct}
        onAddToCart={(product) => {
          addToCart(product)
          setSelectedProduct(null)
          setIsCartOpen(true)
        }}
      />
    </div>
  )
}
