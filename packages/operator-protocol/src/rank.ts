import type { PublicQuote } from './quote.js'

export type CompareSort = 'best' | 'cheapest' | 'fastest'

/**
 * Compare Best Match prices one minute of ETA at 25 cents.
 * The rate is the same for every operator. It is not a published fare.
 */
export const BEST_MATCH_TIME_VALUE_CENTS_PER_MINUTE = 25

/**
 * Only the first 15 minutes of ETA add time cost.
 * A longer wait cannot buy more ranking advantage than this cap.
 */
export const BEST_MATCH_ETA_CAP_MINUTES = 15

/** Scores within 3% of the best score are a near-tie. */
export const BEST_MATCH_NEAR_TIE_RATIO = 0.03

export interface RankedQuote extends PublicQuote {
  home: boolean
  bestMatch: boolean
  cheapest: boolean
  fastest: boolean
  operatorName: string
  handoffUrl: string
}

export type RankableQuote = PublicQuote & {
  home?: boolean
  operatorName: string
  handoffUrl: string
}

/** Lower is better. Price plus a capped, operator-independent time cost. */
export function bestMatchScore(quote: Pick<PublicQuote, 'priceCents' | 'etaMinutes'>): number {
  const eta = Math.min(Math.max(0, quote.etaMinutes), BEST_MATCH_ETA_CAP_MINUTES)
  return quote.priceCents + eta * BEST_MATCH_TIME_VALUE_CENTS_PER_MINUTE
}

function ratingValue(rating: number | null): number {
  return rating == null ? -1 : rating
}

function byId(left: RankableQuote, right: RankableQuote): number {
  return left.operatorId.localeCompare(right.operatorId)
}

function compareCheapest(left: RankableQuote, right: RankableQuote): number {
  return (
    left.priceCents - right.priceCents ||
    left.etaMinutes - right.etaMinutes ||
    left.operatorFeeCents - right.operatorFeeCents ||
    ratingValue(right.rating) - ratingValue(left.rating) ||
    byId(left, right)
  )
}

function compareFastest(left: RankableQuote, right: RankableQuote): number {
  return (
    left.etaMinutes - right.etaMinutes ||
    left.priceCents - right.priceCents ||
    left.operatorFeeCents - right.operatorFeeCents ||
    ratingValue(right.rating) - ratingValue(left.rating) ||
    byId(left, right)
  )
}

function compareBestRemainder(left: RankableQuote, right: RankableQuote): number {
  return (
    bestMatchScore(left) - bestMatchScore(right) ||
    left.operatorFeeCents - right.operatorFeeCents ||
    ratingValue(right.rating) - ratingValue(left.rating) ||
    left.priceCents - right.priceCents ||
    byId(left, right)
  )
}

function compareNearTie(left: RankableQuote, right: RankableQuote): number {
  return (
    left.operatorFeeCents - right.operatorFeeCents ||
    bestMatchScore(left) - bestMatchScore(right) ||
    ratingValue(right.rating) - ratingValue(left.rating) ||
    left.priceCents - right.priceCents ||
    byId(left, right)
  )
}

/**
 * Rank public quotes for Compare operators.
 * Best Match uses price and a capped time value. A near-tie goes to the lower operator fee.
 * Cheapest and Fastest use price and ETA. Rating is only a later tie-break.
 * Home status and operator identity do not change the order, except a stable id tie-break.
 */
export function rankQuotes(quotes: RankableQuote[], sort: CompareSort = 'best'): RankedQuote[] {
  const available = quotes.filter((quote) => quote.available)
  if (available.length === 0) return []

  const lowestPrice = Math.min(...available.map((quote) => quote.priceCents))
  const shortestEta = Math.min(...available.map((quote) => quote.etaMinutes))
  const bestScore = Math.min(...available.map((quote) => bestMatchScore(quote)))
  const nearLimit = bestScore * (1 + BEST_MATCH_NEAR_TIE_RATIO)

  const bestOrder = [...available].sort((left, right) => {
    const leftNear = bestMatchScore(left) <= nearLimit
    const rightNear = bestMatchScore(right) <= nearLimit
    if (leftNear && rightNear) return compareNearTie(left, right)
    if (leftNear !== rightNear) return leftNear ? -1 : 1
    return compareBestRemainder(left, right)
  })
  const bestId = bestOrder[0]?.operatorId

  const ordered =
    sort === 'cheapest'
      ? [...available].sort(compareCheapest)
      : sort === 'fastest'
        ? [...available].sort(compareFastest)
        : bestOrder

  return ordered.map((quote) => ({
    ...quote,
    home: quote.home === true,
    operatorName: quote.operatorName,
    handoffUrl: quote.handoffUrl,
    bestMatch: quote.operatorId === bestId,
    cheapest: quote.priceCents === lowestPrice,
    fastest: quote.etaMinutes === shortestEta,
  }))
}
