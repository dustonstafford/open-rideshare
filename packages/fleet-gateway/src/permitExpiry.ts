function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function dateParts(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return null
  }
  return { year, month, day }
}

function compareDates(
  left: { year: number; month: number; day: number },
  right: { year: number; month: number; day: number },
): number {
  if (left.year !== right.year) return left.year - right.year
  if (left.month !== right.month) return left.month - right.month
  return left.day - right.day
}

/** UTC calendar date of `now`, as `YYYY-MM-DD`. */
export function utcDateString(now: Date): string {
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`
}

/**
 * The latest review date an operator may enter: the same month and day one
 * year later, or the last day of February when the next year has no 29th.
 */
export function oneYearOut(now: Date): string {
  const year = now.getUTCFullYear() + 1
  const month = now.getUTCMonth()
  const day = now.getUTCDate()
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return `${year}-${pad(month + 1)}-${pad(Math.min(day, last))}`
}

/**
 * Null when `reviewOn` is a calendar date from today through one year out.
 * That date is the expiry used for the 30-day warning and the auto-pause.
 */
export function reviewDateError(reviewOn: string, now: Date): string | null {
  const date = dateParts(reviewOn)
  if (!date) return 'A review date must be a calendar date.'
  const today = dateParts(utcDateString(now))
  const limit = dateParts(oneYearOut(now))
  if (!today || !limit) return 'A review date must be a calendar date.'
  if (compareDates(date, today) < 0) return 'A review date cannot be in the past.'
  if (compareDates(date, limit) > 0) return 'A review date can be at most 1 year out.'
  return null
}

/** Null when `signedOn` is a calendar date on or before today (UTC). */
export function signedDateError(signedOn: string, now: Date): string | null {
  const date = dateParts(signedOn)
  if (!date) return 'A signed date must be a calendar date.'
  const today = dateParts(utcDateString(now))
  if (!today) return 'A signed date must be a calendar date.'
  if (compareDates(date, today) > 0) return 'A signed date cannot be in the future.'
  return null
}

/** Date-only values expire at the end of that UTC day. */
export function permitExpiry(expiresOn: string): Date | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiresOn.trim())
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    const parsed = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
      return null
    }
    return parsed
  }
  const instant = new Date(expiresOn)
  if (Number.isNaN(instant.getTime())) return null
  return instant
}
