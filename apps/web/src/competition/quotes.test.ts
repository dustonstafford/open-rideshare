import { describe, expect, it } from 'vitest'
import { currentLocationPlace, samplePlaces } from '../data/mock/places'
import { compareOperatorQuotes } from './quotes'

const balboa = samplePlaces.find((place) => place.id === 'balboa')!

describe('compare operator quotes', () => {
  it('returns signed in-range quotes sorted by Best Match, with fee shares', async () => {
    const quotes = await compareOperatorQuotes({ pickup: currentLocationPlace, dropoff: balboa })
    expect(quotes.length).toBeGreaterThan(1)
    expect(quotes[0]?.bestMatch).toBe(true)
    expect(quotes.some((quote) => quote.cheapest)).toBe(true)
    expect(quotes.some((quote) => quote.fastest)).toBe(true)
    expect(quotes.find((quote) => quote.cheapest)?.operatorId).toBe('harbor-coop')
    expect(quotes.some((quote) => quote.home)).toBe(true)
    expect(quotes.every((quote) => quote.priceCents === quote.driverShareCents + quote.operatorFeeCents)).toBe(true)
    expect(quotes.every((quote) => quote.operatorFeeBps + quote.driverShareBps === 10_000)).toBe(true)
    expect(quotes.some((quote) => quote.operatorId === 'dune-la')).toBe(false)
    expect(quotes.map((quote) => quote.operatorName)).toEqual(
      expect.arrayContaining(['Open Rideshare', 'Harbor Co-op', 'Mesa Local']),
    )
    expect(quotes.every((quote) => quote.handoffUrl.startsWith('https://'))).toBe(true)
  })
})
