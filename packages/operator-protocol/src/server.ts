import { parseDiscovery, operatorInRange, type DirectoryDocument, type OperatorDiscovery } from './discovery.js'
import { ProtocolError } from './errors.js'
import { estimatePublicFare, type PublishedRates } from './estimate.js'
import { RateLimiter } from './rate-limit.js'
import { signDocument, verifyDocument } from './sign.js'
import { buildQuote, parseQuote, type PublicQuote } from './quote.js'
import { parseQuoteQuery, parseQuoteRequest, type QuoteRequest } from './validate.js'
import { DIRECTORY_PATH, DISCOVERY_PATH, PROTOCOL_NAME, PROTOCOL_VERSION, QUOTE_PATH, WELL_KNOWN_PATH } from './version.js'

export interface OperatorServerConfig {
  discovery: Omit<OperatorDiscovery, 'signature'>
  privateKeyPkcs8: string
  rates: PublishedRates
  peers?: DirectoryDocument['operators']
  now?: () => Date
  quoteTtlSeconds?: number
}

export interface HttpResult {
  status: number
  headers: Record<string, string>
  body: unknown
}

export class OperatorProtocolServer {
  private readonly limiter = new RateLimiter()
  private serial = 1

  constructor(private readonly config: OperatorServerConfig) {}

  async handle(input: {
    method: string
    path: string
    query?: string
    body?: unknown
    ip?: string
    nowMs?: number
  }): Promise<HttpResult> {
    const method = input.method.toUpperCase()
    const path = input.path.split('?')[0] ?? '/'
    const nowMs = input.nowMs ?? Date.now()
    const limited = this.limiter.take(input.ip ?? 'anonymous', nowMs)
    const headers = {
      'content-type': 'application/json',
      'x-ratelimit-limit': String(limited.limit),
      'x-ratelimit-remaining': String(limited.remaining),
      'access-control-allow-origin': '*',
    }
    if (!limited.allowed) {
      return {
        status: 429,
        headers: { ...headers, 'retry-after': String(limited.retryAfterSeconds) },
        body: { error: 'rate_limited', message: 'Too many public quote requests' },
      }
    }
    try {
      if (method === 'OPTIONS') return { status: 204, headers, body: null }
      if (method !== 'GET') throw new ProtocolError('METHOD', 'Public quote routes accept GET only', 405)
      if (path === DISCOVERY_PATH || path === WELL_KNOWN_PATH) {
        return { status: 200, headers, body: await this.discoveryDocument() }
      }
      if (path === DIRECTORY_PATH) {
        return { status: 200, headers, body: await this.directoryDocument() }
      }
      if (path === QUOTE_PATH) {
        const request = input.query != null ? parseQuoteQuery(input.query) : parseQuoteRequest(input.body ?? {})
        return { status: 200, headers, body: await this.quote(request) }
      }
      throw new ProtocolError('NOT_FOUND', 'Unknown public route', 404)
    } catch (error) {
      if (error instanceof ProtocolError) {
        return { status: error.status, headers, body: { error: error.code, message: error.message } }
      }
      return { status: 500, headers, body: { error: 'SERVER', message: 'The quote failed' } }
    }
  }

  async discoveryDocument(): Promise<OperatorDiscovery> {
    const signed = await signDocument({ ...this.config.discovery }, this.config.privateKeyPkcs8)
    return parseDiscovery(signed)
  }

  async directoryDocument(): Promise<DirectoryDocument> {
    const self = this.config.discovery
    const operators = [
      {
        operatorId: self.operatorId,
        name: self.name,
        region: self.region,
        discoveryUrl: self.quoteUrl.replace(/\/v1\/public\/quote$/, DISCOVERY_PATH),
        appUrl: self.appUrl,
      },
      ...(this.config.peers ?? []),
    ]
    const unsigned = {
      protocol: PROTOCOL_NAME,
      version: PROTOCOL_VERSION,
      directoryFeeCents: 0 as const,
      operators,
    }
    return signDocument(unsigned, this.config.privateKeyPkcs8) as Promise<DirectoryDocument>
  }

  async quote(request: QuoteRequest): Promise<PublicQuote> {
    const discovery = this.config.discovery
    if (request.region !== 'none' && request.region !== discovery.region) {
      throw new ProtocolError('OUT_OF_REGION', 'This operator does not serve that region', 404)
    }
    if (!operatorInRange({ ...discovery, signature: '' }, request.pickup)) {
      throw new ProtocolError('OUT_OF_RANGE', 'This pickup is outside the operator service area', 404)
    }
    const fare = estimatePublicFare({
      pickup: request.pickup,
      dropoff: request.dropoff,
      rates: this.config.rates,
      fees: discovery.fees,
    })
    const now = this.config.now?.() ?? new Date()
    const ttl = this.config.quoteTtlSeconds ?? 60
    const quoteId = `${discovery.operatorId}-${this.serial}`
    this.serial += 1
    const unsigned = buildQuote({
      operatorId: discovery.operatorId,
      quoteId,
      expiresAt: new Date(now.getTime() + ttl * 1000).toISOString(),
      etaMinutes: fare.etaMinutes,
      rating: discovery.rating,
      reviewCount: discovery.reviewCount,
      driverShareCents: fare.driverShareCents,
      operatorFeeCents: fare.operatorFeeCents,
      pickup: request.pickup,
      dropoff: request.dropoff,
    })
    const signed = await signDocument(unsigned, this.config.privateKeyPkcs8)
    const parsed = parseQuote(signed)
    const ok = await verifyDocument(parsed, discovery.signingPublicKey)
    if (!ok) throw new ProtocolError('SIGN', 'The operator could not sign the quote', 500)
    return parsed
  }
}
