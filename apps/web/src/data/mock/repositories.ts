import type { AppRole } from '../../auth/roles'
import type { DataRepositories } from '../repositories'
import type {
  DriverProfileRecord,
  DriverRatesRecord,
  ProfileRecord,
  SavedPlaceDraft,
  SavedPlaceRecord,
  SavedRideRecord,
  VehicleRecord,
} from '../records'
import { assertPublishableRates } from '../rates'
import { defaultVehicleAccess } from '../../domain/vehicle'

function id(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

/** In-memory personal data. The Pages demo does not have to show these rows. */
export function createMockRepositories(): DataRepositories {
  let profile: ProfileRecord = { displayName: '', emergencyName: '', emergencyPhone: '' }
  const places: SavedPlaceRecord[] = []
  const rides: SavedRideRecord[] = []
  let driver: DriverProfileRecord | null = null
  let vehicle: VehicleRecord | null = null
  let rates: DriverRatesRecord | null = null
  let role: AppRole = 'rider'

  return {
    profile: {
      get: () => Promise.resolve(profile),
      save(patch) {
        profile = patch
        return Promise.resolve(profile)
      },
    },
    savedPlaces: {
      list: () => Promise.resolve([...places]),
      save(place: SavedPlaceDraft) {
        const next = { ...place, id: id('place') }
        places.push(next)
        return Promise.resolve(next)
      },
      remove(placeId) {
        const index = places.findIndex((place) => place.id === placeId)
        if (index >= 0) places.splice(index, 1)
        return Promise.resolve()
      },
    },
    savedRides: {
      list: () => Promise.resolve([...rides]),
      save(ride) {
        const next = { ...ride, id: id('ride') }
        rides.push(next)
        return Promise.resolve(next)
      },
      remove(rideId) {
        const index = rides.findIndex((ride) => ride.id === rideId)
        if (index >= 0) rides.splice(index, 1)
        return Promise.resolve()
      },
    },
    history: {
      list: () => Promise.resolve([]),
      receipt: () => Promise.resolve(null),
    },
    driver: {
      profile: () => Promise.resolve(driver),
      saveProfile(patch) {
        driver = patch
        return Promise.resolve(patch)
      },
      vehicle: () => Promise.resolve(vehicle),
      saveVehicle(patch) {
        const base = vehicle ?? { ...defaultVehicleAccess(), make: '', model: '', color: '', modelYear: null, plate: '', seats: null }
        vehicle = { ...base, ...patch, wavVerified: patch.wheelchairAccessible ? base.wavVerified : false }
        if (patch.wheelchairAccessible && !base.wheelchairAccessible) vehicle.wavVerified = false
        return Promise.resolve(vehicle)
      },
      rates: () => Promise.resolve(rates),
      saveRates(next) {
        assertPublishableRates(next)
        rates = next
        return Promise.resolve(next)
      },
      earnings: () => Promise.resolve([]),
      applyToDrive() {
        if (role !== 'rider') return Promise.reject(new Error('already applied'))
        role = 'pending_driver'
        return Promise.resolve(role)
      },
      bookedDriver: () => Promise.resolve(null),
    },
  }
}
