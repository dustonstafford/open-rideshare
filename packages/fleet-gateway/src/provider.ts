import type { RideOffer, SupportMessage } from './types.js'

/**
 * Fleet-side adapter. A fleet implements this and talks to the gateway over REST.
 * The reference simulator is one implementation. Webhooks carry the offers and rider messages.
 * The fleet calls back to accept, decline, post status, and file a claim.
 */
export interface FleetProvider {
  readonly fleetId: string
  onOffer(offer: RideOffer): 'accept' | 'decline'
  onOfferExpired(offer: RideOffer): void
  onSupportMessage(message: SupportMessage): void
  onSuspended(reason: string): void
}
