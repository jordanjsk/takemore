import type { Product, ProductBadge } from '../types/product'
import { BACKEND_BASE_URL } from '../services/api'

export const PLACEHOLDER_IMAGE =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect fill="%232f4156" width="300" height="300"/><text fill="%23c8d9e6" font-family="sans-serif" font-size="20" dy="10.5" font-weight="bold" x="50%" y="50%" text-anchor="middle">Takemore</text></svg>'

export function getProductImageUrl(image: string | null | undefined): string {
  if (!image || !image.trim()) {
    return PLACEHOLDER_IMAGE
  }

  const trimmed = image.trim()

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }

  const filename = trimmed.replace(/^\/+/, '').replace(/^static\/uploads\//, '')
  const base = BACKEND_BASE_URL.replace(/\/+$/, '')
  return `${base}/static/uploads/${filename}`
}

export function getProductBadges(product: Product): ProductBadge[] {
  if (!product) return []

  const badges: ProductBadge[] = []

  // Check if product is new (recently added - based on ID > 80 from legacy features.js)
  if (product.id > 80) {
    badges.push({ type: 'new', label: 'Nouveau' })
  }

  // Check if on sale (legacy features.js: product.id % 7 === 0)
  if (product.id % 7 === 0) {
    badges.push({ type: 'sale', label: 'Solde' })
  }

  // Check if bestseller (legacy features.js: rating >= 4.5)
  if ((product.rating ?? 0) >= 4.5) {
    badges.push({ type: 'bestseller', label: 'Best-seller' })
  }

  // Check low stock (legacy features.js: stock > 0 && stock <= 5)
  if ((product.stock ?? 0) > 0 && (product.stock ?? 0) <= 5) {
    badges.push({ type: 'low-stock', label: 'Stock faible' })
  }

  return badges
}
