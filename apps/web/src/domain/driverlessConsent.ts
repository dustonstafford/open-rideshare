export interface DriverlessConsent {
  /** ISO time of the agree tap. */
  agreedAt: string
}

export function hasDriverlessConsent(consent: DriverlessConsent | null): boolean {
  if (!consent) return false
  return !Number.isNaN(Date.parse(consent.agreedAt))
}

export function agreeToDriverlessRide(now: Date): DriverlessConsent {
  return { agreedAt: now.toISOString() }
}

/** A human ride can be booked immediately. A self-driving ride waits for the agree tap. */
export function consentBlocksBooking(
  vehicleKind: 'human' | 'autonomous' | undefined,
  consent: DriverlessConsent | null,
): boolean {
  return vehicleKind === 'autonomous' && !hasDriverlessConsent(consent)
}
