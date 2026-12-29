import type { SupabaseClient } from '@supabase/supabase-js'
import type { LngLat } from '../../domain/geo'

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

/** Overwrites the driver's one current point. Does not append a history row. */
export async function upsertDriverPresence(client: SupabaseClient, point: LngLat): Promise<void> {
  const { data, error } = await client.auth.getSession()
  fail(error)
  const userId = data.session?.user.id
  if (!userId) return
  const written = await client.from('driver_presence').upsert(
    {
      driver_user_id: userId,
      latitude: point.lat,
      longitude: point.lng,
    },
    { onConflict: 'driver_user_id' },
  )
  fail(written.error)
}

export async function clearDriverPresence(client: SupabaseClient): Promise<void> {
  const { data, error } = await client.auth.getSession()
  fail(error)
  const userId = data.session?.user.id
  if (!userId) return
  const removed = await client.from('driver_presence').delete().eq('driver_user_id', userId)
  fail(removed.error)
}

export async function currentAccessToken(client: SupabaseClient): Promise<string | null> {
  const { data, error } = await client.auth.getSession()
  fail(error)
  return data.session?.access_token ?? null
}
