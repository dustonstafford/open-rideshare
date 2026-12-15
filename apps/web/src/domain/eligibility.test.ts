import { describe, expect, it } from 'vitest'
import { operator, type OperatorConfig } from '../../operator.config'
import { eligibilityFailures, eligibilitySummary, eligible, type DriverApplication } from './eligibility'
import { usCaEligibility } from '../regions/us-ca'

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
    expect(usCaEligibility).toMatchObject({
      minimumDriverAge: 21,
      minimumDrivingHistoryYears: 1,
      inspection: {
        points: 19,
        beforeFirstUse: true,
        everyMonths: 12,
        everyMiles: 50_000,
      },
      maxSeatsIncludingDriver: 8,
      vehicleAgeLimit: null,
      personalVehicleOnly: true,
    })
  })

  it('accepts a street-legal personal vehicle regardless of model year', () => {
    expect(eligible(ready, usCaEligibility)).toBe(true)
    expect(eligible({ ...ready, vehicleYear: 1988 }, usCaEligibility)).toBe(true)
    expect(eligible({ ...ready, vehicleYear: null }, usCaEligibility)).toBe(true)
    expect(eligibilityFailures(ready, usCaEligibility)).toEqual(
      eligibilityFailures({ ...ready, vehicleYear: 2026 }, usCaEligibility),
    )
  })

  it('rejects only the legal gaps', () => {
    expect(eligibilityFailures({ ...ready, ageYears: 20 }, usCaEligibility).join(' ')).toMatch(/21 or older/)
    expect(eligibilityFailures({ ...ready, drivingHistoryYears: 0 }, usCaEligibility).join(' ')).toMatch(/1 year/)
    expect(eligibilityFailures({ ...ready, inspectionCurrent: false }, usCaEligibility).join(' ')).toMatch(/19-point/)
    expect(eligibilityFailures({ ...ready, seatsIncludingDriver: 9 }, usCaEligibility).join(' ')).toMatch(/8 or fewer/)
    expect(eligibilityFailures({ ...ready, taxiOrLimo: true }, usCaEligibility).join(' ')).toMatch(/not a taxi/)
    expect(eligibilityFailures({ ...ready, personalVehicle: false }, usCaEligibility)).toHaveLength(1)
    expect(eligibilityFailures({ ...ready, streetLegal: false }, usCaEligibility)).toHaveLength(1)
  })

  it('tells onboarding that model year is not a gate', () => {
    const summary = eligibilitySummary(usCaEligibility).join(' ')
    expect(summary).toContain('21')
    expect(summary).toContain('display only')
    expect(summary).toContain('no vehicle-age limit')
    expect(summary).not.toMatch(/operator/i)
  })

  it('applies a vehicle-age limit only when that region sets one', () => {
    const aged = { ...usCaEligibility, vehicleAgeLimit: 10 }
    expect(eligibilityFailures({ ...ready, vehicleYear: 2000 }, aged, 2026).join(' ')).toMatch(/10 years old or newer/)
    expect(eligibilityFailures({ ...ready, vehicleYear: 2020 }, aged, 2026)).toEqual([])
    expect(eligibilityFailures({ ...ready, vehicleYear: null }, aged, 2026).join(' ')).toMatch(/model year/)
    expect(eligibilityFailures({ ...ready, vehicleYear: 2000 }, usCaEligibility, 2026)).toEqual([])
  })
})

describe('no contributed rules', () => {
  it('does not fall back to California', () => {
    const youngTaxi: DriverApplication = {
      ...ready,
      ageYears: 16,
      drivingHistoryYears: 0,
      seatsIncludingDriver: 15,
      streetLegal: false,
      personalVehicle: false,
      taxiOrLimo: true,
      inspectionCurrent: false,
    }
    expect(eligibilityFailures(youngTaxi, null)).toEqual([])
    expect(eligible(youngTaxi, null)).toBe(true)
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

  it('publishes the GitHub Pages demo on us-ca', () => {
    expect(operator.region).toBe('us-ca')
  })
})

function flatten(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return [path, ...flatten(child, path)]
  })
}
