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

  constructor(
    private readonly capacity = 30,
    private readonly perSecond = 0.5,
  ) {}

  take(key: string, nowMs: number): RateLimitResult {
    let bucket = this.buckets.get(key)
    if (!bucket) {
      bucket = new TokenBucket(this.capacity, this.perSecond, nowMs)
      this.buckets.set(key, bucket)
    }
    return bucket.take(nowMs)
  }
}
