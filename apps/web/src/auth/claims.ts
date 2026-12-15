import type { AppRole } from './roles'

const roles: readonly AppRole[] = ['rider', 'pending_driver', 'driver']

export function appRoleFromClaim(claim: unknown): AppRole {
  return roles.includes(claim as AppRole) ? (claim as AppRole) : 'rider'
}

/**
 * The role is app_metadata.app_role. A client can edit user_metadata, so a
 * matching key there does not grant a role.
 */
export function appRoleFromUser(user: {
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}): AppRole {
  return appRoleFromClaim(user.app_metadata?.app_role)
}
