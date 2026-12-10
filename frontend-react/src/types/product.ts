export interface Product {
  id: number
  name: string
  price: number
  description: string | null
  category: string | null
  image: string | null
  stock: number | null
  rating: number | null
}

export interface Category {
  id: number
  name: string
  icon: string | null
}

export interface Review {
  id: number
  product_id: number
  user_name: string
  rating: number
  comment: string
  date: string
}

export interface ReviewInput {
  product_id: number
  user_name: string
  rating: number
  comment: string
}

export type SortOption =
  | 'default'
  | 'price-asc'
  | 'price-desc'
  | 'name-asc'
  | 'name-desc'
  | 'rating-desc'
  | 'newest'

export interface FilterState {
  category: string
  minPrice: number
  maxPrice: number
  minRating: number
  sortBy: SortOption
}

export type BadgeType = 'new' | 'sale' | 'bestseller' | 'low-stock'

export interface ProductBadge {
  type: BadgeType
  label: string
}

export interface ProductMutationInput {
  name: string
  price: number
  stock: number
  description: string
  category: string
  image: string
  rating: number
}
