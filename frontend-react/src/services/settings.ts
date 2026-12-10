import { apiRequest } from './api'
import {
  SHOP_CURRENCIES,
  type ShopCurrency,
  type ShopSettings,
} from '../types/settings'

function readText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function normalizeSettings(data: unknown): ShopSettings {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Réponse inattendue pour les paramètres.')
  }
  const raw = data as Record<string, unknown>
  const currency = readText(raw.currency).trim().toUpperCase()
  if (!SHOP_CURRENCIES.includes(currency as ShopCurrency)) {
    throw new Error('Réponse inattendue pour la devise.')
  }
  const shopName = readText(raw.shop_name).trim()
  if (!shopName) {
    throw new Error('Réponse inattendue pour le nom de la boutique.')
  }
  return {
    shop_name: shopName,
    contact_email: readText(raw.contact_email).trim(),
    phone: readText(raw.phone).trim(),
    address: readText(raw.address).trim(),
    currency: currency as ShopCurrency,
  }
}

function assertSuccess(response: unknown, fallback: string): void {
  if (
    response === null ||
    typeof response !== 'object' ||
    Array.isArray(response) ||
    (response as Record<string, unknown>).success !== true
  ) {
    throw new Error(fallback)
  }
}

export async function fetchShopSettings(): Promise<ShopSettings> {
  const data = await apiRequest<unknown>('/settings', { method: 'GET' })
  return normalizeSettings(data)
}

export async function updateShopSettings(settings: ShopSettings): Promise<ShopSettings> {
  const response = await apiRequest<unknown>('/settings', {
    method: 'PUT',
    body: { ...settings },
  })
  assertSuccess(response, 'Réponse inattendue lors de l’enregistrement des paramètres.')
  return normalizeSettings(response)
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const response = await apiRequest<unknown>('/account/password', {
    method: 'POST',
    body: {
      current_password: currentPassword,
      new_password: newPassword,
    },
  })
  assertSuccess(response, 'Réponse inattendue lors du changement de mot de passe.')
}
