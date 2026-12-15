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
export { fleetCarKey, memoryCarLock } from './cars.js'
export { offersBySoonestPickup, shortestPickup } from './replacement.js'
export type { CarAssignmentLock, CarHold } from './cars.js'
export { MatchingSession, savedRideReminder, type FaultResult, type MatchingDeps, type OpenRequestInput, type StopChange } from './session.js'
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
