import { useEffect, useState } from 'react'
import { FOOTER_COLUMNS } from '../data/footerPages'
import { fetchShopSettings } from '../services/settings'
import { CURRENCY_LABELS, type ShopSettings } from '../types/settings'

interface FooterProps {
  onOpenPage?: (slug: string) => void
}

export function Footer({ onOpenPage }: FooterProps) {
  const [settings, setSettings] = useState<ShopSettings | null>(null)

  useEffect(() => {
    let active = true
    fetchShopSettings()
      .then((data) => {
        if (active) setSettings(data)
      })
      .catch(() => {
        if (active) setSettings(null)
      })
    return () => {
      active = false
    }
  }, [])

  const shopName = settings?.shop_name || 'Takemore'
  const contactParts = [
    settings?.address,
    settings?.phone,
    settings?.contact_email,
    settings && settings.currency !== 'USD' ? CURRENCY_LABELS[settings.currency] : '',
  ].filter((part): part is string => Boolean(part && part.trim()))

  function handleLinkClick(
    event: React.MouseEvent<HTMLAnchorElement>,
    slug: string,
  ) {
    if (!onOpenPage) return
    event.preventDefault()
    onOpenPage(slug)
  }

  return (
    <footer className="pub-footer">
      <div className="container">
        <div className="pub-footer-grid">
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title} className="pub-footer-col">
              <h4>{column.title}</h4>
              <ul>
                {column.links.map((link) => (
                  <li key={link.slug}>
                    <a
                      href={`#${link.slug}`}
                      onClick={(event) => handleLinkClick(event, link.slug)}
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="pub-footer-bottom">
          <p>© 2024 {shopName}. Tous droits réservés.</p>
          {contactParts.length > 0 && <p>{contactParts.join(' · ')}</p>}
        </div>
      </div>
    </footer>
  )
}
