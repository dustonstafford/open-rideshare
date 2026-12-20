import { EngineError } from './errors.js'

/**
 * License numbers are uppercased, then spaces and punctuation are removed,
 * before the identity hash. The issuing state stays a separate input.
 * Key rotation keeps old key versions and re-hashes with the current key
 * on the next login. Question 50 and question 51.
 */
const LICENSE_SEPARATOR = /[\s\p{P}\p{S}]+/gu

export function normalizeLicenseNumber(licenseNumber: string): string {
  const stripped = licenseNumber.normalize('NFKC').replace(LICENSE_SEPARATOR, '')
  if (stripped.length === 0) {
    throw new EngineError('BAD_INPUT', 'license number is empty')
  }
  return stripped.toUpperCase()
}
