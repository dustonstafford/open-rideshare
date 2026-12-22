import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { FleetGatewayError } from './errors.js'
import { hashBody, IdempotencyStore, requireIdempotencyKey } from './idempotency.js'
import { InMemoryFleetGateway, type RegisterVehicleInput } from './memory.js'
import { DEFAULT_RATE_LIMITS, RateLimiter, type RateLimitClass, type RateLimitConfig } from './rate-limit.js'
import type { ClaimKind, FleetRateInput, LngLat, TripStatusPush } from './types.js'

export interface HttpRequest {
  method: string
  path: string
  headers: Record<string, string | undefined>
  body?: unknown
}

export interface HttpResponse {
  status: number
  headers: Record<string, string>
  body: unknown
}

/**
 * REST adapter over {@link InMemoryFleetGateway}.
 * Operator approval stays on the gateway object. This surface is the fleet API key.
 */
export class FleetHttpServer {
  private readonly limiter: RateLimiter
  private readonly idempotency = new IdempotencyStore()

  constructor(
    private readonly gateway: InMemoryFleetGateway,
    rateLimits: RateLimitConfig = DEFAULT_RATE_LIMITS,
  ) {
    this.limiter = new RateLimiter(rateLimits)
  }

  handle(request: HttpRequest): HttpResponse {
    const method = request.method.toUpperCase()
    const path = request.path.split('?')[0] ?? '/'
    const headers = lowerHeaders(request.headers)
    let fleetId: string
    try {
      fleetId = this.gateway.authenticate(headers.authorization)
    } catch (error) {
      const limited = this.limiter.take('anonymous', 'anonymous', Date.now())
      if (!limited.allowed) return rateLimited(limited.retryAfterSeconds, limited.limit)
      return fromError(error)
    }
    const kind = rateClass(method, path)
    const limited = this.limiter.take(fleetId, kind, Date.now())
    if (!limited.allowed) return rateLimited(limited.retryAfterSeconds, limited.limit)

    const mutating = method === 'POST' || method === 'PUT' || method === 'PATCH'
    let scope = ''
    let bodyHash = ''
    if (mutating) {
      try {
        const key = requireIdempotencyKey(headers['idempotency-key'])
        bodyHash = hashBody(request.body ?? null)
        scope = `${fleetId}\n${method}\n${path}\n${key}`
        const replay = this.idempotency.begin(scope, bodyHash)
        if (replay) {
          return { status: replay.status, headers: { 'idempotent-replay': 'true' }, body: replay.body }
        }
      } catch (error) {
        return fromError(error)
      }
    }

    let response: HttpResponse
    try {
      response = this.dispatch(fleetId, method, path, request.body)
    } catch (error) {
      response = fromError(error)
    }
    if (mutating && response.status !== 429) this.idempotency.commit(scope, bodyHash, response.status, response.body)
    response.headers['x-ratelimit-limit'] = String(limited.limit)
    response.headers['x-ratelimit-remaining'] = String(limited.remaining)
    return response
  }

  private dispatch(fleetId: string, method: string, path: string, body: unknown): HttpResponse {
    const parts = path.split('/').filter(Boolean)
    if (parts[0] !== 'v1') return json(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } })
    if (method === 'GET' && parts.length === 2 && parts[1] === 'vehicles') {
      return json(200, { vehicles: this.gateway.listVehicles(fleetId) })
    }
    if (method === 'POST' && parts.length === 2 && parts[1] === 'vehicles') {
      return json(201, { vehicle: this.gateway.registerVehicle(fleetId, vehicleInput(body)) })
    }
    if (parts[1] === 'vehicles' && parts[2] && parts.length === 3 && method === 'PATCH') {
      return json(200, { vehicle: this.gateway.updateVehicle(fleetId, parts[2], vehicleInput(body)) })
    }
    if (parts[1] === 'vehicles' && parts[2] && parts[3] === 'rates' && parts.length === 4 && method === 'PUT') {
      return json(200, { vehicle: this.gateway.setRates(fleetId, parts[2], ratesInput(body)) })
    }
    if (parts[1] === 'vehicles' && parts[2] && parts[3] === 'availability' && parts.length === 4 && method === 'POST') {
      const online = objectBody(body).online
      if (typeof online !== 'boolean') throw new FleetGatewayError('BAD_INPUT', 'online must be true or false.')
      return json(200, { vehicle: this.gateway.setAvailability(fleetId, parts[2], online) })
    }
    if (parts[1] === 'vehicles' && parts[2] && parts[3] === 'location' && parts.length === 4 && method === 'POST') {
      return json(200, { vehicle: this.gateway.postLocation(fleetId, parts[2], pointInput(body)) })
    }
    if (method === 'PUT' && parts[1] === 'webhook' && parts.length === 2) {
      const url = objectBody(body).url
      if (typeof url !== 'string') throw new FleetGatewayError('BAD_WEBHOOK', 'Webhook url is required.')
      return json(200, { fleet: this.gateway.setWebhook(fleetId, url) })
    }
    if (method === 'GET' && parts[1] === 'reposition-recommendations' && parts.length === 2) {
      return json(200, this.gateway.listRepositionRecommendations(fleetId))
    }
    if (parts[1] === 'vehicles' && parts[2] && parts[3] === 'reposition' && parts.length === 4 && method === 'POST') {
      const record = objectBody(body)
      const zoneId = record.zoneId
      if (typeof zoneId !== 'string') throw new FleetGatewayError('BAD_INPUT', 'zoneId is required.')
      const eta = record.etaSeconds
      if (eta !== undefined && eta !== null && (typeof eta !== 'number' || !Number.isSafeInteger(eta) || eta < 0)) {
        throw new FleetGatewayError('BAD_INPUT', 'etaSeconds must be a non-negative integer.')
      }
      return json(200, {
        vehicle: this.gateway.acceptRepositionRecommendation(
          fleetId,
          parts[2],
          zoneId,
          eta === undefined ? null : (eta as number | null),
        ),
      })
    }
    if (
      parts[1] === 'vehicles' &&
      parts[2] &&
      parts[3] === 'reposition' &&
      parts[4] === 'dismiss' &&
      parts.length === 5 &&
      method === 'POST'
    ) {
      const zoneId = objectBody(body).zoneId
      if (typeof zoneId !== 'string') throw new FleetGatewayError('BAD_INPUT', 'zoneId is required.')
      return json(200, { vehicle: this.gateway.dismissRepositionRecommendation(fleetId, parts[2], zoneId) })
    }
    if (method === 'GET' && parts[1] === 'offers' && parts.length === 2) {
      return json(200, { offers: this.gateway.listOffers(fleetId, 'open') })
    }
    if (parts[1] === 'offers' && parts[2] && parts[3] === 'accept' && parts.length === 4 && method === 'POST') {
      return json(200, this.gateway.acceptOffer(fleetId, parts[2]))
    }
    if (parts[1] === 'offers' && parts[2] && parts[3] === 'decline' && parts.length === 4 && method === 'POST') {
      return json(200, { offer: this.gateway.declineOffer(fleetId, parts[2]) })
    }
    if (parts[1] === 'trips' && parts[2] && parts[3] === 'status' && parts.length === 4 && method === 'POST') {
      const record = objectBody(body)
      return json(200, {
        trip: this.gateway.pushStatus(fleetId, parts[2], statusInput(record.status), optionalNote(record.note)),
      })
    }
    if (parts[1] === 'trips' && parts[2] && parts[3] === 'claims' && parts.length === 4 && method === 'POST') {
      return json(201, { claim: this.gateway.reportClaim(fleetId, parts[2], claimInput(body)) })
    }
    if (
      parts[1] === 'support' &&
      parts[2] === 'threads' &&
      parts[3] &&
      parts[4] === 'messages' &&
      parts.length === 5 &&
      method === 'POST'
    ) {
      const text = objectBody(body).body
      if (typeof text !== 'string') throw new FleetGatewayError('BAD_INPUT', 'Message is required.')
      return json(201, { message: this.gateway.replySupport(fleetId, parts[3], text) })
    }
    return json(404, { error: { code: 'NOT_FOUND', message: 'Not found.' } })
  }
}

export function listen(gateway: InMemoryFleetGateway, rateLimits?: RateLimitConfig): Promise<{
  url: string
  close: () => Promise<void>
}> {
  const http = new FleetHttpServer(gateway, rateLimits)
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    let size = 0
    let rejected = false
    req.on('data', (chunk: Buffer) => {
      if (rejected) return
      size += chunk.length
      if (size > 262_144) {
        rejected = true
        const payload = JSON.stringify({ error: { code: 'BODY_TOO_LARGE', message: 'Request body is too large.' } })
        res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' })
        res.end(payload)
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (rejected) return
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: unknown
      if (raw.length > 0) {
        try {
          body = JSON.parse(raw) as unknown
        } catch {
          body = raw
        }
      }
      const headers: Record<string, string | undefined> = {}
      for (const [key, value] of Object.entries(req.headers)) {
        headers[key] = Array.isArray(value) ? value[0] : value
      }
      const response = http.handle({ method: req.method ?? 'GET', path: req.url ?? '/', headers, body })
      const payload = JSON.stringify(response.body)
      res.writeHead(response.status, { 'content-type': 'application/json; charset=utf-8', ...response.headers })
      res.end(payload)
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done, reject) => {
            server.close((error) => (error ? reject(error) : done()))
          }),
      })
    })
  })
}

function rateClass(method: string, path: string): RateLimitClass {
  if (path.endsWith('/location')) return 'location'
  if (method === 'GET') return 'read'
  return 'mutation'
}

function lowerHeaders(headers: Record<string, string | undefined>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(headers)) out[key.toLowerCase()] = value
  return out
}

function json(status: number, body: unknown): HttpResponse {
  return { status, headers: {}, body }
}

function rateLimited(retryAfterSeconds: number, limit: number): HttpResponse {
  return {
    status: 429,
    headers: { 'retry-after': String(retryAfterSeconds), 'x-ratelimit-limit': String(limit), 'x-ratelimit-remaining': '0' },
    body: { error: { code: 'RATE_LIMITED', message: 'Too many requests.' } },
  }
}

function fromError(error: unknown): HttpResponse {
  if (error instanceof FleetGatewayError) {
    return json(error.status, { error: { code: error.code, message: error.message } })
  }
  return json(500, { error: { code: 'INTERNAL', message: 'Something went wrong.' } })
}

function objectBody(body: unknown): Record<string, unknown> {
  if (typeof body === 'string') throw new FleetGatewayError('BAD_JSON', 'Request body must be JSON.')
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new FleetGatewayError('BAD_JSON', 'Request body must be a JSON object.')
  }
  return body as Record<string, unknown>
}

function vehicleInput(body: unknown): RegisterVehicleInput {
  const record = objectBody(body)
  return {
    name: stringField(record, 'name'),
    make: stringField(record, 'make'),
    model: stringField(record, 'model'),
    seats: numberField(record, 'seats'),
    wheelchairAccessible: record.wheelchairAccessible === true,
    petPolicy: petPolicyField(record.petPolicy),
    petFeeCents: record.petFeeCents === undefined ? 0 : numberField(record, 'petFeeCents'),
    cleaningCapCents: record.cleaningCapCents === undefined || record.cleaningCapCents === null
      ? null
      : numberField(record, 'cleaningCapCents'),
    serviceArea: record.serviceArea as RegisterVehicleInput['serviceArea'],
  }
}

function ratesInput(body: unknown): FleetRateInput {
  const record = objectBody(body)
  const minimum = record.minimumFareCents
  return {
    perMileMicrocents: numberField(record, 'perMileMicrocents'),
    perMinuteMicrocents: numberField(record, 'perMinuteMicrocents'),
    minimumFareCents: minimum === undefined || minimum === null ? null : numberField(record, 'minimumFareCents'),
    pickupGraceMinutes:
      record.pickupGraceMinutes === undefined ? undefined : numberField(record, 'pickupGraceMinutes'),
    maxExtraPickupWaitMinutes:
      record.maxExtraPickupWaitMinutes === undefined
        ? undefined
        : numberField(record, 'maxExtraPickupWaitMinutes'),
  }
}

function pointInput(body: unknown): LngLat {
  const record = objectBody(body)
  return { lng: numberField(record, 'lng'), lat: numberField(record, 'lat') }
}

function claimInput(body: unknown): { kind: ClaimKind; amountCents: number; note: string; photoCount: number } {
  const record = objectBody(body)
  const kind = record.kind
  if (kind !== 'cleaning' && kind !== 'damage') {
    throw new FleetGatewayError('BAD_INPUT', 'Claim kind must be cleaning or damage.')
  }
  return {
    kind,
    amountCents: numberField(record, 'amountCents'),
    note: stringField(record, 'note'),
    photoCount: numberField(record, 'photoCount'),
  }
}

function statusInput(value: unknown): TripStatusPush {
  const allowed: TripStatusPush[] = ['en_route', 'arrived', 'in_trip', 'completed', 'vehicle_fault', 'remote_assist']
  if (typeof value !== 'string' || !allowed.includes(value as TripStatusPush)) {
    throw new FleetGatewayError('BAD_STATUS', 'Trip status is not one of the known values.')
  }
  return value as TripStatusPush
}

function optionalNote(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new FleetGatewayError('BAD_INPUT', 'Note must be text.')
  return value
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string') throw new FleetGatewayError('BAD_INPUT', `${key} is required.`)
  return value
}

function numberField(record: Record<string, unknown>, key: string): number {
  const value = record[key]
  if (typeof value !== 'number') throw new FleetGatewayError('BAD_INPUT', `${key} must be a number.`)
  return value
}

function petPolicyField(value: unknown): 'no_pets' | 'pets_allowed' {
  if (value === 'no_pets' || value === 'pets_allowed') return value
  throw new FleetGatewayError('BAD_PET_POLICY', 'Pet policy must be no_pets or pets_allowed.')
}
