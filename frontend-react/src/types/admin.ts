export const ADMIN_PAGE_SIZE = 8

export interface AdminOrderFocus {
  id: number
  token: number
}

export type AdminSection =
  | 'dashboard'
  | 'analytics'
  | 'products'
  | 'orders'
  | 'users'
  | 'categories'
  | 'carousel'
  | 'pages'
  | 'settings'

export interface AdminSectionMeta {
  id: AdminSection
  label: string
  title: string
  description: string
}

export interface AdminStats {
  revenue: number
  orders: number
  products: number
  users: number
}

/** Compte de GET /api/users. Distinct de la session connectée. */
export interface AdminUser {
  id: number
  name: string
  email: string
  role: string
}

/** Article de GET /admin/orders. `productId` n’est présent que dans le détail. */
export interface AdminOrderItem {
  quantity: number
  price: number
  name: string
  imageUrl: string | null
  productId?: number
}

export interface AdminOrder {
  id: number
  userId: number
  clientName: string
  clientEmail: string
  phone: string
  totalPrice: number
  status: string
  createdAt: string
  items: AdminOrderItem[]
}
