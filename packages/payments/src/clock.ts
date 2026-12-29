export interface Clock {
  now(): Date
}

export function systemClock(): Clock {
  return { now: () => new Date() }
}

export interface TestClock extends Clock {
  set(at: Date | string): void
  advanceMs(ms: number): void
  advanceDays(days: number): void
}

export function createTestClock(start: Date | string): TestClock {
  let current = new Date(start)
  if (Number.isNaN(current.getTime())) {
    throw new Error('test clock start must be a valid date')
  }
  return {
    now: () => new Date(current.getTime()),
    set(at) {
      const next = new Date(at)
      if (Number.isNaN(next.getTime())) throw new Error('test clock set needs a valid date')
      current = next
    },
    advanceMs(ms) {
      if (!Number.isSafeInteger(ms)) throw new Error('advanceMs needs an integer')
      current = new Date(current.getTime() + ms)
    },
    advanceDays(days) {
      if (!Number.isFinite(days)) throw new Error('advanceDays needs a finite number')
      current = new Date(current.getTime() + days * 86_400_000)
    },
  }
}

export function addDays(at: Date, days: number): Date {
  if (!Number.isSafeInteger(days) || days < 0) {
    throw new Error('hold days must be a non-negative integer')
  }
  return new Date(at.getTime() + days * 86_400_000)
}
