import { apiRequest } from './api'
import type { AdminCarouselSlide, CarouselSlide, CarouselSlideInput } from '../types/carousel'

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeSlide(entry: unknown, index: number): CarouselSlide | null {
  if (entry === null || typeof entry !== 'object') return null
  const raw = entry as Record<string, unknown>

  const id = Number(raw.id)
  const position = Number(raw.position)

  return {
    id: Number.isInteger(id) && id > 0 ? id : index + 1,
    title: readText(raw.title),
    text: readText(raw.text),
    image: readText(raw.image),
    position: Number.isFinite(position) ? position : index,
  }
}

export async function fetchCarouselSlides(): Promise<CarouselSlide[]> {
  const data = await apiRequest<unknown>('/carousel', { method: 'GET' })
  if (!Array.isArray(data)) {
    throw new Error('Réponse inattendue pour le carrousel.')
  }

  return data
    .flatMap((entry, index) => {
      const slide = normalizeSlide(entry, index)
      return slide ? [slide] : []
    })
    .sort((a, b) => a.position - b.position)
}

function readPositiveId(value: unknown): number | null {
  const id = typeof value === 'number' ? value : Number(value)
  if (typeof value === 'boolean' || typeof value === 'object') return null
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function isSuccessResponse(data: unknown): boolean {
  return (
    data !== null &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    (data as Record<string, unknown>).success === true
  )
}

function normalizeAdminSlide(entry: unknown, index: number): AdminCarouselSlide | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return null
  const raw = entry as Record<string, unknown>
  const position = Number(raw.position)

  return {
    id: readPositiveId(raw.id),
    title: readText(raw.title),
    text: readText(raw.text),
    image: readText(raw.image),
    position: Number.isFinite(position) ? position : index,
  }
}

export async function fetchAdminCarouselSlides(): Promise<AdminCarouselSlide[]> {
  const data = await apiRequest<unknown>('/carousel', { method: 'GET' })
  if (!Array.isArray(data)) {
    throw new Error('Réponse inattendue pour le carrousel.')
  }

  return data
    .flatMap((entry, index) => {
      const slide = normalizeAdminSlide(entry, index)
      return slide ? [slide] : []
    })
    .sort((a, b) => a.position - b.position)
}

export async function createCarouselSlide(input: CarouselSlideInput): Promise<void> {
  if (!Number.isFinite(input.position)) {
    throw new Error('Position invalide.')
  }

  const data = await apiRequest<unknown>('/carousel', {
    method: 'POST',
    body: {
      title: input.title.trim(),
      text: input.text.trim(),
      image: input.image.trim(),
      position: input.position,
    },
  })

  if (!isSuccessResponse(data)) {
    throw new Error('Réponse inattendue lors de la création de la diapositive.')
  }
}

export async function deleteCarouselSlide(id: number): Promise<void> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Diapositive invalide.')
  }

  const data = await apiRequest<unknown>(`/carousel/${id}`, {
    method: 'DELETE',
  })

  if (!isSuccessResponse(data)) {
    throw new Error('Réponse inattendue lors de la suppression de la diapositive.')
  }
}
