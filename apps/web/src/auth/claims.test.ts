import { describe, expect, it } from 'vitest'
import { appRoleFromUser } from './claims'

describe('app role claim', () => {
  it('reads the role from app_metadata', () => {
    expect(appRoleFromUser({ app_metadata: { app_role: 'driver' } })).toBe('driver')
    expect(appRoleFromUser({ app_metadata: { app_role: 'pending_driver' } })).toBe('pending_driver')
    expect(appRoleFromUser({ app_metadata: { app_role: 'rider' } })).toBe('rider')
  })

  it('ignores a role written in user_metadata', () => {
    expect(
      appRoleFromUser({
        app_metadata: { app_role: 'rider' },
        user_metadata: { app_role: 'driver' },
      }),
    ).toBe('rider')
    expect(appRoleFromUser({ user_metadata: { app_role: 'driver' } })).toBe('rider')
  })

  it('treats an unknown claim as a rider', () => {
    expect(appRoleFromUser({ app_metadata: { app_role: 'staff' } })).toBe('rider')
    expect(appRoleFromUser({})).toBe('rider')
  })
})
