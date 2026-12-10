import { useEffect, useRef, useState, type FormEvent } from 'react'
import { changeAdminPassword, fetchShopSettings, updateShopSettings } from '../../services/settings'
import {
  CURRENCY_LABELS,
  SHOP_CURRENCIES,
  type ShopCurrency,
  type ShopSettings,
} from '../../types/settings'

const EMPTY_SETTINGS: ShopSettings = {
  shop_name: 'Takemore',
  contact_email: '',
  phone: '',
  address: '',
  currency: 'USD',
}

function readError(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message.trim() ? reason.message : fallback
}

function sameSettings(left: ShopSettings, right: ShopSettings): boolean {
  return (
    left.shop_name === right.shop_name &&
    left.contact_email === right.contact_email &&
    left.phone === right.phone &&
    left.address === right.address &&
    left.currency === right.currency
  )
}

interface AdminSettingsSectionProps {
  onUnsavedChangesChange: (hasUnsavedChanges: boolean) => void
}

export function AdminSettingsSection({ onUnsavedChangesChange }: AdminSettingsSectionProps) {
  const [saved, setSaved] = useState<ShopSettings>(EMPTY_SETTINGS)
  const [draft, setDraft] = useState<ShopSettings>(EMPTY_SETTINGS)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [shopFeedback, setShopFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const savingRef = useRef(false)
  const passwordRef = useRef(false)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setLoadError(null)
    fetchShopSettings()
      .then((settings) => {
        if (!active) return
        setSaved(settings)
        setDraft(settings)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setLoadError(readError(reason, 'Impossible de charger les paramètres.'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const hasShopChanges = !sameSettings(saved, draft)

  useEffect(() => {
    onUnsavedChangesChange(hasShopChanges)
  }, [hasShopChanges, onUnsavedChangesChange])

  useEffect(() => {
    return () => onUnsavedChangesChange(false)
  }, [onUnsavedChangesChange])

  function updateDraft<K extends keyof ShopSettings>(key: K, value: ShopSettings[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setShopFeedback(null)
  }

  function cancelShopEdits() {
    if (savingRef.current) return
    setDraft(saved)
    setShopFeedback(null)
  }

  async function saveShop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current || !hasShopChanges) return
    const next: ShopSettings = {
      shop_name: draft.shop_name.trim(),
      contact_email: draft.contact_email.trim(),
      phone: draft.phone.trim(),
      address: draft.address.trim(),
      currency: draft.currency,
    }
    if (!next.shop_name) {
      setShopFeedback({ type: 'error', message: 'Le nom de la boutique est requis.' })
      return
    }
    savingRef.current = true
    setIsSaving(true)
    setShopFeedback(null)
    try {
      const stored = await updateShopSettings(next)
      setSaved(stored)
      setDraft(stored)
      setShopFeedback({ type: 'success', message: 'Paramètres enregistrés.' })
    } catch (reason: unknown) {
      setShopFeedback({
        type: 'error',
        message: readError(reason, 'Impossible d’enregistrer les paramètres.'),
      })
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (passwordRef.current) return
    if (!currentPassword || !newPassword) {
      setPasswordFeedback({ type: 'error', message: 'Les deux mots de passe sont requis.' })
      return
    }
    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: 'error',
        message: 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
      })
      return
    }
    // Complexité : au moins 1 majuscule, 1 minuscule, 1 chiffre
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordFeedback({
        type: 'error',
        message: 'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.',
      })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'La confirmation ne correspond pas.' })
      return
    }
    passwordRef.current = true
    setIsChangingPassword(true)
    setPasswordFeedback(null)
    try {
      await changeAdminPassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordFeedback({ type: 'success', message: 'Mot de passe modifié.' })
    } catch (reason: unknown) {
      setPasswordFeedback({
        type: 'error',
        message: readError(reason, 'Impossible de modifier le mot de passe.'),
      })
    } finally {
      passwordRef.current = false
      setIsChangingPassword(false)
    }
  }

  return (
    <div className="admin-settings">
      <form className="admin-settings-card" onSubmit={(event) => { void saveShop(event) }}>
        <div className="table-header">
          <div>
            <h3>Boutique</h3>
            <p className="admin-table-subtitle">
              Nom, contact et devise affichés dans le pied de page. Les prix des produits ne sont pas convertis.
            </p>
          </div>
        </div>

        {isLoading ? (
          <p>Chargement des paramètres…</p>
        ) : loadError ? (
          <div role="alert">
            <p className="admin-table-error">{loadError}</p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Réessayer
            </button>
          </div>
        ) : (
          <>
            <div className="admin-settings-grid">
              <div className="form-group">
                <label htmlFor="shopName">Nom de la boutique</label>
                <input
                  id="shopName"
                  value={draft.shop_name}
                  disabled={isSaving}
                  onChange={(event) => updateDraft('shop_name', event.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="shopEmail">E-mail de contact</label>
                <input
                  id="shopEmail"
                  type="email"
                  value={draft.contact_email}
                  disabled={isSaving}
                  onChange={(event) => updateDraft('contact_email', event.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="shopPhone">Téléphone</label>
                <input
                  id="shopPhone"
                  type="tel"
                  value={draft.phone}
                  disabled={isSaving}
                  onChange={(event) => updateDraft('phone', event.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="shopCurrency">Devise</label>
                <select
                  id="shopCurrency"
                  value={draft.currency}
                  disabled={isSaving}
                  onChange={(event) => updateDraft('currency', event.target.value as ShopCurrency)}
                >
                  {SHOP_CURRENCIES.map((currency) => (
                    <option key={currency} value={currency}>
                      {CURRENCY_LABELS[currency]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="shopAddress">Adresse</label>
              <textarea
                id="shopAddress"
                rows={3}
                value={draft.address}
                disabled={isSaving}
                onChange={(event) => updateDraft('address', event.target.value)}
              />
            </div>
            {shopFeedback && (
              <p
                className={shopFeedback.type === 'error' ? 'admin-table-error' : 'admin-settings-success'}
                role={shopFeedback.type === 'error' ? 'alert' : 'status'}
              >
                {shopFeedback.message}
              </p>
            )}
            <div className="admin-settings-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={cancelShopEdits}
                disabled={isSaving || !hasShopChanges}
              >
                Annuler
              </button>
              <button type="submit" className="btn btn-primary" disabled={isSaving || !hasShopChanges}>
                {isSaving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </>
        )}
      </form>

      <form className="admin-settings-card" onSubmit={(event) => { void savePassword(event) }}>
        <div className="table-header">
          <div>
            <h3>Mot de passe administrateur</h3>
            <p className="admin-table-subtitle">
              Change le mot de passe du compte actuellement connecté.
            </p>
          </div>
        </div>
        <div className="admin-settings-grid">
          <div className="form-group">
            <label htmlFor="currentPassword">Mot de passe actuel</label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              disabled={isChangingPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value)
                setPasswordFeedback(null)
              }}
            />
          </div>
          <div className="form-group">
            <label htmlFor="newPassword">Nouveau mot de passe</label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              disabled={isChangingPassword}
              onChange={(event) => {
                setNewPassword(event.target.value)
                setPasswordFeedback(null)
              }}
            />
          </div>
          <div className="form-group">
            <label htmlFor="confirmPassword">Confirmation</label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              disabled={isChangingPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value)
                setPasswordFeedback(null)
              }}
            />
          </div>
        </div>
        {passwordFeedback && (
          <p
            className={passwordFeedback.type === 'error' ? 'admin-table-error' : 'admin-settings-success'}
            role={passwordFeedback.type === 'error' ? 'alert' : 'status'}
          >
            {passwordFeedback.message}
          </p>
        )}
        <div className="admin-settings-actions">
          <button type="submit" className="btn btn-primary" disabled={isChangingPassword}>
            {isChangingPassword ? 'Modification…' : 'Modifier le mot de passe'}
          </button>
        </div>
      </form>

      <style>{`
        .admin-settings {
          display: grid;
          gap: var(--space-6);
        }

        .admin-settings-card {
          padding: var(--space-6);
          background: var(--white);
          border: 1px solid var(--gray-200);
          border-radius: var(--radius-lg);
        }

        .admin-settings-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: var(--space-4);
        }

        .admin-settings-actions {
          display: flex;
          justify-content: flex-end;
          flex-wrap: wrap;
          gap: var(--space-3);
          margin-top: var(--space-4);
        }

        .admin-settings-success {
          color: var(--success-dark);
          margin: var(--space-4) 0 0;
        }

        .admin-table-subtitle {
          margin: 0.2rem 0 0;
          font-size: var(--font-size-xs);
          color: var(--text-muted);
        }

        .admin-table-error {
          color: var(--danger);
        }

        @media (max-width: 720px) {
          .admin-settings-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  )
}
