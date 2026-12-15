import { permitExpiry, signedDateError } from './permitExpiry.js'

/** Warn the operator this many days before a permit or a policy ends. */
export const EXPIRY_WARNING_DAYS = 30

/** A crash or incident report is late after this long. */
export const INCIDENT_REPORT_LIMIT_MS = 24 * 60 * 60 * 1000

export interface ExpiryItem {
  label: string
  expiresOn: string
}

export interface ExpiryWarning {
  label: string
  expiresOn: string
  /** Whole UTC calendar days from today through the expiry date. 0 means it ends today. */
  daysLeft: number
}

export interface InsuranceProof {
  policyNumber: string
  expiresOn: string
}

/**
 * Calendar days from `now`'s UTC date through the expiry date.
 * Null when the value is not a date or the instant has already passed.
 */
export function calendarDaysUntil(expiresOn: string, now: Date): number | null {
  const expiry = permitExpiry(expiresOn)
  if (!expiry || now.getTime() >= expiry.getTime()) return null
  const expiryDay = Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), expiry.getUTCDate())
  const nowDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return Math.round((expiryDay - nowDay) / (24 * 60 * 60 * 1000))
}

export function isExpired(expiresOn: string, now: Date): boolean {
  const expiry = permitExpiry(expiresOn)
  if (!expiry) return true
  return now.getTime() >= expiry.getTime()
}

/** Items that end within the warning window, including one that ends today. Past dates are not warnings. */
export function expiryWarnings(
  items: readonly ExpiryItem[],
  now: Date,
  withinDays = EXPIRY_WARNING_DAYS,
): ExpiryWarning[] {
  const warnings: ExpiryWarning[] = []
  for (const item of items) {
    const daysLeft = calendarDaysUntil(item.expiresOn, now)
    if (daysLeft === null || daysLeft > withinDays) continue
    warnings.push({ label: item.label, expiresOn: item.expiresOn, daysLeft })
  }
  return warnings
}

export interface DispatchAgreementProof {
  /** Storage path or object id. The uploaded file is not stored here. */
  fileRef: string
  /** Calendar date the parties signed, `YYYY-MM-DD`. */
  signedOn: string
  fleetParty: string
  operatorParty: string
}

export function agreementProblems(agreement: DispatchAgreementProof | null, now: Date): string[] {
  if (!agreement) return ['A signed dispatch agreement is required before approval.']
  const reasons: string[] = []
  const fileRef = agreement.fileRef.trim()
  if (fileRef.length === 0 || fileRef.length > 240 || /^data:/i.test(fileRef)) {
    reasons.push('Record the dispatch agreement file reference. The file itself is not stored.')
  }
  const signedError = signedDateError(agreement.signedOn, now)
  if (signedError) reasons.push(signedError)
  if (agreement.fleetParty.trim().length === 0 || agreement.operatorParty.trim().length === 0) {
    reasons.push('The dispatch agreement must name the fleet and the operator.')
  }
  return reasons
}

export function insuranceProblems(insurance: InsuranceProof | null, now: Date): string[] {
  if (!insurance || insurance.policyNumber.trim().length === 0 || insurance.expiresOn.trim().length === 0) {
    return ['Record the fleet insurance policy number and expiry.']
  }
  const expiry = permitExpiry(insurance.expiresOn)
  if (!expiry) return ['The fleet insurance expiry is not a date.']
  if (now.getTime() >= expiry.getTime()) return ['The fleet insurance is expired.']
  return []
}

/**
 * An approved fleet pauses when a recorded permit or its insurance has expired.
 * A pending or suspended fleet is left for the operator's own action.
 */
export function shouldAutoPause(input: {
  status: 'pending' | 'approved' | 'suspended' | 'paused'
  insuranceExpiresOn: string | null
  permitExpiries: readonly string[]
  now: Date
}): boolean {
  if (input.status !== 'approved') return false
  if (!input.insuranceExpiresOn || isExpired(input.insuranceExpiresOn, input.now)) return true
  return input.permitExpiries.some((expiresOn) => isExpired(expiresOn, input.now))
}

/**
 * True when the report arrived more than 24 hours after the incident,
 * or when it has not been reported and that window has already passed.
 */
export function incidentOverdue(occurredAtMs: number, reportedAtMs: number | null, nowMs: number): boolean {
  const end = reportedAtMs ?? nowMs
  return end - occurredAtMs > INCIDENT_REPORT_LIMIT_MS
}
