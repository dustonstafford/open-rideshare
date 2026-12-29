import type { PublicQuote } from './quote.js'

export interface RankedQuote extends PublicQuote {
  home: boolean
  bestMatch: boolean
  operatorName: string
  handoffUrl: string
}

/**
 * Best Match across operators. Same idea as the in-operator list:
 * balance the total fare against the wait. The first row is Best Match.
 */
export function rankQuotes(
  quotes: Array<PublicQuote & { home?: boolean; operatorName: string; handoffUrl: string }>,
  maxPickupMinutes = 15,
): RankedQuote[] {
  const available = quotes.filter((quote) => quote.available)
  const fareScale = Math.max(...available.map((quote) => quote.priceCents), 1)
  const waitScale = Math.max(maxPickupMinutes, 1)
  const ranked = [...available].sort((left, right) => {
    const leftScore = left.priceCents / fareScale + left.etaMinutes / waitScale
    const rightScore = right.priceCents / fareScale + right.etaMinutes / waitScale
    return leftScore - rightScore || left.priceCents - right.priceCents || left.operatorId.localeCompare(right.operatorId)
  })
  return ranked.map((quote, index) => ({
    ...quote,
    home: quote.home === true,
    operatorName: quote.operatorName,
    bestMatch: index === 0,
  }))
}
