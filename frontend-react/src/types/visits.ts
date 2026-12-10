export interface VisitDay {
  date: string
  count: number
}

export interface ViewedProductStat {
  id: string
  name: string
  views: number
}

export interface VisitStats {
  today: number
  month: number
  previousMonth: number
  monthChange: number | null
  catalogVisitsMonth: number
  ordersMonth: number
  conversion: number | null
  days: VisitDay[]
  products: ViewedProductStat[]
}

export type VisitKind = 'catalog' | 'product' | 'page'
