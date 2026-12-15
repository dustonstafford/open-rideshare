import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'
import { eligibilitySummary } from '../domain/eligibility'
import { riderLabelFor } from './active'
import { noneRegion, operatorCheckLabel } from './none'
import { assertKnownRegion, knownRegionIds, validateRegion } from './registry'
import type { RegionModule } from './types'
import { usCaEligibility, usCaRegion } from './us-ca'

describe('region registry', () => {
  it('ships us-ca and none, and nothing else', () => {
    expect(knownRegionIds()).toEqual(['us-ca', 'none'])
    expect(assertKnownRegion('us-ca')).toBe(usCaRegion)
    expect(assertKnownRegion('none')).toBe(noneRegion)
  })

  it('keeps California eligibility and turns on the legal modules', () => {
    expect(usCaRegion.eligibility).toBe(usCaEligibility)
    expect(usCaRegion.modules).toEqual(['driverWage', 'insurance', 'backgroundCheck'])
    expect(usCaRegion.riderCheckLabel).toBeNull()
    expect(usCaRegion.driverCopy).toEqual(eligibilitySummary(usCaEligibility))
    expect(usCaRegion.sources.length).toBeGreaterThan(0)
    for (const source of usCaRegion.sources) {
      expect(source.url.startsWith('https://')).toBe(true)
      expect(source.title.length).toBeGreaterThan(0)
    }
  })

  it('leaves none with no rules and every legal module off', () => {
    expect(noneRegion.eligibility).toBeNull()
    expect(noneRegion.modules).toEqual([])
    expect(noneRegion.driverCopy).toEqual([])
    expect(noneRegion.sources).toEqual([])
    expect(noneRegion.riderCheckLabel).toBe(operatorCheckLabel)
  })

  it('fails clearly when the region is missing or unknown', () => {
    expect(() => assertKnownRegion(undefined)).toThrow(/operator\.region is missing/)
    expect(() => assertKnownRegion('')).toThrow(/no default region/)
    expect(() => assertKnownRegion('   ')).toThrow(/operator\.region is missing/)
    expect(() => assertKnownRegion('us-ny')).toThrow(/Unknown region "us-ny"/)
    expect(() => assertKnownRegion('us-ny')).toThrow(/us-ca, none/)
  })

  it('refuses a vehicle-age limit on any region', () => {
    const withLimit = { ...usCaEligibility }
    Object.assign(withLimit, { vehicleAgeLimit: 10 })
    const withNull = { ...usCaEligibility }
    Object.assign(withNull, { vehicleAgeLimit: null })
    expect(() => validateRegion({ ...usCaRegion, id: 'us-xx', eligibility: withLimit })).toThrow(
      /vehicle-age limit/,
    )
    expect(() => validateRegion({ ...usCaRegion, id: 'us-xx', eligibility: withNull })).toThrow(
      /vehicle-age limit/,
    )
  })

  it('refuses a region that turns rules on without a cited law', () => {
    const bare: RegionModule = {
      ...noneRegion,
      id: 'us-ny',
      modules: ['driverWage'],
      sources: [],
    }
    expect(() => validateRegion(bare)).toThrow(/cites no legal sources/)
    expect(() =>
      validateRegion({
        ...bare,
        sources: [{ title: 'A note', url: 'http://example.com/law' }],
      }),
    ).toThrow(/https link/)
  })

  it('hides the rider check label while the demo region is us-ca', () => {
    expect(operator.region).toBe('us-ca')
    expect(riderLabelFor({ backgroundCheckOnFile: false, vehicleInspectionOnFile: true })).toBeNull()
  })
})

describe('none region label', () => {
  it('states the operator record without enforcing it', () => {
    expect(operatorCheckLabel({ backgroundCheckOnFile: true, vehicleInspectionOnFile: true })).toBe(
      'Background check on file. Vehicle inspected.',
    )
    expect(operatorCheckLabel({ backgroundCheckOnFile: true, vehicleInspectionOnFile: false })).toBe(
      'Background check on file. Vehicle not inspected.',
    )
    expect(operatorCheckLabel({ backgroundCheckOnFile: false, vehicleInspectionOnFile: true })).toBe(
      'No background check on file. Vehicle inspected.',
    )
    expect(operatorCheckLabel({ backgroundCheckOnFile: false, vehicleInspectionOnFile: false })).toBe(
      'No background check on file. Vehicle not inspected.',
    )
  })
})
