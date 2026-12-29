/** In-memory cache and a small gap between public map calls. */

interface CacheEntry {
  expires: number
  value: unknown
}

const store = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<unknown>>()
let chain: Promise<void> = Promise.resolve()
let lastAt = 0

export function cacheKey(parts: Array<string | number | undefined>): string {
  return parts.map((part) => String(part ?? '')).join('|')
}

export function readCache<T>(key: string, now = Date.now()): T | undefined {
  const hit = store.get(key)
  if (!hit) return undefined
  if (hit.expires <= now) {
    store.delete(key)
    return undefined
  }
  return hit.value as T
}

export function writeCache(key: string, value: unknown, ttlMs: number, now = Date.now()): void {
  store.set(key, { value, expires: now + ttlMs })
}

export function clearMapsCache(): void {
  store.clear()
  inflight.clear()
  chain = Promise.resolve()
  lastAt = 0
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = readCache<T>(key)
  if (hit !== undefined) return hit
  const pending = inflight.get(key)
  if (pending) return pending as Promise<T>
  const next = load()
    .then((value) => {
      writeCache(key, value, ttlMs)
      return value
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, next)
  return next
}

/** Keep public demo traffic near one request at a time, with a short gap. */
export function throttlePublicMaps<T>(enabled: boolean, gapMs: number, work: () => Promise<T>): Promise<T> {
  if (!enabled) return work()
  const run = chain.then(async () => {
    const wait = Math.max(0, gapMs - (Date.now() - lastAt))
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    try {
      return await work()
    } finally {
      lastAt = Date.now()
    }
  })
  chain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}
