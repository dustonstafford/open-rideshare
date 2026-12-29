export { ProtocolError } from './errors.js'
export {
  PROTOCOL_NAME,
  PROTOCOL_VERSION,
  DISCOVERY_PATH,
  WELL_KNOWN_PATH,
  QUOTE_PATH,
  DIRECTORY_PATH,
} from './version.js'
export { canonicalJson, unsignedPayload } from './canonical.js'
export { signDocument, signPayload, verifyDocument, verifyPayload } from './sign.js'
export type { SignedMessage } from './sign.js'
export { assertCents, feeSplit, shareBps, splitBalances } from './money.js'
export type { FeeSplit } from './money.js'
export {
  COARSE_DECIMALS,
  coarsenCoord,
  coarsenPoint,
  haversineMeters,
  rejectPersonalData,
} from './privacy.js'
export type { LatLng } from './privacy.js'
export { parseQuoteQuery, parseQuoteRequest } from './validate.js'
export type { QuoteRequest } from './validate.js'
export { operatorInRange, parseDiscovery, parseFeeSchedule, pointInBounds } from './discovery.js'
export type { DirectoryDocument, OperatorDiscovery, PublicFeeSchedule, ServiceBounds } from './discovery.js'
export { buildQuote, parseQuote, quoteRequestKey } from './quote.js'
export type { PublicQuote } from './quote.js'
export {
  BEST_MATCH_ETA_CAP_MINUTES,
  BEST_MATCH_NEAR_TIE_RATIO,
  BEST_MATCH_TIME_VALUE_CENTS_PER_MINUTE,
  bestMatchScore,
  rankQuotes,
} from './rank.js'
export type { CompareSort, RankableQuote, RankedQuote } from './rank.js'
export { buildHandoffUrl, parseHandoff } from './handoff.js'
export type { HandoffInput } from './handoff.js'
export { RateLimiter, TokenBucket } from './rate-limit.js'
export { driverLockKey, fleetLockKey, memoryAssignmentLock } from './lock.js'
export type { AssignmentHold, AssignmentLock } from './lock.js'
export { estimatePublicFare } from './estimate.js'
export type { PublishedRates } from './estimate.js'
export { OperatorProtocolServer } from './server.js'
export type { HttpResult, OperatorServerConfig } from './server.js'
export { DEMO_KEYS, DEMO_OPERATORS, DEMO_RATES } from './demo.js'
