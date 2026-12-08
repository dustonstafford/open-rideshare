export interface Rgb {
  r: number
  g: number
  b: number
}

export function parseHex(input: string): Rgb {
  const hex = input.trim().replace('#', '')
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 31, g: 95, b: 224 }
  }
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const { r, g, b } = parseHex(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: string, b: string): number {
  const left = luminance(a)
  const right = luminance(b)
  const lighter = Math.max(left, right)
  const darker = Math.min(left, right)
  return (lighter + 0.05) / (darker + 0.05)
}

export function toHex({ r, g, b }: Rgb): string {
  const part = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase()
}

export function mix(a: string, b: string, weightOfB: number): string {
  const left = parseHex(a)
  const right = parseHex(b)
  const t = Math.max(0, Math.min(1, weightOfB))
  return toHex({
    r: left.r + (right.r - left.r) * t,
    g: left.g + (right.g - left.g) * t,
    b: left.b + (right.b - left.b) * t,
  })
}

/** Prefer the operator's choice when it is readable. Otherwise pick black or white. */
export function readableOn(background: string, preferred: string): string {
  if (contrast(preferred, background) >= 4.5) return preferred
  const white = contrast('#FFFFFF', background)
  const black = contrast('#16181D', background)
  return white >= black ? '#FFFFFF' : '#16181D'
}

/** Accent-colored text that stays readable on a light or dark sheet. */
export function accentInk(accent: string, sheet: string): string {
  if (contrast(accent, sheet) >= 4.5) return accent
  const toward = luminance(sheet) > 0.4 ? '#16181D' : '#FFFFFF'
  let ink = accent
  for (let step = 1; step <= 8; step += 1) {
    ink = mix(accent, toward, step / 8)
    if (contrast(ink, sheet) >= 4.5) return ink
  }
  return readableOn(sheet, toward)
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
