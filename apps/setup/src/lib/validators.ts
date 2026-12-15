import type { SignInChoices } from './state.ts'

export class StepError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message)
    this.name = 'StepError'
  }
}

export function validateEmail(email: string): string | null {
  const value = email.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 200) return 'Enter an email address.'
  return null
}

export function validatePassword(password: string, email: string): string | null {
  if (password.length < 12) return 'Use at least 12 characters.'
  if (password.length > 200) return 'That password is too long.'
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Use at least one letter and one number.'
  if (password.toLowerCase() === email.trim().toLowerCase()) return 'Do not use the email as the password.'
  return null
}

export function validateHex(value: string): string | null {
  if (!/^#[0-9A-Fa-f]{6}$/.test(value.trim())) return 'Use a color like #1F5FE0.'
  return null
}

export function validateDomain(value: string): string | null {
  const domain = value.trim().replace(/\/$/, '')
  if (!domain) return 'Enter the public domain, without a path.'
  if (domain.includes('://') || domain.includes('/')) return 'Enter the domain only, without https:// or a path.'
  if (!/^[A-Za-z0-9.-]+$/.test(domain) || domain.length > 253) return 'That domain has unexpected characters.'
  return null
}

export function validateGoogleClientId(value: string): string | null {
  const id = value.trim()
  if (!id) return 'Paste the Google client ID.'
  if (/\s/.test(id)) return 'The client ID cannot contain spaces.'
  if (!id.endsWith('.apps.googleusercontent.com')) return 'A Google client ID ends with .apps.googleusercontent.com.'
  if (id.length < 30 || id.length > 200) return 'That client ID has an unexpected length.'
  if (/secret|sk_|ghp_|sbp_|sb_secret_/i.test(id)) return 'That value looks like a secret, not a client ID.'
  return null
}

export function validateSignIn(signIn: SignInChoices): string | null {
  if (!signIn.google && !signIn.emailMagicLink && !signIn.apple) {
    return 'Choose at least one rider and driver sign-in option.'
  }
  return null
}

/**
 * Apple's store rule is about other social logins. Email magic link is the
 * operator's own email sign-in, so it does not by itself require Apple.
 */
export function appleSignInWarning(signIn: Pick<SignInChoices, 'google' | 'apple'>): string | null {
  if (signIn.google && !signIn.apple) {
    return 'Sign in with Apple is required on iOS if other social logins are offered. Google is on and Apple is off. You can keep going on the web. The App Store checklist stays blocked until Apple is on.'
  }
  return null
}

export function validateAppName(value: string): string | null {
  const name = value.trim()
  if (!name || name.length > 40 || /[\r\n]/.test(name)) return 'Enter an app name of 40 characters or fewer.'
  return null
}

export function validateShortName(value: string): string | null {
  const name = value.trim()
  if (!name || name.length > 12 || /[\r\n]/.test(name)) return 'Enter a short name of 12 characters or fewer.'
  return null
}

export function validateDescription(value: string): string | null {
  const text = value.trim()
  if (!text || text.length > 140 || /[\r\n]/.test(text)) return 'Enter a description of 140 characters or fewer.'
  return null
}

export function validateTimezone(value: string): string | null {
  if (value === 'UTC') return null
  if (!/^[A-Za-z]+(?:\/[A-Za-z_]+){1,2}$/.test(value)) return 'Choose a timezone.'
  return null
}

export function validateRegionId(value: string, allowed: readonly string[]): string | null {
  if (!allowed.includes(value)) return 'Choose a region from the list.'
  return null
}

const TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Phoenix',
  'Pacific/Honolulu',
  'America/Anchorage',
  'Europe/London',
  'Europe/Paris',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
]

export function timezoneChoices(current: string): string[] {
  return TIMEZONES.includes(current) ? TIMEZONES : [current, ...TIMEZONES]
}

export function contrastRatio(a: string, b: string): number {
  const channel = (hex: string) => {
    const value = Number.parseInt(hex, 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  const lum = (hex: string) => {
    const raw = hex.replace('#', '')
    return 0.2126 * channel(raw.slice(0, 2)) + 0.7152 * channel(raw.slice(2, 4)) + 0.0722 * channel(raw.slice(4, 6))
  }
  const left = lum(a)
  const right = lum(b)
  return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05)
}
