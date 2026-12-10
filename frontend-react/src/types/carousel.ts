export interface CarouselSlide {
  id: number
  title: string
  text: string
  image: string
  position: number
}

/** Diapositive de GET /api/carousel pour l’administration. `id` nul : suppression interdite. */
export interface AdminCarouselSlide {
  id: number | null
  title: string
  text: string
  image: string
  position: number
}

export interface CarouselSlideInput {
  title: string
  text: string
  image: string
  position: number
}
