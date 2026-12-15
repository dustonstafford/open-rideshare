import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { FleetGatewayError } from './errors.js'

/** SHA-256 hex of the API-key secret. The raw secret is never stored. */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}

export function secretsMatch(storedHash: string, presentedSecret: string): boolean {
  const left = Buffer.from(storedHash, 'hex')
  const right = Buffer.from(hashSecret(presentedSecret), 'hex')
  if (left.length === 0 || left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export interface IssuedApiKey {
  keyId: string
  /** Returned once. Only `secretHash` is kept. */
  token: string
  secretHash: string
}

/**
 * Token shape: `orsk.<keyId>.<secret>`.
 * The key id is a lookup handle. The secret is the credential.
 */
export function issueApiKey(): IssuedApiKey {
  const keyId = randomBytes(8).toString('hex')
  const secret = randomBytes(32).toString('base64url')
  return {
    keyId,
    token: `orsk.${keyId}.${secret}`,
    secretHash: hashSecret(secret),
  }
}

export function parseApiToken(header: string | undefined): { keyId: string; secret: string } {
  if (!header) throw new FleetGatewayError('UNAUTHORIZED', 'Missing API key.', 401)
  const match = /^Bearer\s+orsk\.([0-9a-f]{16})\.([A-Za-z0-9_-]{20,})$/i.exec(header.trim())
  if (!match || !match[1] || !match[2]) {
    throw new FleetGatewayError('UNAUTHORIZED', 'API key is not valid.', 401)
  }
  return { keyId: match[1].toLowerCase(), secret: match[2] }
}

export function issueWebhookSecret(): string {
  return `whsec_${randomBytes(32).toString('base64url')}`
}
