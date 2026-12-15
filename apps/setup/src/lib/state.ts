import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { assertGitignored } from './env.ts'
import { DEFAULT_ROUTING, DEFAULT_SEARCH, DEFAULT_TILES } from './maps.ts'
import { findSecret, redact } from './redact.ts'

export const STEP_IDS = ['admin', 'connect', 'brand', 'maps', 'launch'] as const
export type StepId = (typeof STEP_IDS)[number]
export type StepStatus = 'pending' | 'in_progress' | 'done' | 'skipped' | 'error'

export interface StepRecord {
  status: StepStatus
  updatedAt: string
  error?: string
  summary?: string
}

export interface SignInChoices {
  google: boolean
  emailMagicLink: boolean
  apple: boolean
}

export interface WizardState {
  version: 1
  current: StepId
  steps: Record<StepId, StepRecord>
  signIn: SignInChoices
  admin: {
    email: string
    userId: string
    factorId: string
    credentialsStored: boolean
    totpVerified: boolean
  }
  supabase: {
    connected: boolean
    projectRef: string
    organizationSlug: string
    organizations: Array<{ slug: string; name: string }>
    migrationsApplied: string[]
  }
  stripe: {
    connected: boolean
    accountId: string
  }
  host: {
    provider: '' | 'cloudflare' | 'netlify' | 'github-pages'
    connected: boolean
    accountLabel: string
  }
  google: {
    clientId: string
    validated: boolean
  }
  maps: {
    tiles: string
    routing: string
    search: string
  }
}

export function isStepId(value: string): value is StepId {
  return (STEP_IDS as readonly string[]).includes(value)
}

function blankStep(now: string): StepRecord {
  return { status: 'pending', updatedAt: now }
}

export function initialState(now: string, signIn?: SignInChoices): WizardState {
  return {
    version: 1,
    current: 'admin',
    steps: {
      admin: blankStep(now),
      connect: blankStep(now),
      brand: blankStep(now),
      maps: blankStep(now),
      launch: blankStep(now),
    },
    signIn: signIn ?? { google: true, emailMagicLink: true, apple: false },
    admin: { email: '', userId: '', factorId: '', credentialsStored: false, totpVerified: false },
    supabase: { connected: false, projectRef: '', organizationSlug: '', organizations: [], migrationsApplied: [] },
    stripe: { connected: false, accountId: '' },
    host: { provider: '', connected: false, accountLabel: '' },
    google: { clientId: '', validated: false },
    maps: { tiles: DEFAULT_TILES, routing: DEFAULT_ROUTING, search: DEFAULT_SEARCH },
  }
}

export function statePath(root: string): string {
  return join(root, '.setup', 'state.json')
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Fill missing fields so a wizard resumed after an upgrade still opens. */
export function normalizeState(value: unknown, now: string): WizardState {
  const raw = asObject(value)
  if (raw.version !== undefined && raw.version !== 1) {
    throw new Error('This .setup/state.json is from a newer wizard. Update the code, or move that file aside.')
  }
  const base = initialState(now)
  const steps = asObject(raw.steps)
  for (const id of STEP_IDS) {
    const step = asObject(steps[id])
    const status = step.status
    base.steps[id] = {
      status:
        status === 'done' || status === 'skipped' || status === 'error' || status === 'in_progress' || status === 'pending'
          ? status
          : 'pending',
      updatedAt: asString(step.updatedAt) || now,
      ...(asString(step.error) ? { error: asString(step.error) } : {}),
      ...(asString(step.summary) ? { summary: asString(step.summary) } : {}),
    }
  }
  const signIn = asObject(raw.signIn)
  base.signIn = {
    google: asBool(signIn.google, true),
    emailMagicLink: asBool(signIn.emailMagicLink, true),
    apple: asBool(signIn.apple, false),
  }
  const admin = asObject(raw.admin)
  base.admin = {
    email: asString(admin.email),
    userId: asString(admin.userId),
    factorId: asString(admin.factorId),
    credentialsStored: asBool(admin.credentialsStored, false),
    totpVerified: asBool(admin.totpVerified, false),
  }
  const supabase = asObject(raw.supabase)
  const organizations = Array.isArray(supabase.organizations) ? supabase.organizations : []
  base.supabase = {
    connected: asBool(supabase.connected, false),
    projectRef: asString(supabase.projectRef),
    organizationSlug: asString(supabase.organizationSlug),
    organizations: organizations
      .map((item) => asObject(item))
      .map((item) => ({ slug: asString(item.slug), name: asString(item.name) || 'Organization' }))
      .filter((item) => item.slug),
    migrationsApplied: Array.isArray(supabase.migrationsApplied)
      ? supabase.migrationsApplied.filter((name): name is string => typeof name === 'string')
      : [],
  }
  const stripe = asObject(raw.stripe)
  base.stripe = { connected: asBool(stripe.connected, false), accountId: asString(stripe.accountId) }
  const host = asObject(raw.host)
  const provider = host.provider
  base.host = {
    provider: provider === 'cloudflare' || provider === 'netlify' || provider === 'github-pages' ? provider : '',
    connected: asBool(host.connected, false),
    accountLabel: asString(host.accountLabel),
  }
  const google = asObject(raw.google)
  base.google = { clientId: asString(google.clientId), validated: asBool(google.validated, false) }
  const maps = asObject(raw.maps)
  base.maps = {
    tiles: asString(maps.tiles) || base.maps.tiles,
    routing: asString(maps.routing) || base.maps.routing,
    search: asString(maps.search) || base.maps.search,
  }
  base.current = isStepId(asString(raw.current)) ? (asString(raw.current) as StepId) : resumeStep(base)
  assertStateClean(base)
  return base
}

export function assertStateClean(state: WizardState): void {
  const found = findSecret(JSON.stringify(state))
  if (found) throw new Error('Refusing to save wizard state because it contains a secret.')
}

export function loadState(root: string, now: string): WizardState {
  const path = statePath(root)
  if (!existsSync(path)) return initialState(now)
  return normalizeState(JSON.parse(readFileSync(path, 'utf8')) as unknown, now)
}

export function saveState(root: string, state: WizardState): void {
  assertStateClean(state)
  assertGitignored(root, '.setup/state.json')
  const dir = join(root, '.setup')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  const path = statePath(root)
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
  chmodSync(path, 0o600)
}

export function resumeStep(state: WizardState): StepId {
  return STEP_IDS.find((id) => state.steps[id].status !== 'done' && state.steps[id].status !== 'skipped') ?? 'launch'
}

export function withStep(
  state: WizardState,
  step: StepId,
  status: StepStatus,
  now: string,
  extra?: { error?: string; summary?: string },
  secrets: readonly string[] = [],
): WizardState {
  const error = extra?.error ? redact(extra.error, secrets) : undefined
  if (error && findSecret(error)) throw new Error('Refusing to record an error that still contains a secret.')
  const next: WizardState = {
    ...state,
    current: status === 'done' || status === 'skipped' ? nextOpen({ ...state, steps: { ...state.steps, [step]: { ...state.steps[step], status } } }, step) : step,
    steps: {
      ...state.steps,
      [step]: {
        status,
        updatedAt: now,
        ...(error ? { error } : {}),
        ...(extra?.summary ? { summary: extra.summary } : {}),
      },
    },
  }
  assertStateClean(next)
  return next
}

function nextOpen(state: WizardState, from: StepId): StepId {
  const start = STEP_IDS.indexOf(from) + 1
  for (let index = start; index < STEP_IDS.length; index += 1) {
    const id = STEP_IDS[index]
    if (id && state.steps[id].status !== 'done' && state.steps[id].status !== 'skipped') return id
  }
  return from
}

export function skipStep(state: WizardState, step: StepId, now: string): WizardState {
  return withStep(state, step, 'skipped', now, { summary: 'Skipped' })
}

export function goToStep(state: WizardState, step: StepId): WizardState {
  return { ...state, current: step }
}
