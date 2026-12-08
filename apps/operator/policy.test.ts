import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('operator access migration', () => {
  const sql = readFileSync(resolve(process.cwd(), '../../supabase/migrations/20261208180000_operator_access.sql'), 'utf8')

  it('requires the server role claim and aal2, and does not trust user_metadata', () => {
    expect(sql).toContain("auth.jwt() -> 'app_metadata' ->> 'operator_role'")
    const roleFn = sql.slice(sql.indexOf('function public.operator_role'), sql.indexOf('function public.is_operator'))
    expect(roleFn).not.toContain('user_metadata')
    expect(sql).toContain("public.operator_role() in ('operator_admin', 'operator_support')")
    expect(sql).toContain("coalesce(auth.jwt() ->> 'aal', '') = 'aal2'")
    expect(sql).toContain("public.operator_role() = 'operator_admin'")
  })

  it('lets support read and lets only an admin write rates, fees, approvals, and disputes', () => {
    const policy = (name: string) => {
      const start = sql.indexOf(`create policy ${name}`)
      const next = sql.indexOf('create policy', start + 1)
      return sql.slice(start, next === -1 ? undefined : next)
    }
    for (const name of ['operator_rates_read', 'operator_fees_read', 'driver_approvals_read', 'disputes_read']) {
      expect(policy(name)).toContain('public.is_operator()')
      expect(policy(name)).not.toContain('public.is_operator_admin()')
    }
    for (const name of ['operator_rates_update', 'operator_fees_update', 'driver_approvals_update', 'disputes_update']) {
      expect(policy(name)).toContain('public.is_operator_admin()')
      expect(policy(name)).not.toContain('public.is_operator()')
    }
  })

  it('logs privileged changes from a trigger and does not grant clients an audit insert', () => {
    expect(sql).toContain('create trigger operator_rates_audit')
    expect(sql).toContain('create trigger operator_fees_audit')
    expect(sql).toContain('create trigger driver_approvals_audit')
    expect(sql).toContain('create trigger disputes_audit')
    expect(sql).toContain("tg_table_name || '.' || lower(tg_op)")
    expect(sql).toContain('grant select on public.operator_audit to authenticated')
    expect(sql).not.toContain('grant insert on public.operator_audit')
    expect(sql).toContain("raise exception 'operator change refused'")
  })
})
