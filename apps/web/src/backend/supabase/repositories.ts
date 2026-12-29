import type { SupabaseClient } from '@supabase/supabase-js'
import type { DataRepositories } from '../../data/repositories'
import type {
  DriverProfileRecord,
  DriverRatesRecord,
  ProfileRecord,
  SavedPlaceDraft,
  VehicleRecord,
} from '../../data/records'
import { assertPublishableRates } from '../../data/rates'
import {
  bookedDriverFromRow,
  driverProfileFromRow,
  earningFromRow,
  historyFromReceipt,
  placeFromRow,
  profileFromRow,
  ratesFromRow,
  receiptFromRow,
  rideFromRow,
  roleFromRpc,
  vehicleFromRow,
} from './rows'

type Row = Record<string, unknown>

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

async function requireUserId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getSession()
  fail(error)
  const id = data.session?.user.id
  if (!id) throw new Error('Sign in required')
  return id
}

/** Supabase tables behind DataRepositories. Screens do not import this file. */
export function createSupabaseRepositories(client: SupabaseClient): DataRepositories {
  return {
    profile: {
      async get() {
        const userId = await requireUserId(client)
        const { data, error } = await client
          .from('profiles')
          .select('display_name, emergency_name, emergency_phone')
          .eq('user_id', userId)
          .maybeSingle()
        fail(error)
        return data ? profileFromRow(data as Row) : null
      },
      async save(patch: ProfileRecord) {
        const userId = await requireUserId(client)
        const { data, error } = await client
          .from('profiles')
          .update({
            display_name: patch.displayName,
            emergency_name: patch.emergencyName,
            emergency_phone: patch.emergencyPhone,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId)
          .select('display_name, emergency_name, emergency_phone')
          .single()
        fail(error)
        return profileFromRow(data as Row)
      },
    },
    savedPlaces: {
      async list() {
        const { data, error } = await client
          .from('saved_places')
          .select('id, label, subtitle, latitude, longitude')
          .order('created_at', { ascending: true })
        fail(error)
        return (data ?? []).map((row) => placeFromRow(row as Row))
      },
      async save(place: SavedPlaceDraft) {
        const userId = await requireUserId(client)
        const { data, error } = await client
          .from('saved_places')
          .insert({
            user_id: userId,
            label: place.name,
            subtitle: place.subtitle,
            latitude: place.latitude,
            longitude: place.longitude,
          })
          .select('id, label, subtitle, latitude, longitude')
          .single()
        fail(error)
        return placeFromRow(data as Row)
      },
      async remove(id: string) {
        const userId = await requireUserId(client)
        const { error } = await client.from('saved_places').delete().eq('id', id).eq('user_id', userId)
        fail(error)
      },
    },
    savedRides: {
      async list() {
        const { data, error } = await client
          .from('saved_rides')
          .select('id, depart_at, pickup_label, dropoff_label, latitude, longitude, area_id')
          .order('depart_at', { ascending: true })
        fail(error)
        return (data ?? []).map((row) => rideFromRow(row as Row))
      },
      async save(ride) {
        const userId = await requireUserId(client)
        const { data, error } = await client
          .from('saved_rides')
          .insert({
            user_id: userId,
            pickup_label: ride.pickupLabel,
            dropoff_label: ride.dropoffLabel,
            depart_at: ride.when,
            latitude: ride.latitude,
            longitude: ride.longitude,
            area_id: ride.areaId,
          })
          .select('id, depart_at, pickup_label, dropoff_label, latitude, longitude, area_id')
          .single()
        fail(error)
        return rideFromRow(data as Row)
      },
      async remove(id: string) {
        const userId = await requireUserId(client)
        const { error } = await client.from('saved_rides').delete().eq('id', id).eq('user_id', userId)
        fail(error)
      },
    },
    history: {
      async list() {
        const { data, error } = await client
          .from('receipts')
          .select(
            'id, completed_at, pickup_label, dropoff_label, car, quoted_total_cents, hold_release_cents, tip_cents, driver_lines, operator_lines, approximate_routing',
          )
          .order('completed_at', { ascending: false })
        fail(error)
        return (data ?? []).map((row) => historyFromReceipt(receiptFromRow(row as Row)))
      },
      async receipt(id: string) {
        const { data, error } = await client
          .from('receipts')
          .select(
            'id, completed_at, pickup_label, dropoff_label, car, quoted_total_cents, hold_release_cents, tip_cents, driver_lines, operator_lines, approximate_routing',
          )
          .eq('id', id)
          .maybeSingle()
        fail(error)
        return data ? receiptFromRow(data as Row) : null
      },
    },
    driver: {
      async profile() {
        const { data, error } = await client
          .from('driver_profiles')
          .select(
            'first_name, accepts_pets, pet_fee_cents, pet_cleaning_cap_cents, accepts_stops, max_stop_wait_minutes, minimum_rider_rating_milli, include_new_riders',
          )
          .maybeSingle()
        fail(error)
        return data ? driverProfileFromRow(data as Row) : null
      },
      async saveProfile(patch: DriverProfileRecord) {
        const userId = await requireUserId(client)
        const row = {
          user_id: userId,
          first_name: patch.firstName,
          accepts_pets: patch.acceptsPets,
          pet_fee_cents: patch.petFeeCents,
          pet_cleaning_cap_cents: patch.petCleaningCapCents,
          accepts_stops: patch.acceptsStops,
          max_stop_wait_minutes: patch.maxStopWaitMinutes,
          minimum_rider_rating_milli: patch.minimumRiderRating === null ? null : Math.round(patch.minimumRiderRating * 1000),
          include_new_riders: patch.includeNewRiders,
          updated_at: new Date().toISOString(),
        }
        const { data, error } = await client
          .from('driver_profiles')
          .upsert(row)
          .select(
            'first_name, accepts_pets, pet_fee_cents, pet_cleaning_cap_cents, accepts_stops, max_stop_wait_minutes, minimum_rider_rating_milli, include_new_riders',
          )
          .single()
        fail(error)
        return driverProfileFromRow(data as Row)
      },
      async vehicle() {
        const { data, error } = await client
          .from('vehicles')
          .select(
            'wheelchair_accessible, wav_verified, carries_folding_wheelchair, make, model, color, model_year, plate, seats',
          )
          .maybeSingle()
        fail(error)
        return data ? vehicleFromRow(data as Row) : null
      },
      async saveVehicle(patch: VehicleRecord) {
        const userId = await requireUserId(client)
        const existing = await client.from('vehicles').select('id').maybeSingle()
        fail(existing.error)
        const columns = {
          make: patch.make,
          model: patch.model,
          color: patch.color,
          model_year: patch.modelYear,
          plate: patch.plate,
          seats: patch.seats,
          wheelchair_accessible: patch.wheelchairAccessible,
          carries_folding_wheelchair: patch.carriesFoldingWheelchair,
        }
        const written = existing.data
          ? await client
              .from('vehicles')
              .update(columns)
              .eq('driver_user_id', userId)
              .select(
                'wheelchair_accessible, wav_verified, carries_folding_wheelchair, make, model, color, model_year, plate, seats',
              )
              .single()
          : await client
              .from('vehicles')
              .insert({ ...columns, driver_user_id: userId, wav_verified: false })
              .select(
                'wheelchair_accessible, wav_verified, carries_folding_wheelchair, make, model, color, model_year, plate, seats',
              )
              .single()
        fail(written.error)
        return vehicleFromRow(written.data as Row)
      },
      async rates() {
        const { data, error } = await client
          .from('driver_rates')
          .select(
            'per_mile_microcents, per_minute_microcents, minimum_fare_cents, pickup_grace_minutes, max_extra_pickup_wait_minutes',
          )
          .maybeSingle()
        fail(error)
        return data ? ratesFromRow(data as Row) : null
      },
      async saveRates(rates: DriverRatesRecord) {
        assertPublishableRates(rates)
        const userId = await requireUserId(client)
        const { data, error } = await client
          .from('driver_rates')
          .upsert({
            user_id: userId,
            per_mile_microcents: rates.perMileMicrocents,
            per_minute_microcents: rates.perMinuteMicrocents,
            minimum_fare_cents: rates.minimumFareCents,
            pickup_grace_minutes: rates.pickupGraceMinutes ?? 2,
            max_extra_pickup_wait_minutes: rates.maxExtraPickupWaitMinutes ?? 10,
            updated_at: new Date().toISOString(),
          })
          .select(
            'per_mile_microcents, per_minute_microcents, minimum_fare_cents, pickup_grace_minutes, max_extra_pickup_wait_minutes',
          )
          .single()
        fail(error)
        return ratesFromRow(data as Row)
      },
      async earnings() {
        const { data, error } = await client
          .from('driver_earnings')
          .select('id, occurred_at, route_label, cents')
          .order('occurred_at', { ascending: false })
        fail(error)
        return (data ?? []).map((row) => earningFromRow(row as Row))
      },
      async applyToDrive() {
        const { data, error } = await client.rpc('apply_to_drive')
        fail(error)
        return roleFromRpc(data)
      },
      async bookedDriver(tripId: string) {
        const { data, error } = await client
          .from('rider_trip_driver')
          .select('trip_id, first_name, make, model, color, plate, driver_photo_path, vehicle_photo_path')
          .eq('trip_id', tripId)
          .maybeSingle()
        fail(error)
        return data ? bookedDriverFromRow(data as Row) : null
      },
    },
  }
}
