import type { InMemoryFleetGateway } from '../src/memory.js'

/** A stored file reference. Tests use a date before every fixture clock. */
export function recordSignedAgreement(server: InMemoryFleetGateway, fleetId: string, fleetParty = 'Northline') {
  return server.recordDispatchAgreement(fleetId, {
    fileRef: 'agreements/northline/dispatch.pdf',
    signedOn: '2026-01-15',
    fleetParty,
    operatorParty: 'City operator',
  })
}
