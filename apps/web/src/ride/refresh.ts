import type { RideCandidate } from '../domain/match'

/** Keep listed rides in their previous order, then append newly arrived rides. */
export function keepFareOrder(previous: RideCandidate[], next: RideCandidate[]): RideCandidate[] {
  const remaining = new Map(next.map((option) => [option.id, option]))
  const kept: RideCandidate[] = []
  for (const option of previous) {
    const updated = remaining.get(option.id)
    if (!updated) continue
    kept.push(updated)
    remaining.delete(option.id)
  }
  return [...kept, ...remaining.values()]
}
