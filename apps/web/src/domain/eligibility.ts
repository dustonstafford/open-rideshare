/**
 * Legal eligibility for drivers and vehicles.
 * These numbers are fixed state presets. They are not fields on operator.config.ts.
 * An operator cannot set a driver age, a vehicle age, or an allowed make or model.
 */

export interface StateEligibilityPreset {
  id: 'CA'
  /** Driver must be at least this many years old. */
  minimumDriverAge: number
  /** Years the person has been licensed to drive. */
  minimumDrivingHistoryYears: number
  inspectionPoints: number
  /** Inspection is required before the vehicle's first trip. */
  inspectionBeforeFirstUse: true
  inspectionEveryMonths: number
  inspectionEveryMiles: number
  /** Seats includes the driver. */
  maxSeatsIncludingDriver: number
  /** There is no maximum vehicle age. Null is the rule, not a missing setting. */
  vehicleAgeLimit: null
}

export const californiaEligibility: StateEligibilityPreset = {
  id: 'CA',
  minimumDriverAge: 21,
  minimumDrivingHistoryYears: 1,
  inspectionPoints: 19,
  inspectionBeforeFirstUse: true,
  inspectionEveryMonths: 12,
  inspectionEveryMiles: 50_000,
  maxSeatsIncludingDriver: 8,
  vehicleAgeLimit: null,
}

export interface DriverApplication {
  ageYears: number
  drivingHistoryYears: number
  seatsIncludingDriver: number
  streetLegal: boolean
  personalVehicle: boolean
  taxiOrLimo: boolean
  /** True when the 19-point inspection is current for first use or the 12-month / 50,000-mile interval. */
  inspectionCurrent: boolean
  /**
   * Model year shown on the vehicle profile.
   * Eligibility never reads this field.
   */
  vehicleYear?: number | null
}

export function eligibilityFailures(
  application: DriverApplication,
  preset: StateEligibilityPreset = californiaEligibility,
): string[] {
  const failures: string[] = []
  if (application.ageYears < preset.minimumDriverAge) {
    failures.push(`Driver must be ${preset.minimumDriverAge} or older.`)
  }
  if (application.drivingHistoryYears < preset.minimumDrivingHistoryYears) {
    failures.push(`Driver needs at least ${preset.minimumDrivingHistoryYears} year of driving history.`)
  }
  if (!application.inspectionCurrent) {
    failures.push(
      `A ${preset.inspectionPoints}-point inspection is required before the first trip, then every ${preset.inspectionEveryMonths} months or ${preset.inspectionEveryMiles.toLocaleString('en-US')} miles.`,
    )
  }
  if (!application.streetLegal || !application.personalVehicle || application.taxiOrLimo) {
    failures.push('The vehicle must be a street-legal personal vehicle, not a taxi or limousine.')
  }
  if (application.seatsIncludingDriver < 1 || application.seatsIncludingDriver > preset.maxSeatsIncludingDriver) {
    failures.push(`The vehicle must have ${preset.maxSeatsIncludingDriver} or fewer seats, including the driver.`)
  }
  return failures
}

export function eligible(application: DriverApplication, preset?: StateEligibilityPreset): boolean {
  return eligibilityFailures(application, preset).length === 0
}

/** Copy for the driver onboarding screen. The numbers come from the preset. */
export function eligibilitySummary(preset: StateEligibilityPreset = californiaEligibility): string[] {
  const miles = preset.inspectionEveryMiles.toLocaleString('en-US')
  return [
    `Drivers must be ${preset.minimumDriverAge} or older, with at least ${preset.minimumDrivingHistoryYears} year of driving history.`,
    `The vehicle must be a street-legal personal vehicle with ${preset.maxSeatsIncludingDriver} or fewer seats, including the driver. It cannot be a taxi or limousine.`,
    `A ${preset.inspectionPoints}-point inspection is required before the first trip, then every ${preset.inspectionEveryMonths} months or ${miles} miles.`,
    'Model year is recorded for display only. There is no vehicle-age limit, and make and model are not eligibility limits.',
  ]
}
