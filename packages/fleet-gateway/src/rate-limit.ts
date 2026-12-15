export interface RateLimitConfig {
  locationCapacity: number
  locationPerSecond: number
  mutationCapacity: number
  mutationPerSecond: number
  readCapacity: number
  readPerSecond: number
  anonymousCapacity: number
  anonymousPerSecond: number
}

/** Starting points for the reference gateway. An operator can pass different numbers. */
export const DEFAULT_RATE_LIMITS: RateLimitConfig = {
  locationCapacity: 20,
  locationPerSecond: 20,
  mutationCapacity: 30,
  mutationPerSecond: 1,
  readCapacity: 60,
  readPerSecond: 2,
  anonymousCapacity: 30,
  anonymousPerSecond: 0.5,
}

export type RateLimitClass = 'location' | 'mutation' | 'read' | 'anonymous'

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  retryAfterSeconds: number
}

export class TokenBucket {
  private tokens: number
  private updatedAtMs: number

  constructor(
    private readonly capacity: number,
    private readonly perSecond: number,
    nowMs: number,
  ) {
    this.tokens = capacity
    this.updatedAtMs = nowMs
  }

  take(nowMs: number, cost = 1): RateLimitResult {
    const elapsed = Math.max(0, nowMs - this.updatedAtMs) / 1000
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.perSecond)
    this.updatedAtMs = nowMs
    if (this.tokens < cost) {
      const wait = this.perSecond <= 0 ? 1 : Math.ceil((cost - this.tokens) / this.perSecond)
      return {
        allowed: false,
        limit: this.capacity,
        remaining: 0,
        retryAfterSeconds: Math.max(1, wait),
      }
    }
    this.tokens -= cost
    return {
      allowed: true,
      limit: this.capacity,
      remaining: Math.floor(this.tokens),
      retryAfterSeconds: 0,
    }
  }
}

export class RateLimiter {
  private readonly buckets = new Map<string, TokenBucket>()

  constructor(private readonly config: RateLimitConfig) {}

  take(bucketId: string, kind: RateLimitClass, nowMs: number): RateLimitResult {
    const key = `${kind}:${bucketId}`
    let bucket = this.buckets.get(key)
    if (!bucket) {
      const spec = this.spec(kind)
      bucket = new TokenBucket(spec.capacity, spec.perSecond, nowMs)
      this.buckets.set(key, bucket)
    }
    return bucket.take(nowMs)
  }

  private spec(kind: RateLimitClass): { capacity: number; perSecond: number } {
    if (kind === 'location') {
      return { capacity: this.config.locationCapacity, perSecond: this.config.locationPerSecond }
    }
    if (kind === 'mutation') {
      return { capacity: this.config.mutationCapacity, perSecond: this.config.mutationPerSecond }
    }
    if (kind === 'read') return { capacity: this.config.readCapacity, perSecond: this.config.readPerSecond }
    return { capacity: this.config.anonymousCapacity, perSecond: this.config.anonymousPerSecond }
  }
}
