import type { OperatorConfig } from '../../operator.config'
import { accentInk, hexToRgba, readableOn } from './color'

const LIGHT_SHEET = '#FFFFFF'
const DARK_SHEET = '#20242B'

export function brandVars(config: OperatorConfig, dark: boolean): Record<string, string> {
  const accent = config.colors.accent
  const onAccent = readableOn(accent, config.colors.onAccent)
  const sheet = dark ? DARK_SHEET : LIGHT_SHEET
  return {
    '--accent': accent,
    '--on-accent': onAccent,
    '--accent-ink': accentInk(accent, sheet),
    '--accent-soft': hexToRgba(accent, dark ? 0.22 : 0.14),
  }
}

export function applyBrand(config: OperatorConfig): void {
  const dark = document.documentElement.dataset.theme === 'dark'
  const vars = brandVars(config, dark)
  const root = document.documentElement
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value)
  }
  document.title = config.appName
  const theme = document.querySelector('meta[name="theme-color"]')
  theme?.setAttribute('content', config.colors.accent)
}

export function brandStyleBlock(config: OperatorConfig): { lightInk: string; darkInk: string; css: string } {
  const light = brandVars(config, false)
  const dark = brandVars(config, true)
  const css = `:root{--accent:${light['--accent']};--on-accent:${light['--on-accent']};--accent-soft:${light['--accent-soft']};--accent-ink:${light['--accent-ink']}}`
  return { lightInk: light['--accent-ink'], darkInk: dark['--accent-ink'], css }
}
