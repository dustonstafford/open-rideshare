export { MatchingError } from './errors.js'
export {
  DEFAULT_MATCHING_SETTINGS,
  resolveSettings,
  type MatchingSettings,
} from './settings.js'
export { fairnessKey, offerScore } from './fairness.js'
export { normalizeRequest } from './request.js'
export { effectiveIdentity, selectCandidates, type Identity, type Selection } from './candidates.js'
export { driverPetFeeLine, quoteDriver } from './quote.js'
export { constantSpeedRouter } from './reference-router.js'
export { counterIds, manualClock, memoryStore } from './memory.js'
export { assignmentKey, fleetCarKey, memoryCarLock } from './cars.js'
export { offersBySoonestPickup, shortestPickup } from './replacement.js'
export type { CarAssignmentLock, CarHold } from './cars.js'
export { MatchingSession, savedRideReminder, type FaultResult, type MatchingDeps, type OpenRequestInput, type StopChange } from './session.js'
export {
  DEFAULT_POSITIONING_CONFIG,
  acceptRecommendation,
  clearRepositioning,
  defaultTravelEstimate,
  dismissRecommendation,
  haversineMeters,
  metersToMilliMiles,
  optimizeFleetPositioning,
} from './positioning.js'
export type {
  Coordinate,
  DemandZoneInput,
  FleetPositioningPlan,
  FleetTrackingSummary,
  OptimizePositioningInput,
  PositioningConfig,
  PositioningRecommendation,
  TrackedVehicle,
  TrackedVehicleKind,
  TrackedVehicleSnapshot,
  TrackedVehicleStatus,
  TravelEstimate,
  ZoneBalance,
  ZoneCoverage,
} from './positioning.js'
export {
  demandZonesFromAreaCells,
  driversToTrackedVehicles,
  optimizeMatchingFleet,
  routingTravelEstimator,
  trackedStatusForDriver,
} from './fleet-tracking.js'
export type { DemandZoneGeometry, DriverPositioningState } from './fleet-tracking.js'
export { runSimulation, type SimulationReport } from './simulate.js'
export type {
  BusySignal,
  Clock,
  DriverFix,
  DriverRecord,
  Exclusion,
  ExclusionReason,
  FallbackMode,
  FareOffer,
  FleetAcceptProvider,
  FleetCloseNotice,
  FleetCloseOutcome,
  FleetEndNotice,
  FleetEndOutcome,
  FleetOffer,
  IdGenerator,
  MatchingEvent,
  MatchingStore,
  MultiOperatorBusy,
  ReturnTargetEstimate,
  RidePhase,
  RideRecord,
  RideRequest,
  RideView,
  RiderProfile,
  RouteLeg,
  RouteQuery,
  Routing,
  StepResult,
  VehicleKind,
  VehicleRecord,
} from './public-types.js'
