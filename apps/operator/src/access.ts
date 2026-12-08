/** Server claim `app_metadata.operator_role`. Never read this from user_metadata. */
export type OperatorRole = 'operator_admin' | 'operator_support'

export type Assurance = 'aal1' | 'aal2'

export type OperatorArea = 'dashboard' | 'rates' | 'fees' | 'approvals' | 'disputes'

/** Writes that the audit trigger records. Support cannot perform these. */
export type PrivilegedAction = 'rates.update' | 'fees.update' | 'approvals.update' | 'disputes.resolve'

export type GateStep = 'denied' | 'enroll' | 'challenge' | 'desk'

const roles: readonly OperatorRole[] = ['operator_admin', 'operator_support']

export function operatorRoleFromClaim(claim: unknown): OperatorRole | null {
  return roles.includes(claim as OperatorRole) ? (claim as OperatorRole) : null
}

/**
 * Role comes from app_metadata only. A client can edit user_metadata, so a
 * matching key there does not grant access.
 */
export function operatorRoleFromUser(user: {
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}): OperatorRole | null {
  return operatorRoleFromClaim(user.app_metadata?.operator_role)
}

export function sessionGate(input: {
  role: OperatorRole | null
  aal: string | null
  hasVerifiedFactor: boolean
}): GateStep {
  if (!input.role) return 'denied'
  if (input.aal === 'aal2') return 'desk'
  return input.hasVerifiedFactor ? 'challenge' : 'enroll'
}

export function canView(role: OperatorRole | null, aal: string | null, _area: OperatorArea): boolean {
  return (role === 'operator_admin' || role === 'operator_support') && aal === 'aal2'
}

export function canPerform(role: OperatorRole | null, aal: string | null, action: PrivilegedAction): boolean {
  if (role !== 'operator_admin' || aal !== 'aal2') return false
  return (
    action === 'rates.update' ||
    action === 'fees.update' ||
    action === 'approvals.update' ||
    action === 'disputes.resolve'
  )
}

export interface AuditRecord {
  operatorRole: OperatorRole
  /** Matches public.log_operator_change: table name, a dot, and the SQL verb. */
  action: string
  target: string
}

const sqlAction: Record<PrivilegedAction, string> = {
  'rates.update': 'operator_rates.update',
  'fees.update': 'operator_fees.update',
  'approvals.update': 'driver_approvals.update',
  'disputes.resolve': 'disputes.update',
}

/** The shape the database trigger writes. The client cannot insert this row. */
export function auditRecord(role: OperatorRole, action: PrivilegedAction): AuditRecord {
  const recorded = sqlAction[action]
  return { operatorRole: role, action: recorded, target: recorded.split('.')[0] ?? recorded }
}
