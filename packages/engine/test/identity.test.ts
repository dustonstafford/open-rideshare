import { describe, expect, it } from 'vitest'
import { EngineError } from '../src/errors.js'
import { normalizeLicenseNumber } from '../src/identity.js'

describe('normalizeLicenseNumber', () => {
  it('uppercases and strips spaces and punctuation', () => {
    expect(normalizeLicenseNumber('A-12 3')).toBe('A123')
    expect(normalizeLicenseNumber('a 12.3')).toBe('A123')
    expect(normalizeLicenseNumber('  ab-12/3. ')).toBe('AB123')
  })

  it('rejects a number that is empty after stripping', () => {
    expect(() => normalizeLicenseNumber(' - . ')).toThrow(EngineError)
  })
})
