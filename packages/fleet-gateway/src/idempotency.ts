import { createHash } from 'node:crypto'
import { FleetGatewayError } from './errors.js'

export interface StoredResponse {
  bodyHash: string
  status: number
  body: unknown
}

/** Remembers the first response for a fleet, method, path, and idempotency key. */
export class IdempotencyStore {
  private readonly entries = new Map<string, StoredResponse>()

  begin(scope: string, bodyHash: string): StoredResponse | null {
    const existing = this.entries.get(scope)
    if (!existing) return null
    if (existing.bodyHash !== bodyHash) {
      throw new FleetGatewayError(
        'IDEMPOTENCY_CONFLICT',
        'This idempotency key was already used with a different request.',
        409,
      )
    }
    return existing
  }

  commit(scope: string, bodyHash: string, status: number, body: unknown): void {
    if (status === 429) return
    this.entries.set(scope, { bodyHash, status, body })
  }
}

export function hashBody(body: unknown): string {
  return createHash('sha256').update(stableJson(body)).digest('hex')
}

function stableJson(value: unknown): string {
  if (value === undefined) return 'null'
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(',')}]`
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`
}

export function requireIdempotencyKey(header: string | undefined): string {
  const key = header?.trim() ?? ''
  if (key.length < 8 || key.length > 200) {
    throw new FleetGatewayError('IDEMPOTENCY_KEY', 'Idempotency-Key is required on this request.', 400)
  }
  return key
}
