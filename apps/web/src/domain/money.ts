export function sumCents(amounts: number[]): number {
  return amounts.reduce((total, amount) => total + amount, 0)
}

/** Basis points as a percent with one decimal. 652 bps is 6.5%. */
export function formatBps(bps: number): string {
  const tenths = Math.round(bps / 10)
  const whole = Math.floor(Math.abs(tenths) / 10)
  const frac = Math.abs(tenths) % 10
  return `${tenths < 0 ? '-' : ''}${whole}.${frac}%`
}

export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(Math.round(cents))
  const dollars = Math.floor(abs / 100)
  const rem = abs % 100
  return `${sign}$${dollars}.${String(rem).padStart(2, '0')}`
}

/** Discount amounts use a minus that stays distinct from a hyphenated word. */
export function formatDiscount(cents: number): string {
  return `−${formatCents(Math.abs(cents))}`
}

/** A rate in microcents, shown as dollars with three decimal places. */
export function formatRateMicrocents(microcents: number): string {
  const negative = microcents < 0
  const abs = Math.abs(microcents)
  const tick = 100_000
  const quotient = Math.floor(abs / tick)
  const remainder = abs % tick
  const rounded = remainder * 2 >= tick ? quotient + 1 : quotient
  const dollars = Math.floor(rounded / 1000)
  const frac = String(rounded % 1000).padStart(3, '0')
  return `${negative ? '-' : ''}$${dollars}.${frac}`
}

/** Empty is 0. Two decimal places are cents. Anything else is not a money amount. */
export function parseCents(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return 0
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null
  const [whole = '0', frac = ''] = trimmed.split('.')
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2))
}

/** Empty is 0. Up to six decimal dollars, which is one microcent. */
export function parseRateMicrocents(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return 0
  if (!/^\d+(\.\d{0,6})?$/.test(trimmed)) return null
  const [whole = '0', frac = ''] = trimmed.split('.')
  return Number(whole) * 100_000_000 + Number((frac + '000000').slice(0, 6)) * 100
}

/** A percent such as 15.3 becomes 153000 ppm. Empty is 0. */
export function parsePercentToPpm(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return 0
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null
  const [whole = '0', frac = ''] = trimmed.split('.')
  return Number(whole) * 10_000 + Number((frac + '00').slice(0, 2)) * 100
}

/** Whole number, or up to three decimal places, times `scale`. Empty is 0. */
export function parseScaled(value: string, scale: number): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return 0
  if (!/^\d+(\.\d{0,3})?$/.test(trimmed)) return null
  const [whole = '0', frac = ''] = trimmed.split('.')
  const frac3 = Number((frac + '000').slice(0, 3))
  return Number(whole) * scale + Math.round((frac3 * scale) / 1000)
}

export function parseWhole(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed === '') return 0
  if (!/^\d+$/.test(trimmed)) return null
  return Number(trimmed)
}
