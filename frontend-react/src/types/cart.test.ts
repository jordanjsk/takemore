import { describe, expect, it } from 'vitest'
import { formatMoney } from './cart'

describe('formatMoney', () => {
  it('formate en USD', () => {
    const value = formatMoney(12.5, 'USD')
    expect(value).toMatch(/12[.,]50/)
    expect(value).toMatch(/\$|USD/)
  })

  it('formate en EUR', () => {
    const value = formatMoney(12.5, 'EUR')
    expect(value).toMatch(/12[.,]50/)
    expect(value).toMatch(/€|EUR/)
  })

  it('formate en CDF', () => {
    const value = formatMoney(1000, 'CDF')
    expect(value).toMatch(/1[.,\s]?000/)
    expect(value.toUpperCase()).toMatch(/CDF|FC/)
  })

  it('utilise USD pour une devise invalide', () => {
    const value = formatMoney(9, 'NOT_A_CURRENCY')
    expect(value).toMatch(/9[.,]00/)
    expect(value).toMatch(/\$|USD/)
  })

  it('utilise USD pour une devise absente', () => {
    const value = formatMoney(3.2, undefined)
    expect(value).toMatch(/3[.,]20/)
    expect(value).toMatch(/\$|USD/)
  })

  it('ne code plus un $ en dur sans Intl', () => {
    expect(formatMoney(1, 'EUR')).not.toBe('$1.00')
  })
})
