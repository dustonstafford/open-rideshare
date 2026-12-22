import { createHmac, timingSafeEqual } from 'node:crypto'
import { FleetGatewayError } from './errors.js'

export const WEBHOOK_TOLERANCE_SECONDS = 300

export interface WebhookDelivery {
  url: string
  headers: Record<string, string>
  body: string
}

export interface WebhookTransport {
  deliver(delivery: WebhookDelivery): void
}

/** Keeps deliveries in memory. Tests read them. The default gateway transport. */
export class RecordingTransport implements WebhookTransport {
  readonly deliveries: WebhookDelivery[] = []

  deliver(delivery: WebhookDelivery): void {
    this.deliveries.push(delivery)
  }
}

export interface SignedWebhook {
  eventId: string
  timestamp: number
  body: string
  signature: string
}

/** `timestamp.eventId.body`, HMAC-SHA256, hex. */
export function signWebhook(input: { secret: string; timestamp: number; eventId: string; body: string }): string {
  const payload = `${input.timestamp}.${input.eventId}.${input.body}`
  return createHmac('sha256', input.secret).update(payload).digest('hex')
}

export function webhookHeaders(input: { timestamp: number; eventId: string; signature: string }): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-open-rideshare-timestamp': String(input.timestamp),
    'x-open-rideshare-event-id': input.eventId,
    'x-open-rideshare-signature': `v1=${input.signature}`,
  }
}

/**
 * Remembers event ids so a signed delivery cannot be accepted twice.
 * Callers should keep an id for at least twice the timestamp window: a
 * timestamp may be that far in the future on the first delivery and that
 * far in the past on a replay.
 */
export class ReplayCache {
  private readonly seen = new Map<string, number>()

  /** Returns true when this event id is new. */
  remember(eventId: string, nowMs: number, ttlMs: number): boolean {
    this.sweep(nowMs)
    if (!eventId) return false
    if (this.seen.has(eventId)) return false
    this.seen.set(eventId, nowMs + ttlMs)
    return true
  }

  private sweep(nowMs: number): void {
    for (const [id, expires] of this.seen) {
      if (expires <= nowMs) this.seen.delete(id)
    }
  }
}

export function verifyWebhook(input: {
  secret: string
  timestampHeader: string | undefined
  eventId: string | undefined
  signatureHeader: string | undefined
  body: string
  now: Date
  toleranceSeconds?: number
  replay: ReplayCache
}): SignedWebhook {
  const tolerance = input.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS
  const timestamp = parseWebhookTimestamp(input.timestampHeader)
  const skew = Math.abs(Math.floor(input.now.getTime() / 1000) - timestamp)
  if (skew >= tolerance) {
    throw new FleetGatewayError('WEBHOOK_TIMESTAMP', 'Webhook timestamp is outside the allowed window.', 401)
  }
  const eventId = input.eventId?.trim() ?? ''
  if (!eventId) throw new FleetGatewayError('WEBHOOK_REPLAY', 'Webhook event id is missing.', 401)
  const presented = parseWebhookSignature(input.signatureHeader)
  const expected = signWebhook({ secret: input.secret, timestamp, eventId, body: input.body })
  const left = Buffer.from(expected, 'hex')
  const right = Buffer.from(presented, 'hex')
  if (left.length !== 32 || right.length !== 32 || !timingSafeEqual(left, right)) {
    throw new FleetGatewayError('WEBHOOK_SIGNATURE', 'Webhook signature does not match.', 401)
  }
  // Span is almost two windows: one before the timestamp and one after it.
  const replayTtlMs = (tolerance * 2 + 1) * 1000
  if (!input.replay.remember(eventId, input.now.getTime(), replayTtlMs)) {
    throw new FleetGatewayError('WEBHOOK_REPLAY', 'Webhook event id was already used.', 401)
  }
  return { eventId, timestamp, body: input.body, signature: expected }
}

/**
 * Verify against the current signing secret and any previous secret still
 * inside the 24-hour rotation window. The first match wins.
 */
export function verifyWebhookSecrets(input: {
  secrets: readonly string[]
  timestampHeader: string | undefined
  eventId: string | undefined
  signatureHeader: string | undefined
  body: string
  now: Date
  toleranceSeconds?: number
  replay: ReplayCache
}): SignedWebhook {
  let lastError: unknown
  for (const secret of input.secrets) {
    try {
      return verifyWebhook({ ...input, secret })
    } catch (error) {
      lastError = error
      if (error instanceof FleetGatewayError && error.code === 'WEBHOOK_REPLAY') throw error
      if (error instanceof FleetGatewayError && error.code === 'WEBHOOK_TIMESTAMP') throw error
    }
  }
  if (lastError instanceof Error) throw lastError
  throw new FleetGatewayError('WEBHOOK_SIGNATURE', 'Webhook signature does not match.', 401)
}

function parseWebhookTimestamp(header: string | undefined): number {
  if (!header || !/^[0-9]+$/.test(header)) {
    throw new FleetGatewayError('WEBHOOK_TIMESTAMP', 'Webhook timestamp is missing.', 401)
  }
  const timestamp = Number(header)
  if (!Number.isSafeInteger(timestamp)) {
    throw new FleetGatewayError('WEBHOOK_TIMESTAMP', 'Webhook timestamp is missing.', 401)
  }
  return timestamp
}

function parseWebhookSignature(header: string | undefined): string {
  if (!header?.startsWith('v1=')) return ''
  const presented = header.slice(3)
  if (!/^[0-9a-fA-F]{64}$/.test(presented)) return ''
  return presented.toLowerCase()
}
