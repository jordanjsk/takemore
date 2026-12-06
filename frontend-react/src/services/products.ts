import { apiRequest } from './api'
import type {
  Category,
  Product,
  ProductMutationInput,
  Review,
  ReviewInput,
} from '../types/product'

const ALLOWED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp']
const MAX_UPLOAD_SIZE_BYTES = 16 * 1024 * 1024

export async function fetchProducts(): Promise<Product[]> {
  return apiRequest<Product[]>('/products', {
    method: 'GET',
  })
}

export async function fetchCategories(): Promise<Category[]> {
  return apiRequest<Category[]>('/categories', {
    method: 'GET',
  })
}

export async function createCategory(name: string, icon: string): Promise<void> {
  const cleanName = name.trim()
  if (!cleanName) {
    throw new Error('Le nom de la catégorie est requis.')
  }

  const data = await apiRequest<unknown>('/categories', {
    method: 'POST',
    body: {
      name: cleanName,
      icon: icon.trim(),
    },
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la création de la catégorie.')
  }
}

export async function deleteCategory(id: number): Promise<void> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Catégorie invalide.')
  }

  const data = await apiRequest<unknown>(`/categories/${id}`, {
    method: 'DELETE',
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la suppression de la catégorie.')
  }
}

function normalizeReview(entry: unknown): Review | null {
  if (entry === null || typeof entry !== 'object') return null
  const raw = entry as Record<string, unknown>
  const id = Number(raw.id)
  const productId = Number(raw.product_id)
  const rating = Number(raw.rating)
  if (!Number.isFinite(id) || !Number.isFinite(productId)) return null

  return {
    id,
    product_id: productId,
    user_name: typeof raw.user_name === 'string' && raw.user_name.trim()
      ? raw.user_name.trim()
      : 'Anonyme',
    rating: Number.isFinite(rating) ? Math.max(0, Math.min(5, Math.round(rating))) : 0,
    comment: typeof raw.comment === 'string' ? raw.comment : '',
    date: typeof raw.date === 'string' ? raw.date : '',
  }
}

export async function fetchReviews(productId: number): Promise<Review[]> {
  const data = await apiRequest<unknown>(`/reviews/${productId}`, { method: 'GET' })
  if (!Array.isArray(data)) return []
  return data.flatMap((entry) => {
    const review = normalizeReview(entry)
    return review ? [review] : []
  })
}

export async function submitReview(input: ReviewInput): Promise<void> {
  await apiRequest('/reviews', {
    method: 'POST',
    body: {
      product_id: input.product_id,
      user_name: input.user_name,
      rating: input.rating,
      comment: input.comment,
      date: new Date().toISOString().slice(0, 10),
    },
  })
}

export function validateProductImageFile(file: File): string | null {
  const parts = file.name.split('.')
  const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : ''
  if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
    return 'Format non supporté. Formats acceptés : PNG, JPG, JPEG, GIF, WEBP.'
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return 'L’image dépasse la taille maximale autorisée (16 Mo).'
  }
  return null
}

export async function uploadProductImage(file: File): Promise<string> {
  const validationError = validateProductImageFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const formData = new FormData()
  formData.append('file', file)

  const data = await apiRequest<unknown>('/upload', {
    method: 'POST',
    body: formData,
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true ||
    typeof (data as Record<string, unknown>).filename !== 'string'
  ) {
    throw new Error('Réponse inattendue lors de l’envoi de l’image.')
  }

  return (data as Record<string, unknown>).filename as string
}

export async function createProduct(input: ProductMutationInput): Promise<number> {
  const data = await apiRequest<unknown>('/products', {
    method: 'POST',
    body: { ...input },
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la création du produit.')
  }

  const rawId = (data as Record<string, unknown>).id
  const id = typeof rawId === 'number' || typeof rawId === 'string'
    ? Number(rawId)
    : Number.NaN

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('La création du produit n’a pas renvoyé d’identifiant valide.')
  }

  return id
}

export async function updateProduct(
  id: number,
  input: ProductMutationInput,
): Promise<void> {
  const data = await apiRequest<unknown>(`/products/${id}`, {
    method: 'PUT',
    body: { ...input },
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la mise à jour du produit.')
  }
}

export async function deleteProduct(id: number): Promise<void> {
  const data = await apiRequest<unknown>(`/products/${id}`, {
    method: 'DELETE',
  })

  if (
    data === null ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    (data as Record<string, unknown>).success !== true
  ) {
    throw new Error('Réponse inattendue lors de la suppression du produit.')
  }
}
