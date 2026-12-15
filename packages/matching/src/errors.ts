/** Thrown when a matching call breaks a rule or names a ride that is not stored. */
export class MatchingError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'MatchingError'
    this.code = code
  }
}
