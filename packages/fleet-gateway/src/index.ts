export { FleetGatewayError } from './errors.js'
export { hashSecret, issueApiKey, parseApiToken, secretsMatch } from './auth.js'
export {
  RecordingTransport,
  ReplayCache,
  WEBHOOK_TOLERANCE_SECONDS,
  signWebhook,
  verifyWebhook,
  verifyWebhookSecrets,
  webhookHeaders,
} from './webhook.js'
export type { SignedWebhook, WebhookDelivery, WebhookTransport } from './webhook.js'
export { IdempotencyStore, hashBody, requireIdempotencyKey } from './idempotency.js'
export { DEFAULT_RATE_LIMITS, RateLimiter, TokenBucket } from './rate-limit.js'
export type { RateLimitClass, RateLimitConfig, RateLimitResult } from './rate-limit.js'
export { assertPolygon, pointInPolygon } from './polygon.js'
export { NONE_RIDER_LABEL, permitExpiry, regionCheckpoint } from './region.js'
export type { AutonomousEligibility, AutonomousEligibilityInput, RegionAutonomousCheckpoint } from './region.js'
export { toMatchingSupply } from './matching.js'
export type { MatchingProviderHook, MatchingSupply } from './matching.js'
export { fleetVehiclesToTracked, planFleetRepositioning, trackedStatusForFleetVehicle } from './reposition.js'
export type { FleetRepositioningNotice, PublishRepositioningInput, VehiclePositioningState } from './reposition.js'
export { AUTONOMOUS_BADGE, applyAutonomousFilter, applyVehiclePreference, autonomousBadge, fareListFleetName } from './rider.js'
export type { RiderAutonomousFilter, VehiclePreference } from './rider.js'
export {
  EXPIRY_WARNING_DAYS,
  INCIDENT_REPORT_LIMIT_MS,
  calendarDaysUntil,
  agreementProblems,
  expiryWarnings,
  incidentOverdue,
  insuranceProblems,
  isExpired,
  shouldAutoPause,
} from './compliance.js'
export type { DispatchAgreementProof, ExpiryItem, ExpiryWarning, InsuranceProof } from './compliance.js'
export { proposition22Comparison, ridesForProposition22 } from './wage.js'
export type { EngagedTimeRide } from './wage.js'
export type { FleetProvider } from './provider.js'
export {
  API_KEY_OVERLAP_MS,
  DEFAULT_ACCEPT_TIMEOUT_SECONDS,
  InMemoryFleetGateway,
} from './memory.js'
export type {
  CreateFleetResult,
  CreateOfferInput,
  FleetGateway,
  FleetGatewayOptions,
  GatewayInspect,
  RegisterVehicleInput,
} from './memory.js'
export type { DemandZoneInput, FleetPositioningPlan, PositioningRecommendation } from '../../matching/src/positioning.js'
export { FleetHttpServer, listen } from './http.js'
export type { HttpRequest, HttpResponse } from './http.js'
export { DOWNTOWN, ExampleRobotaxiFleet, INNER, SAMPLE_TRIP, runFleetSimulation } from './simulator.js'
export type { SimulationReport } from './simulator.js'
export { systemClock } from './types.js'
export type {
  AuditEvent,
  ClaimKind,
  ClaimRecord,
  Clock,
  FleetRecord,
  FleetStatus,
  LngLat,
  OfferStatus,
  PermitRecord,
  PetPolicy,
  RideOffer,
  ServiceAreaPolygon,
  ComplaintOwner,
  ComplaintRecord,
  DispatchAgreement,
  FleetDashboard,
  FleetRating,
  IncidentRecord,
  InsuranceRecord,
  RiderCommand,
  SupportMessage,
  SupportThread,
  TripEvent,
  TripPhase,
  TripRecord,
  TripStatusPush,
  UsCaFleetPermits,
  VehicleKind,
  VehicleRecord,
} from './types.js'
