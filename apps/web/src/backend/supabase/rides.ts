import type { SupabaseClient } from '@supabase/supabase-js'
import type { LngLat } from '../../domain/geo'
import type { Place } from '../../data/types'

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

async function accessToken(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getSession()
  fail(error)
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in required')
  return token
}

export async function ridesAction<T>(
  client: SupabaseClient,
  supabaseUrl: string,
  action: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const token = await accessToken(client)
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/rides`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      apikey: (client as unknown as { supabaseKey?: string }).supabaseKey ?? '',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ action, ...body }),
  })
  const payload = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(payload.error ?? 'Ride request failed')
  return payload
}

export async function ridesActionWithKey<T>(
  client: SupabaseClient,
  config: { supabaseUrl: string; supabaseAnonKey: string },
  action: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const token = await accessToken(client)
  const response = await fetch(`${config.supabaseUrl.replace(/\/$/, '')}/functions/v1/rides`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      apikey: config.supabaseAnonKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ action, ...body }),
  })
  const payload = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(payload.error ?? 'Ride request failed')
  return payload
}

export function subscribeTripStatus(
  client: SupabaseClient,
  tripId: string,
  onChange: () => void,
): () => void {
  const channel = client
    .channel(`trip-status-${tripId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'party_trip_status', filter: `trip_id=eq.${tripId}` },
      () => onChange(),
    )
    .subscribe()
  return () => {
    void client.removeChannel(channel)
  }
}

export function subscribeDriverOffers(
  client: SupabaseClient,
  driverUserId: string,
  onChange: () => void,
): () => void {
  const channel = client
    .channel(`ride-offers-${driverUserId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'ride_offers', filter: `driver_user_id=eq.${driverUserId}` },
      () => onChange(),
    )
    .subscribe()
  return () => {
    void client.removeChannel(channel)
  }
}

export type LiveTripPayload = {
  id: string
  status: string
  option: Record<string, unknown>
  plate: string
  firstName: string
  riderFirstName: string
  make: string
  model: string
  color: string
  driverPhotoPath: string
  vehiclePhotoPath: string
  leg: 'to-pickup' | 'on-trip'
  driver: LngLat | null
  driverStart: LngLat | null
  driverPhotoUrl?: string
  vehiclePhotoUrl?: string
  pickupPoint: LngLat
  dropoffPoint: LngLat
  pickupLabel: string
  dropoffLabel: string
  quotedTotalCents: number
  route: LngLat[]
}

export type LiveOfferPayload = {
  id: string
  trip_id: string
  rider_first_name: string
  pickup_label: string
  dropoff_label: string
  pickup_lat: number
  pickup_lng: number
  fare_cents: number
  pickup_minutes: number
  status: string
  grace_ends_at: string
}

export type QuotePlace = Pick<Place, 'name' | 'subtitle' | 'lat' | 'lng'>
