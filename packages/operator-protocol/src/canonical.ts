/** Stable JSON for signatures. Object keys are sorted. Undefined values are omitted. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value))
}

function sortValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(sortValue)
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
  const sorted: Record<string, unknown> = {}
  for (const [key, item] of entries) sorted[key] = sortValue(item)
  return sorted
}

export function unsignedPayload<T extends { signature?: string }>(value: T): Omit<T, 'signature'> {
  const { signature: _signature, ...rest } = value
  return rest
}
