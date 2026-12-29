import type { LngLat } from '../domain/geo'

export interface PresenceUploader {
  (point: LngLat): void
  start: () => void
  stop: () => void
}

/** Uploads at most once per interval. The latest point wins. stop() drops a pending write. */
export function createPresenceUploader(
  upload: (point: LngLat) => void,
  minIntervalMs = 5000,
  now: () => number = () => Date.now(),
): PresenceUploader {
  let lastAt = 0
  let sent = false
  let active = true
  let pending: LngLat | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const clearTimer = () => {
    if (!timer) return
    clearTimeout(timer)
    timer = null
  }

  const flush = () => {
    timer = null
    if (!active || !pending) return
    const point = pending
    pending = null
    lastAt = now()
    sent = true
    upload(point)
  }

  const send = ((point: LngLat) => {
    if (!active) return
    const elapsed = now() - lastAt
    if (!sent || elapsed >= minIntervalMs) {
      pending = null
      clearTimer()
      lastAt = now()
      sent = true
      upload(point)
      return
    }
    pending = point
    if (!timer) timer = setTimeout(flush, minIntervalMs - elapsed)
  }) as PresenceUploader

  send.start = () => {
    active = true
  }

  send.stop = () => {
    active = false
    pending = null
    clearTimer()
  }

  return send
}

/** Heartbeat interval. Presence stays fresh for longer than this. */
export const PRESENCE_HEARTBEAT_MS = 30_000

/** Default `presence_fresh_seconds`. Must stay longer than the heartbeat. */
export const PRESENCE_FRESH_SECONDS = 90

/** Re-sends the latest point while tracking, including when the driver is parked. */
export function startPresenceHeartbeat(
  readLatest: () => LngLat | null,
  send: (point: LngLat) => void,
  intervalMs = PRESENCE_HEARTBEAT_MS,
): () => void {
  const id = setInterval(() => {
    const point = readLatest()
    if (point) send(point)
  }, intervalMs)
  return () => clearInterval(id)
}
