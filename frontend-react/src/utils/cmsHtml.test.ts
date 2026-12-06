import { describe, expect, it } from 'vitest'
import { sanitizeCmsHtml } from './cmsHtml'

describe('sanitizeCmsHtml', () => {
  it('bloque les balises script', () => {
    const dirty = '<p>OK</p><script>alert(1)</script>'
    const clean = sanitizeCmsHtml(dirty)
    expect(clean).toContain('<p>OK</p>')
    expect(clean.toLowerCase()).not.toContain('<script')
    expect(clean).not.toContain('alert(1)')
  })

  it('bloque les URL javascript:', () => {
    const dirty = '<a href="javascript:alert(1)">clic</a>'
    const clean = sanitizeCmsHtml(dirty)
    expect(clean.toLowerCase()).not.toContain('javascript:')
  })

  it('bloque les gestionnaires onerror / onclick', () => {
    const dirty =
      '<img src=x onerror="alert(1)" /><p onclick="alert(2)">texte</p>'
    const clean = sanitizeCmsHtml(dirty)
    expect(clean.toLowerCase()).not.toContain('onerror')
    expect(clean.toLowerCase()).not.toContain('onclick')
    expect(clean).not.toContain('alert(')
  })

  it('bloque les iframes non autorisées', () => {
    const dirty = '<p>A</p><iframe src="https://evil.example"></iframe>'
    const clean = sanitizeCmsHtml(dirty)
    expect(clean.toLowerCase()).not.toContain('<iframe')
    expect(clean).toContain('<p>A</p>')
  })

  it('conserve le HTML éditorial autorisé', () => {
    const dirty =
      '<h2>Titre</h2><p>Paragraphe <strong>gras</strong> et <em>italique</em>.</p>' +
      '<ul><li>Un</li><li>Deux</li></ul>' +
      '<a href="https://takemore.com" title="Boutique">Lien</a>' +
      '<img src="https://cdn.example/photo.jpg" alt="Photo">'
    const clean = sanitizeCmsHtml(dirty)
    expect(clean).toContain('<h2>Titre</h2>')
    expect(clean).toContain('<strong>gras</strong>')
    expect(clean).toContain('<em>italique</em>')
    expect(clean).toContain('<ul>')
    expect(clean).toContain('<li>Un</li>')
    expect(clean).toContain('href="https://takemore.com"')
    expect(clean).toContain('src="https://cdn.example/photo.jpg"')
    expect(clean).toContain('alt="Photo"')
  })
})
