import { describe, expect, it } from 'vitest'
import { operator, type OperatorConfig } from '../../operator.config'
import {
  californiaEligibility,
  eligibilityFailures,
  eligibilitySummary,
  eligible,
  type DriverApplication,
} from './eligibility'

const ready: DriverApplication = {
  ageYears: 21,
  drivingHistoryYears: 1,
  seatsIncludingDriver: 5,
  streetLegal: true,
  personalVehicle: true,
  taxiOrLimo: false,
  inspectionCurrent: true,
  vehicleYear: 2004,
}

describe('California eligibility', () => {
  it('uses the fixed legal minimums and has no vehicle-age limit', () => {
    expect(californiaEligibility).toMatchObject({
      minimumDriverAge: 21,
      minimumDrivingHistoryYears: 1,
      inspectionPoints: 19,
      inspectionEveryMonths: 12,
      inspectionEveryMiles: 50_000,
      maxSeatsIncludingDriver: 8,
      vehicleAgeLimit: null,
    })
  })

  it('accepts a street-legal personal vehicle regardless of model year', () => {
    expect(eligible(ready)).toBe(true)
    expect(eligible({ ...ready, vehicleYear: 1988 })).toBe(true)
    expect(eligible({ ...ready, vehicleYear: null })).toBe(true)
    expect(eligibilityFailures(ready)).toEqual(eligibilityFailures({ ...ready, vehicleYear: 2026 }))
  })

  it('rejects only the legal gaps', () => {
    expect(eligibilityFailures({ ...ready, ageYears: 20 }).join(' ')).toMatch(/21 or older/)
    expect(eligibilityFailures({ ...ready, drivingHistoryYears: 0 }).join(' ')).toMatch(/1 year/)
    expect(eligibilityFailures({ ...ready, inspectionCurrent: false }).join(' ')).toMatch(/19-point/)
    expect(eligibilityFailures({ ...ready, seatsIncludingDriver: 9 }).join(' ')).toMatch(/8 or fewer/)
    expect(eligibilityFailures({ ...ready, taxiOrLimo: true }).join(' ')).toMatch(/not a taxi/)
    expect(eligibilityFailures({ ...ready, personalVehicle: false })).toHaveLength(1)
    expect(eligibilityFailures({ ...ready, streetLegal: false })).toHaveLength(1)
  })

  it('tells onboarding that model year is not a gate', () => {
    const summary = eligibilitySummary().join(' ')
    expect(summary).toContain('21')
    expect(summary).toContain('display only')
    expect(summary).toContain('no vehicle-age limit')
    expect(summary).not.toMatch(/operator/i)
  })
})

describe('operator config', () => {
  it('has no driver-age or vehicle year, age, make, or model limits', () => {
    const paths = flatten(operator)
    const forbidden = /driverage|vehicleage|vehicleyear|minage|maxage|allowedmake|allowedmodel|makelimit|modellimit|modelyear/i
    expect(paths.filter((path) => forbidden.test(path.replace(/[^a-z]/gi, '')))).toEqual([])
    const config: OperatorConfig = operator
    expect(config.service).not.toHaveProperty('minimumDriverAge')
    expect(config.service).not.toHaveProperty('vehicleAgeLimit')
  })
})

function flatten(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return [path, ...flatten(child, path)]
  })
}
