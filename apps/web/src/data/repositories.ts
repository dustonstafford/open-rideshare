import type { AppRole } from '../auth/roles'
import type {
  BookedDriverRecord,
  DriverProfileRecord,
  DriverRatesRecord,
  EarningRecord,
  HistoryRecord,
  ProfileRecord,
  SavedPlaceDraft,
  SavedPlaceRecord,
  SavedRideRecord,
  StoredReceipt,
  VehicleRecord,
} from './records'

/**
 * Personal data boundary. UI code calls these methods.
 * A Supabase implementation and the in-memory mock both sit behind them.
 * Live trip matching is not part of this boundary.
 */
export interface ProfileRepository {
  get(): Promise<ProfileRecord | null>
  save(patch: ProfileRecord): Promise<ProfileRecord>
}

export interface SavedPlaceRepository {
  list(): Promise<SavedPlaceRecord[]>
  save(place: SavedPlaceDraft): Promise<SavedPlaceRecord>
  remove(id: string): Promise<void>
}

export interface SavedRideRepository {
  list(): Promise<SavedRideRecord[]>
  /** Stores a reminder. It does not create a booked trip. */
  save(ride: Omit<SavedRideRecord, 'id'>): Promise<SavedRideRecord>
  remove(id: string): Promise<void>
}

export interface HistoryRepository {
  list(): Promise<HistoryRecord[]>
  receipt(id: string): Promise<StoredReceipt | null>
}

export interface DriverRepository {
  profile(): Promise<DriverProfileRecord | null>
  saveProfile(patch: DriverProfileRecord): Promise<DriverProfileRecord>
  vehicle(): Promise<VehicleRecord | null>
  saveVehicle(patch: VehicleRecord): Promise<VehicleRecord>
  rates(): Promise<DriverRatesRecord | null>
  saveRates(rates: DriverRatesRecord): Promise<DriverRatesRecord>
  earnings(): Promise<EarningRecord[]>
  /** Rider becomes pending_driver. Approval stays with the operator. */
  applyToDrive(): Promise<AppRole>
  /** Limited driver fields for a trip this rider booked. */
  bookedDriver(tripId: string): Promise<BookedDriverRecord | null>
}

export interface DataRepositories {
  profile: ProfileRepository
  savedPlaces: SavedPlaceRepository
  savedRides: SavedRideRepository
  history: HistoryRepository
  driver: DriverRepository
}
