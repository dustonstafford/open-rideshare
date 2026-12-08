import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'
import { accentInk, contrast, readableOn } from './color'

describe('color', () => {
  it('keeps the default accent readable for button text', () => {
    expect(contrast(operator.colors.onAccent, operator.colors.accent)).toBeGreaterThanOrEqual(4.5)
  })

  it('picks an ink color that clears the sheet', () => {
    const light = accentInk('#1F5FE0', '#FFFFFF')
    const dark = accentInk('#1F5FE0', '#20242B')
    expect(contrast(light, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(dark, '#20242B')).toBeGreaterThanOrEqual(4.5)
  })

  it('replaces an on-accent color that fails contrast', () => {
    expect(readableOn('#FFFFFF', '#FFFFFF')).toBe('#16181D')
  })
})
