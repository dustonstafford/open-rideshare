import { createHmac, timingSafeEqual } from 'node:crypto'
import { PaymentsError } from './errors.js'
import type { WebhookEvent } from './provider.js'

const DEFAULT_TOLERANCE_SECONDS = 300

export function signWebhookPayload(secret: string, rawBody: string, timestamp: number): string {
  const digest = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
  return `t=${timestamp},v1=${digest}`
}

export function parseStripeSignatureHeader(header: string): { timestamp: number; signatures: string[] } {
  const parts = header.split(',').map((part) => part.trim())
  let timestamp = Number.NaN
  const signatures: string[] = []
  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const key = part.slice(0, eq)
    const value = part.slice(eq + 1)
    if (key === 't') {
      if (!/^\d+$/.test(value)) {
        throw new PaymentsError('BAD_SIGNATURE', 'webhook timestamp must be decimal digits')
      }
      timestamp = Number(value)
    }
    if (key === 'v1') signatures.push(value)
  }
  if (!Number.isSafeInteger(timestamp) || signatures.length === 0) {
    throw new PaymentsError('BAD_SIGNATURE', 'webhook signature header is missing a timestamp or v1 digest')
  }
  return { timestamp, signatures }
}

function safeEqualHex(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8')
  const b = Buffer.from(right, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function verifySignedWebhook(input: {
  secret: string
  rawBody: string
  signatureHeader: string | null
  nowSeconds: number
  toleranceSeconds?: number
}): { timestamp: number } {
  if (!input.secret) throw new PaymentsError('BAD_SIGNATURE', 'webhook secret is required to verify a signature')
  if (!input.signatureHeader) throw new PaymentsError('BAD_SIGNATURE', 'webhook signature header is missing')
  const { timestamp, signatures } = parseStripeSignatureHeader(input.signatureHeader)
  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS
  if (Math.abs(input.nowSeconds - timestamp) > tolerance) {
    throw new PaymentsError('STALE_WEBHOOK', 'webhook timestamp is outside the replay window')
  }
  const expected = createHmac('sha256', input.secret).update(`${timestamp}.${input.rawBody}`).digest('hex')
  if (!signatures.some((signature) => safeEqualHex(signature, expected))) {
    throw new PaymentsError('BAD_SIGNATURE', 'webhook signature does not match')
  }
  return { timestamp }
}

/** Remembers event ids so a replay of a signed event is ignored. */
export class ReplayGuard {
  private readonly seen = new Map<string, number>()

  accept(eventId: string, nowSeconds: number, ttlSeconds = 86_400): boolean {
    this.sweep(nowSeconds, ttlSeconds)
    if (this.seen.has(eventId)) return false
    this.seen.set(eventId, nowSeconds)
    return true
  }

  private sweep(nowSeconds: number, ttlSeconds: number): void {
    for (const [id, at] of this.seen) {
      if (nowSeconds - at > ttlSeconds) this.seen.delete(id)
    }
  }
}

export function parseEventBody(rawBody: string): WebhookEvent {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody) as unknown
  } catch {
    throw new PaymentsError('BAD_WEBHOOK', 'webhook body is not JSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new PaymentsError('BAD_WEBHOOK', 'webhook body must be an object')
  }
  const body = parsed as { id?: unknown; type?: unknown; created?: unknown; livemode?: unknown }
  if (typeof body.id !== 'string' || typeof body.type !== 'string') {
    throw new PaymentsError('BAD_WEBHOOK', 'webhook body needs id and type')
  }
  if (body.livemode === true) {
    throw new PaymentsError('LIVE_EVENT', 'livemode webhook events are refused')
  }
  const created = typeof body.created === 'number' ? body.created : Math.floor(Date.now() / 1000)
  return { id: body.id, type: body.type, created, payload: parsed }
}

export const HANDLED_WEBHOOK_TYPES = [
  'payment_intent.succeeded',
  'payment_intent.payment_failed',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.closed',
  'payout.paid',
  'payout.failed',
  'account.updated',
] as const
