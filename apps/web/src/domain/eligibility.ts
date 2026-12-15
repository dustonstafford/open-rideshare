/**
 * Driver and vehicle eligibility.
 * The numbers come from the selected region. They are not fields on operator.config.ts.
 * An operator cannot set a driver age, a vehicle age, or an allowed make or model.
 * Passing null rules means the region has no eligibility limits.
 */

export interface InspectionRule {
  points: number
  /** Required before the vehicle's first trip. */
  beforeFirstUse: boolean
  everyMonths: number
  everyMiles: number
}

/**
 * Eligibility limits from a cited law.
 * Null fields are not rules. An operator cannot set any of these.
 */
export interface EligibilityRules {
  minimumDriverAge: number | null
  minimumDrivingHistoryYears: number | null
  inspection: InspectionRule | null
  /** Seats includes the driver. */
  maxSeatsIncludingDriver: number | null
  /**
   * Maximum vehicle age in years. Null means this region sets no vehicle-age limit.
   * Make, model, and door count are never eligibility rules.
   */
  vehicleAgeLimit: number | null
  /** Street-legal personal vehicle, and not a taxi or limousine. */
  personalVehicleOnly: boolean
}

export interface DriverApplication {
  ageYears: number
  drivingHistoryYears: number
  seatsIncludingDriver: number
  streetLegal: boolean
  personalVehicle: boolean
  taxiOrLimo: boolean
  /** True when the region's inspection is current. Ignored when the region has no inspection rule. */
  inspectionCurrent: boolean
  /**
   * Model year shown on the vehicle profile.
   * Read only when the region's vehicleAgeLimit is a number.
   * California leaves that limit null, so this field is display only there.
   */
  vehicleYear?: number | null
}

export function eligibilityFailures(
  application: DriverApplication,
  rules: EligibilityRules | null,
  asOfYear?: number,
): string[] {
  if (!rules) return []
  const failures: string[] = []
  if (rules.minimumDriverAge != null && application.ageYears < rules.minimumDriverAge) {
    failures.push(`Driver must be ${rules.minimumDriverAge} or older.`)
  }
  if (
    rules.minimumDrivingHistoryYears != null &&
    application.drivingHistoryYears < rules.minimumDrivingHistoryYears
  ) {
    failures.push(
      `Driver needs at least ${rules.minimumDrivingHistoryYears} ${yearWord(rules.minimumDrivingHistoryYears)} of driving history.`,
    )
  }
  if (rules.inspection && !application.inspectionCurrent) {
    failures.push(inspectionSentence(rules.inspection))
  }
  if (
    rules.personalVehicleOnly &&
    (!application.streetLegal || !application.personalVehicle || application.taxiOrLimo)
  ) {
    failures.push('The vehicle must be a street-legal personal vehicle, not a taxi or limousine.')
  }
  if (
    rules.maxSeatsIncludingDriver != null &&
    (application.seatsIncludingDriver < 1 || application.seatsIncludingDriver > rules.maxSeatsIncludingDriver)
  ) {
    failures.push(
      `The vehicle must have ${rules.maxSeatsIncludingDriver} or fewer seats, including the driver.`,
    )
  }
  if (rules.vehicleAgeLimit != null) {
    const year = application.vehicleYear
    if (year == null) {
      failures.push('A vehicle model year is required.')
    } else if ((asOfYear ?? new Date().getFullYear()) - year > rules.vehicleAgeLimit) {
      failures.push(`The vehicle must be ${rules.vehicleAgeLimit} years old or newer.`)
    }
  }
  return failures
}

export function eligible(
  application: DriverApplication,
  rules: EligibilityRules | null,
  asOfYear?: number,
): boolean {
  return eligibilityFailures(application, rules, asOfYear).length === 0
}

/** Driver-facing lines for a region's rules. The region decides whether to show them. */
export function eligibilitySummary(rules: EligibilityRules): string[] {
  const lines: string[] = []
  if (rules.minimumDriverAge != null && rules.minimumDrivingHistoryYears != null) {
    lines.push(
      `Drivers must be ${rules.minimumDriverAge} or older, with at least ${rules.minimumDrivingHistoryYears} ${yearWord(rules.minimumDrivingHistoryYears)} of driving history.`,
    )
  } else if (rules.minimumDriverAge != null) {
    lines.push(`Drivers must be ${rules.minimumDriverAge} or older.`)
  } else if (rules.minimumDrivingHistoryYears != null) {
    lines.push(
      `Drivers need at least ${rules.minimumDrivingHistoryYears} ${yearWord(rules.minimumDrivingHistoryYears)} of driving history.`,
    )
  }

  if (rules.personalVehicleOnly && rules.maxSeatsIncludingDriver != null) {
    lines.push(
      `The vehicle must be a street-legal personal vehicle with ${rules.maxSeatsIncludingDriver} or fewer seats, including the driver. It cannot be a taxi or limousine.`,
    )
  } else if (rules.personalVehicleOnly) {
    lines.push('The vehicle must be a street-legal personal vehicle. It cannot be a taxi or limousine.')
  } else if (rules.maxSeatsIncludingDriver != null) {
    lines.push(`The vehicle must have ${rules.maxSeatsIncludingDriver} or fewer seats, including the driver.`)
  }

  if (rules.inspection) lines.push(inspectionSentence(rules.inspection))

  if (rules.vehicleAgeLimit == null) {
    lines.push(
      'Model year is recorded for display only. There is no vehicle-age limit, and make and model are not eligibility limits.',
    )
  } else {
    lines.push(
      `The vehicle must be ${rules.vehicleAgeLimit} years old or newer. Make and model are not eligibility limits.`,
    )
  }
  return lines
}

function yearWord(years: number): string {
  return years === 1 ? 'year' : 'years'
}

function inspectionSentence(inspection: NonNullable<EligibilityRules['inspection']>): string {
  const miles = inspection.everyMiles.toLocaleString('en-US')
  const first = inspection.beforeFirstUse ? 'before the first trip, then ' : ''
  return `A ${inspection.points}-point inspection is required ${first}every ${inspection.everyMonths} months or ${miles} miles.`
}
