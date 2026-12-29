import { PaymentsError } from './errors.js'

export function assertCents(value: number, name: string, allowZero = true): void {
  if (!Number.isSafeInteger(value) || value < 0 || (!allowZero && value === 0)) {
    throw new PaymentsError('BAD_AMOUNT', `${name} must be a ${allowZero ? 'non-negative' : 'positive'} integer number of cents`)
  }
}

export function assertSignedCents(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value === 0) {
    throw new PaymentsError('BAD_AMOUNT', `${name} must be a non-zero integer number of cents`)
  }
}

/** Half away from zero, matching the pricing engine. */
export function roundDivHalfAway(numerator: number, denominator: number): number {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator === 0) {
    throw new PaymentsError('BAD_AMOUNT', 'roundDivHalfAway needs integers and a non-zero denominator')
  }
  const sign = numerator < 0 !== denominator < 0 ? -1 : 1
  const absN = Math.abs(numerator)
  const absD = Math.abs(denominator)
  return sign * Math.floor((absN + Math.floor(absD / 2)) / absD)
}
