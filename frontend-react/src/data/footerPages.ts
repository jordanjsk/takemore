export interface FooterPageLink {
  slug: string
  label: string
}

export interface FooterColumn {
  title: string
  links: readonly FooterPageLink[]
}

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: 'À propos',
    links: [
      { slug: 'qui-sommes-nous', label: 'Qui sommes-nous' },
      { slug: 'carrieres', label: 'Carrières' },
      { slug: 'presse', label: 'Presse' },
    ],
  },
  {
    title: 'Service client',
    links: [
      { slug: 'contact', label: 'Contact' },
      { slug: 'livraison', label: 'Livraison' },
      { slug: 'retours', label: 'Retours' },
    ],
  },
  {
    title: 'Informations',
    links: [
      { slug: 'conditions', label: 'Conditions générales' },
      { slug: 'confidentialite', label: 'Confidentialité' },
      { slug: 'faq', label: 'FAQ' },
    ],
  },
  {
    title: 'Suivez-nous',
    links: [
      { slug: 'facebook', label: 'Facebook' },
      { slug: 'twitter', label: 'Twitter' },
      { slug: 'instagram', label: 'Instagram' },
    ],
  },
]

export const FOOTER_PAGES: readonly FooterPageLink[] = FOOTER_COLUMNS.flatMap(
  (column) => column.links,
)

export function footerLabelForSlug(slug: string): string | null {
  return FOOTER_PAGES.find((page) => page.slug === slug)?.label ?? null
}
