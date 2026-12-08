/** Claim stored on the Supabase JWT as `app_role`. Operator comes later. */
export type AppRole = 'rider' | 'pending_driver' | 'driver'

export function roleFromDriverStatus(status: 'none' | 'pending' | 'approved'): AppRole {
  if (status === 'approved') return 'driver'
  if (status === 'pending') return 'pending_driver'
  return 'rider'
}

export function isApprovedDriver(role: AppRole): boolean {
  return role === 'driver'
}
