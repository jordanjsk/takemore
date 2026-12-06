import { apiRequest } from './api'
import type {
  CmsPageCreate,
  CmsPageData,
  CmsPageUpdate,
  CmsPageUpdateResponse,
} from '../types/page'

const CMS_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i

function readText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function normalizePage(entry: unknown, fallbackSlug = ''): CmsPageData | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
    return null
  }
  const raw = entry as Record<string, unknown>
  const slug = readText(raw.slug).trim() || fallbackSlug
  if (!slug) return null

  return {
    slug,
    title: readText(raw.title).trim(),
    content: readText(raw.content),
  }
}

export async function fetchPages(): Promise<CmsPageData[]> {
  const data = await apiRequest<unknown>('/pages', { method: 'GET' })
  if (!Array.isArray(data)) {
    throw new Error('Réponse inattendue pour la liste des pages.')
  }

  return data.flatMap((entry) => {
    const page = normalizePage(entry)
    return page ? [page] : []
  })
}

export async function fetchPageBySlug(slug: string): Promise<CmsPageData> {
  const cleanSlug = slug.trim()
  if (!cleanSlug) {
    throw new Error('Page not found')
  }

  const data = await apiRequest<unknown>(
    `/pages/${encodeURIComponent(cleanSlug)}`,
    { method: 'GET' },
  )
  const page = normalizePage(data, cleanSlug)
  if (!page) {
    throw new Error('Réponse inattendue pour cette page.')
  }

  return page
}

export async function updatePage(
  slug: string,
  data: CmsPageUpdate,
): Promise<CmsPageUpdateResponse> {
  const cleanSlug = slug.trim()
  if (!cleanSlug || !CMS_SLUG_PATTERN.test(cleanSlug)) {
    throw new Error('Slug de page invalide.')
  }
  if (typeof data?.title !== 'string' || typeof data.content !== 'string') {
    throw new Error('Le titre et le contenu sont requis.')
  }

  const response = await apiRequest<unknown>(
    `/pages/${encodeURIComponent(cleanSlug)}`,
    {
      method: 'PUT',
      body: {
        title: data.title,
        content: data.content,
      },
    },
  )

  if (
    response === null ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    (response as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la mise à jour de la page.')
  }

  return { success: true }
}

export async function createPage(data: CmsPageCreate): Promise<CmsPageData> {
  const slug = data.slug.trim().toLowerCase()
  const title = data.title.trim()
  if (!slug || !CMS_SLUG_PATTERN.test(slug)) {
    throw new Error('Le slug doit contenir des lettres, des chiffres et des tirets.')
  }
  if (!title) {
    throw new Error('Le titre est requis.')
  }

  const response = await apiRequest<unknown>('/pages', {
    method: 'POST',
    body: {
      slug,
      title,
      content: data.content,
    },
  })

  if (
    response === null ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    (response as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la création de la page.')
  }

  return {
    slug,
    title,
    content: data.content,
  }
}

export async function deletePage(slug: string): Promise<void> {
  const cleanSlug = slug.trim()
  if (!cleanSlug) {
    throw new Error('Slug de page invalide.')
  }

  const response = await apiRequest<unknown>(
    `/pages/${encodeURIComponent(cleanSlug)}`,
    { method: 'DELETE' },
  )

  if (
    response === null ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    (response as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la suppression de la page.')
  }
}
