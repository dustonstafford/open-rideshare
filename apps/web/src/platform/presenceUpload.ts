import type { LngLat } from '../domain/geo'

/** Uploads at most once per interval. The latest point wins. */
export function createPresenceUploader(
  upload: (point: LngLat) => void,
  minIntervalMs = 5000,
  now: () => number = () => Date.now(),
): (point: LngLat) => void {
  let lastAt = 0
  let sent = false
  let pending: LngLat | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const flush = () => {
    timer = null
    if (!pending) return
    const point = pending
    pending = null
    lastAt = now()
    sent = true
    upload(point)
  }

  return (point: LngLat) => {
    const elapsed = now() - lastAt
    if (!sent || elapsed >= minIntervalMs) {
      pending = null
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      lastAt = now()
      sent = true
      upload(point)
      return
    }
    pending = point
    if (!timer) timer = setTimeout(flush, minIntervalMs - elapsed)
  }
}
