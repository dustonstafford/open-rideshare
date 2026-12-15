/** Thrown when a fleet or operator call cannot be applied. */
export class FleetGatewayError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, message: string, status = 400) {
    super(message)
    this.name = 'FleetGatewayError'
    this.code = code
    this.status = status
  }
}
