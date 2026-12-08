export function sumCents(amounts: number[]): number {
  return amounts.reduce((total, amount) => total + amount, 0)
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
