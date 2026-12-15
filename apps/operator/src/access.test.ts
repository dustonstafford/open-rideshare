import { describe, expect, it } from 'vitest'
import {
  auditRecord,
  canPerform,
  canView,
  operatorRoleFromUser,
  sessionGate,
} from './access'

describe('operator role gate', () => {
  it('reads the role from app_metadata and ignores a client-written user_metadata claim', () => {
    expect(operatorRoleFromUser({ app_metadata: { operator_role: 'operator_support' }, user_metadata: {} })).toBe('operator_support')
    expect(operatorRoleFromUser({ app_metadata: {}, user_metadata: { operator_role: 'operator_admin' } })).toBeNull()
    expect(operatorRoleFromUser({ app_metadata: { operator_role: 'rider' } })).toBeNull()
    expect(operatorRoleFromUser({ app_metadata: { operator_role: 'driver' } })).toBeNull()
  })

  it('sends a staff account without aal2 to enrollment or a challenge', () => {
    expect(sessionGate({ role: 'operator_admin', aal: 'aal1', hasVerifiedFactor: false })).toBe('enroll')
    expect(sessionGate({ role: 'operator_support', aal: null, hasVerifiedFactor: true })).toBe('challenge')
    expect(sessionGate({ role: 'operator_admin', aal: 'aal2', hasVerifiedFactor: true })).toBe('desk')
    expect(sessionGate({ role: null, aal: 'aal2', hasVerifiedFactor: true })).toBe('denied')
  })

  it('lets support view dashboards and disputes and blocks rate, fee, and approval changes', () => {
    for (const area of ['dashboard', 'rates', 'fees', 'approvals', 'disputes'] as const) {
      expect(canView('operator_support', 'aal2', area)).toBe(true)
      expect(canView('operator_support', 'aal1', area)).toBe(false)
      expect(canView(null, 'aal2', area)).toBe(false)
    }
    expect(canPerform('operator_support', 'aal2', 'rates.update')).toBe(false)
    expect(canPerform('operator_support', 'aal2', 'fees.update')).toBe(false)
    expect(canPerform('operator_support', 'aal2', 'approvals.update')).toBe(false)
    expect(canPerform('operator_support', 'aal2', 'disputes.resolve')).toBe(false)
  })

  it('lets an admin with aal2 change rates, fees, approvals, and disputes, and names the audit row', () => {
    expect(canPerform('operator_admin', 'aal2', 'rates.update')).toBe(true)
    expect(canPerform('operator_admin', 'aal1', 'rates.update')).toBe(false)
    expect(auditRecord('operator_admin', 'rates.update')).toEqual({
      operatorRole: 'operator_admin',
      action: 'operator_rates.update',
      target: 'operator_rates',
    })
    expect(auditRecord('operator_admin', 'fees.update').action).toBe('operator_fees.update')
    expect(auditRecord('operator_admin', 'approvals.update').action).toBe('driver_approvals.update')
    expect(auditRecord('operator_admin', 'disputes.resolve').action).toBe('disputes.update')
  })
})
