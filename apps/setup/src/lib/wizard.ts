import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createOperatorAdmin, verifyOperatorFactor } from './admin.ts'
import { decodeLogo } from './brand.ts'
import { applyOperatorPatch, configPath, extractOperatorFields, writeOperatorConfig, type ConfigPatch } from './config-writer.ts'
import { readEnv, secretValues, writeEnv } from './env.ts'
import { checkCloudflare, checkGitHub, checkNetlify, createNetlifySite } from './hosts.ts'
import { deployPlanFor, nativeSetupLines, storeChecklist } from './launch.ts'
import { licenseWarnings, loadMapsRegistry, MAP_SECRET_ENV, mapKeyError, requiredMapSecrets } from './maps.ts'
import { loadRegionRegistry, regionChoices } from './regions.ts'
import {
  goToStep,
  initialState,
  loadState,
  saveState,
  skipStep,
  statePath,
  withStep,
  type SignInChoices,
  type StepId,
  type WizardState,
} from './state.ts'
import { assertStripePublishable, assertStripeSecret, checkStripeSecret } from './stripe.ts'
import {
  createProject,
  exchangeSupabaseCode,
  fetchKeys,
  listOrganizations,
  migrationFiles,
  projectCreateBody,
  projectStatus,
  runMigration,
  supabaseAuthorizeUrl,
} from './supabase.ts'
import { verifyTotp } from './totp.ts'
import {
  appleSignInWarning,
  contrastRatio,
  StepError,
  timezoneChoices,
  validateAppName,
  validateDescription,
  validateDomain,
  validateEmail,
  validateGoogleClientId,
  validateHex,
  validatePassword,
  validateRegionId,
  validateShortName,
  validateSignIn,
  validateTimezone,
} from './validators.ts'

export interface WizardIo {
  root: string
  fetchImpl?: typeof fetch
  now?: () => Date
}

function fetchOf(io: WizardIo): typeof fetch {
  return io.fetchImpl ?? fetch
}

function nowIso(io: WizardIo): string {
  return (io.now ?? (() => new Date()))().toISOString()
}

function secrets(root: string): string[] {
  return secretValues(root)
}

export function openState(root: string, now: string): WizardState {
  if (!existsSync(statePath(root))) {
    const fields = extractOperatorFields(readFileSync(configPath(root), 'utf8'))
    const state = initialState(now, { google: fields.google, emailMagicLink: fields.emailMagicLink, apple: fields.apple })
    state.maps = { tiles: fields.mapsTiles, routing: fields.mapsRouting, search: fields.mapsSearch }
    return state
  }
  return loadState(root, now)
}

function persist(root: string, state: WizardState): WizardState {
  saveState(root, state)
  return state
}

export function bootstrap(io: WizardIo) {
  const now = nowIso(io)
  const state = openState(io.root, now)
  const fields = extractOperatorFields(readFileSync(configPath(io.root), 'utf8'))
  const host = state.host.provider || 'cloudflare'
  const plan = deployPlanFor({
    domain: fields.domain,
    placement: fields.opsPlacement,
    subdomain: fields.opsSubdomain,
    path: fields.opsPath,
    host,
  })
  return {
    ok: true as const,
    state,
    regions: regionChoices(),
    timezones: timezoneChoices(fields.timezone),
    brand: fields,
    warning: appleSignInWarning(state.signIn),
    mapWarnings: licenseWarnings(state.maps),
    mapKeysPresent: MAP_SECRET_ENV.filter((key) => readEnv(io.root).get(key)),
    contrast: contrastRatio(fields.onAccent, fields.accent),
    checklist: storeChecklist(state.signIn),
    deploy: { note: plan.note, sites: plan.sites, combined: plan.combined },
    native: nativeSetupLines(),
    guides: {
      supabaseToken: 'https://supabase.com/dashboard/account/tokens',
      supabaseOauth: 'https://supabase.com/dashboard/org/_/apps',
      stripe: 'https://dashboard.stripe.com/test/apikeys',
      google: 'https://console.cloud.google.com/apis/credentials',
      googleDocs: 'https://supabase.com/docs/guides/auth/social-login/auth-google',
      apple: 'https://developer.apple.com/account/resources/identifiers/list/serviceId',
      appleRule: 'https://developer.apple.com/app-store/review/guidelines/#sign-in-with-apple',
      cloudflare: 'https://dash.cloudflare.com/profile/api-tokens',
      netlify: 'https://app.netlify.com/user/applications#personal-access-tokens',
      github: 'https://github.com/settings/tokens',
    },
  }
}

export function skip(io: WizardIo, step: StepId): WizardState {
  return persist(io.root, skipStep(openState(io.root, nowIso(io)), step, nowIso(io)))
}

export function goto(io: WizardIo, step: StepId): WizardState {
  const state = goToStep(openState(io.root, nowIso(io)), step)
  return persist(io.root, state)
}

function requireSignIn(signIn: SignInChoices): SignInChoices {
  const error = validateSignIn(signIn)
  if (error) throw new StepError(error, 'signin')
  return signIn
}

export function saveAdmin(io: WizardIo, input: { email: string; password?: string; confirm?: string; signIn: SignInChoices }) {
  const emailError = validateEmail(input.email)
  if (emailError) throw new StepError(emailError, 'email')
  const signIn = requireSignIn(input.signIn)
  const now = nowIso(io)
  let state = openState(io.root, now)
  const password = input.password ?? ''
  if (password || !state.admin.credentialsStored) {
    if (password !== (input.confirm ?? password)) throw new StepError('Those passwords do not match.', 'password')
    const passwordError = validatePassword(password, input.email)
    if (passwordError) throw new StepError(passwordError, 'password')
    writeEnv(io.root, { SETUP_ADMIN_PASSWORD: password })
  }
  writeOperatorConfig(io.root, { auth: { providers: signIn } })
  state = {
    ...state,
    signIn,
    admin: { ...state.admin, email: input.email.trim(), credentialsStored: true },
  }
  state = withStep(state, 'admin', state.admin.totpVerified ? 'done' : 'in_progress', now, {
    summary: state.admin.totpVerified ? 'Admin authenticator verified' : 'Credentials saved locally',
  }, secrets(io.root))
  persist(io.root, state)
  return { ok: true as const, state, warning: appleSignInWarning(signIn) }
}

function requireAdminSecrets(root: string, state: WizardState): { password: string; url: string; serviceRole: string; anon: string } {
  const env = readEnv(root)
  const password = env.get('SETUP_ADMIN_PASSWORD') ?? ''
  const url = env.get('SUPABASE_URL') ?? ''
  const serviceRole = env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const anon = env.get('SUPABASE_ANON_KEY') ?? ''
  if (!state.admin.credentialsStored || !password) {
    throw new StepError('Save the admin email and password first. The password stays in the local .env file.', 'admin_missing')
  }
  if (!url || !serviceRole || !anon) {
    throw new StepError('Connect Supabase first. The authenticator is enrolled on that project, then this step checks a code.', 'supabase_first')
  }
  return { password, url, serviceRole, anon }
}

export async function enrollAdmin(io: WizardIo) {
  const now = nowIso(io)
  const state = openState(io.root, now)
  const creds = requireAdminSecrets(io.root, state)
  if (state.admin.totpVerified) return { ok: true as const, alreadyVerified: true, state }
  const enrolled = await createOperatorAdmin({
    url: creds.url,
    serviceRole: creds.serviceRole,
    anonKey: creds.anon,
    email: state.admin.email,
    password: creds.password,
    fetchImpl: fetchOf(io),
  })
  if (enrolled.alreadyVerified) {
    writeEnv(io.root, { SETUP_ADMIN_PASSWORD: null, SETUP_ADMIN_TOTP_SECRET: null })
    rmQuiet(qrPath(io.root))
    const done = withStep(
      { ...state, admin: { ...state.admin, userId: enrolled.userId, factorId: enrolled.factorId, totpVerified: true } },
      'admin',
      'done',
      now,
      { summary: 'Existing authenticator kept' },
      secrets(io.root),
    )
    persist(io.root, done)
    return { ok: true as const, alreadyVerified: true, state: done }
  }
  writeEnv(io.root, { SETUP_ADMIN_TOTP_SECRET: enrolled.secret })
  writePrivate(qrPath(io.root), enrolled.qr)
  const next = withStep(
    { ...state, admin: { ...state.admin, userId: enrolled.userId, factorId: enrolled.factorId } },
    'admin',
    'in_progress',
    now,
    { summary: 'Scan the authenticator code' },
    secrets(io.root),
  )
  persist(io.root, next)
  return { ok: true as const, alreadyVerified: false, factorId: enrolled.factorId, qr: enrolled.qr, secret: enrolled.secret, state: next }
}

export function adminQr(io: WizardIo): { qr: string; secret: string } {
  const state = openState(io.root, nowIso(io))
  if (state.admin.totpVerified) return { qr: '', secret: '' }
  const env = readEnv(io.root)
  const path = qrPath(io.root)
  return {
    qr: existsSync(path) ? readFileSync(path, 'utf8') : '',
    secret: env.get('SETUP_ADMIN_TOTP_SECRET') ?? '',
  }
}

export async function verifyAdmin(io: WizardIo, code: string) {
  const now = nowIso(io)
  const state = openState(io.root, now)
  const creds = requireAdminSecrets(io.root, state)
  if (!state.admin.factorId) throw new StepError('Create the admin account before entering a code.', 'admin_factor')
  const secret = readEnv(io.root).get('SETUP_ADMIN_TOTP_SECRET') ?? ''
  if (secret && !verifyTotp(secret, code.trim())) {
    throw new StepError('That code does not match the authenticator. Wait for the next code and try again.', 'totp')
  }
  await verifyOperatorFactor({
    url: creds.url,
    anonKey: creds.anon,
    email: state.admin.email,
    password: creds.password,
    factorId: state.admin.factorId,
    code: code.trim(),
    fetchImpl: fetchOf(io),
  })
  writeEnv(io.root, { SETUP_ADMIN_PASSWORD: null, SETUP_ADMIN_TOTP_SECRET: null })
  rmQuiet(qrPath(io.root))
  const done = withStep(
    { ...state, admin: { ...state.admin, totpVerified: true } },
    'admin',
    'done',
    now,
    { summary: 'Authenticator verified' },
    secrets(io.root),
  )
  persist(io.root, done)
  return { ok: true as const, state: done }
}

export async function connectSupabaseToken(io: WizardIo, accessToken: string) {
  const token = accessToken.trim()
  if (token.length < 20) throw new StepError('Paste a Supabase access token.', 'supabase_token')
  writeEnv(io.root, { SUPABASE_ACCESS_TOKEN: token })
  const organizations = (await listOrganizations(token, fetchOf(io), secrets(io.root))).map((org) => ({
    slug: org.slug || org.id,
    name: org.name,
  }))
  const now = nowIso(io)
  const current = openState(io.root, now)
  const state = withStep(
    { ...current, supabase: { ...current.supabase, organizations } },
    'connect',
    'in_progress',
    now,
    { summary: 'Supabase token saved' },
    secrets(io.root),
  )
  persist(io.root, state)
  return { ok: true as const, organizations, state }
}

export function beginSupabaseOAuth(io: WizardIo, input: { clientId: string; clientSecret: string; redirectUri: string }) {
  const clientId = input.clientId.trim()
  const clientSecret = input.clientSecret.trim()
  if (!clientId || !clientSecret) throw new StepError('OAuth needs your own Supabase OAuth client id and secret.', 'supabase_oauth')
  writeEnv(io.root, { SUPABASE_OAUTH_CLIENT_SECRET: clientSecret })
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(16).toString('base64url')
  writePrivate(oauthPath(io.root), JSON.stringify({ state, verifier, redirectUri: input.redirectUri, clientId }))
  return { ok: true as const, url: supabaseAuthorizeUrl({ clientId, redirectUri: input.redirectUri, state, codeChallenge: challenge }) }
}

export async function finishSupabaseOAuth(io: WizardIo, input: { code: string; state: string }) {
  const pending = readOAuth(io.root)
  if (!pending || pending.state !== input.state) throw new StepError('That Supabase sign-in expired. Start it again.', 'supabase_oauth_state')
  const clientSecret = readEnv(io.root).get('SUPABASE_OAUTH_CLIENT_SECRET') ?? ''
  const exchanged = await exchangeSupabaseCode(
    { clientId: pending.clientId, clientSecret, code: input.code, redirectUri: pending.redirectUri, codeVerifier: pending.verifier },
    fetchOf(io),
  )
  writeEnv(io.root, {
    SUPABASE_ACCESS_TOKEN: exchanged.accessToken,
    ...(exchanged.refreshToken ? { SUPABASE_OAUTH_REFRESH_TOKEN: exchanged.refreshToken } : {}),
  })
  rmQuiet(oauthPath(io.root))
  return connectSupabaseToken(io, exchanged.accessToken)
}

export async function createSupabaseProject(
  io: WizardIo,
  input: { organizationSlug: string; name: string; regionGroup: 'americas' | 'emea' | 'apac' },
) {
  const token = readEnv(io.root).get('SUPABASE_ACCESS_TOKEN') ?? ''
  if (!token) throw new StepError('Connect Supabase with an access token or OAuth first.', 'supabase_token')
  if (!input.organizationSlug.trim()) throw new StepError('Choose a Supabase organization.', 'supabase_org')
  const group = input.regionGroup
  if (group !== 'americas' && group !== 'emea' && group !== 'apac') throw new StepError('Choose americas, emea, or apac.', 'supabase_region')
  const dbPassword = randomBytes(24).toString('base64url')
  writeEnv(io.root, { SUPABASE_DB_PASSWORD: dbPassword })
  const created = await createProject(
    token,
    projectCreateBody({
      name: input.name.trim() || 'Open Rideshare',
      organizationSlug: input.organizationSlug.trim(),
      dbPassword,
      regionGroup: group,
    }),
    fetchOf(io),
    secrets(io.root),
  )
  const now = nowIso(io)
  const state = {
    ...openState(io.root, now),
    supabase: {
      ...openState(io.root, now).supabase,
      projectRef: created.ref,
      organizationSlug: input.organizationSlug.trim(),
      connected: false,
    },
  }
  persist(io.root, withStep(state, 'connect', 'in_progress', now, { summary: 'Supabase project is provisioning' }, secrets(io.root)))
  return { ok: true as const, ref: created.ref, status: created.status, dbPassword }
}

export async function attachSupabaseProject(io: WizardIo, ref: string) {
  const clean = ref.trim()
  if (!/^[a-z0-9]{10,40}$/i.test(clean)) throw new StepError('Enter the project ref from the Supabase dashboard.', 'supabase_ref')
  const now = nowIso(io)
  const current = openState(io.root, now)
  persist(io.root, { ...current, supabase: { ...current.supabase, projectRef: clean } })
  return finishSupabase(io)
}

export async function finishSupabase(io: WizardIo) {
  const token = readEnv(io.root).get('SUPABASE_ACCESS_TOKEN') ?? ''
  const now = nowIso(io)
  const state = openState(io.root, now)
  if (!token || !state.supabase.projectRef) throw new StepError('Create a Supabase project or paste its ref first.', 'supabase_project')
  const status = await projectStatus(token, state.supabase.projectRef, fetchOf(io), secrets(io.root))
  if (status !== 'ACTIVE_HEALTHY') {
    return { ok: true as const, pending: true, status: status || 'provisioning', state }
  }
  const keys = await fetchKeys(token, state.supabase.projectRef, fetchOf(io), secrets(io.root))
  writeEnv(io.root, { SUPABASE_URL: keys.url, SUPABASE_ANON_KEY: keys.publicKey, SUPABASE_SERVICE_ROLE_KEY: keys.privilegedKey })
  writeOperatorConfig(io.root, { auth: { supabaseUrl: keys.url, supabaseAnonKey: keys.publicKey } })
  const dir = join(io.root, 'supabase', 'migrations')
  const applied = [...state.supabase.migrationsApplied]
  let current = state
  if (existsSync(dir)) {
    for (const migration of migrationFiles(dir)) {
      if (applied.includes(migration.name)) continue
      try {
        await runMigration(token, state.supabase.projectRef, migration.sql, fetchOf(io), secrets(io.root))
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Migration failed.'
        persist(io.root, withStep(current, 'connect', 'error', now, { error: `${migration.name}: ${message}` }, secrets(io.root)))
        throw new StepError(`${migration.name} failed. ${message}`, 'migration')
      }
      applied.push(migration.name)
      current = { ...current, supabase: { ...current.supabase, migrationsApplied: [...applied] } }
      persist(io.root, current)
    }
  }
  current = {
    ...current,
    supabase: { ...current.supabase, connected: true, migrationsApplied: applied },
  }
  current = withStep(current, 'connect', 'in_progress', now, { summary: 'Supabase project is ready' }, secrets(io.root))
  persist(io.root, current)
  return { ok: true as const, pending: false, status, state: current }
}

export async function connectStripe(io: WizardIo, input: { secretKey: string; publishableKey: string }) {
  assertStripeSecret(input.secretKey.trim())
  assertStripePublishable(input.publishableKey.trim())
  const account = await checkStripeSecret(input.secretKey.trim(), fetchOf(io))
  writeEnv(io.root, { STRIPE_SECRET_KEY: input.secretKey.trim(), STRIPE_PUBLISHABLE_KEY: input.publishableKey.trim() })
  writeOperatorConfig(io.root, { payments: { stripePublishableKey: input.publishableKey.trim() } })
  const now = nowIso(io)
  const state = withStep(
    { ...openState(io.root, now), stripe: { connected: true, accountId: account.id } },
    'connect',
    'in_progress',
    now,
    { summary: 'Stripe test keys checked' },
    secrets(io.root),
  )
  persist(io.root, state)
  return { ok: true as const, accountId: account.id, state }
}

export function slug(value: string): string {
  const base = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  return base || 'rideshare'
}

export async function connectHost(
  io: WizardIo,
  input: { provider: 'cloudflare' | 'netlify' | 'github-pages'; token?: string; accountId?: string; siteName?: string },
) {
  const now = nowIso(io)
  const fields = extractOperatorFields(readFileSync(configPath(io.root), 'utf8'))
  const token = (input.token ?? '').trim()
  let label = ''
  if (input.provider === 'github-pages') {
    if (token) {
      const user = await checkGitHub(token, fetchOf(io))
      writeEnv(io.root, { GITHUB_TOKEN: token })
      label = user.login
    } else label = 'GitHub Actions'
  } else if (input.provider === 'cloudflare') {
    if (!token) throw new StepError('Paste a Cloudflare API token.', 'cloudflare_token')
    const accounts = await checkCloudflare(token, fetchOf(io))
    const account = accounts.find((item) => item.id === input.accountId) ?? (accounts.length === 1 ? accounts[0] : undefined)
    if (!account) {
      writeEnv(io.root, { CLOUDFLARE_API_TOKEN: token })
      return { ok: true as const, chooseAccount: accounts.map((item) => ({ id: item.id, name: item.name })) }
    }
    const name = slug(input.siteName || fields.appName)
    writeEnv(io.root, {
      CLOUDFLARE_API_TOKEN: token,
      CLOUDFLARE_ACCOUNT_ID: account.id,
      CLOUDFLARE_RIDER_PROJECT: `${name}-rider`,
      CLOUDFLARE_OPS_PROJECT: `${name}-ops`,
      STATIC_HOST: 'cloudflare',
    })
    label = account.name
  } else {
    if (!token) throw new StepError('Paste a Netlify personal access token.', 'netlify_token')
    const user = await checkNetlify(token, fetchOf(io))
    const name = slug(input.siteName || fields.appName)
    const rider = await createNetlifySite(token, `${name}-rider`, fetchOf(io))
    const updates: Record<string, string> = {
      NETLIFY_AUTH_TOKEN: token,
      NETLIFY_RIDER_SITE_ID: rider.id,
      STATIC_HOST: 'netlify',
    }
    if (fields.opsPlacement === 'subdomain') {
      const ops = await createNetlifySite(token, `${name}-ops`, fetchOf(io))
      updates.NETLIFY_OPS_SITE_ID = ops.id
    }
    writeEnv(io.root, updates)
    label = user.label
  }
  const state = withStep(
    { ...openState(io.root, now), host: { provider: input.provider, connected: true, accountLabel: label } },
    'connect',
    'in_progress',
    now,
    { summary: `Static host: ${input.provider}` },
    secrets(io.root),
  )
  persist(io.root, state)
  return { ok: true as const, accountLabel: label, state }
}

export function connectGoogle(io: WizardIo, clientId: string) {
  const error = validateGoogleClientId(clientId)
  if (error) throw new StepError(error, 'google_client')
  const id = clientId.trim()
  writeOperatorConfig(io.root, { auth: { googleClientId: id } })
  const now = nowIso(io)
  const state = withStep(
    { ...openState(io.root, now), google: { clientId: id, validated: true } },
    'connect',
    'in_progress',
    now,
    { summary: 'Google client ID checked' },
  )
  persist(io.root, state)
  const ref = state.supabase.projectRef
  return {
    ok: true as const,
    state,
    redirectUri: ref ? `https://${ref}.supabase.co/auth/v1/callback` : 'https://<project-ref>.supabase.co/auth/v1/callback',
  }
}

export function finishConnect(io: WizardIo) {
  const now = nowIso(io)
  const state = openState(io.root, now)
  const any = state.supabase.connected || state.stripe.connected || state.host.connected || state.google.validated
  if (!any) throw new StepError('Connect a service, or skip this step.', 'connect_empty')
  const done = withStep(state, 'connect', 'done', now, { summary: 'Services saved' }, secrets(io.root))
  persist(io.root, done)
  return { ok: true as const, state: done }
}

export interface BrandInput {
  appName: string
  shortName: string
  description: string
  domain: string
  accent: string
  onAccent: string
  splash: string
  serviceAreaName: string
  serviceAreaDescription: string
  timezone: string
  regionId: string
}

export function saveBrand(io: WizardIo, input: BrandInput) {
  const checks = [
    validateAppName(input.appName),
    validateShortName(input.shortName),
    validateDescription(input.description),
    validateDomain(input.domain),
    validateHex(input.accent),
    validateHex(input.onAccent),
    validateHex(input.splash),
    validateTimezone(input.timezone),
    validateRegionId(input.regionId, regionChoices().map((region) => region.id)),
  ].find((error) => error)
  if (checks) throw new StepError(checks, 'brand')
  if (input.serviceAreaName.length > 80 || input.serviceAreaDescription.length > 200) {
    throw new StepError('Keep the service area name and note short.', 'brand')
  }
  const region = regionChoices().find((item) => item.id === input.regionId)
  const patch: ConfigPatch = {
    appName: input.appName.trim(),
    shortName: input.shortName.trim(),
    description: input.description.trim(),
    domain: input.domain.trim(),
    colors: { accent: input.accent.trim(), onAccent: input.onAccent.trim(), splash: input.splash.trim() },
    service: { timezone: input.timezone },
    region: input.regionId,
    serviceArea: {
      name: input.serviceAreaName.trim(),
      description: input.serviceAreaDescription.trim(),
      timezone: input.timezone,
    },
  }
  writeOperatorConfig(io.root, patch)
  const now = nowIso(io)
  const state = withStep(openState(io.root, now), 'brand', 'done', now, { summary: input.appName.trim() })
  persist(io.root, state)
  return {
    ok: true as const,
    state,
    regionNote: region?.note ?? '',
    contrastWarning: contrastRatio(input.onAccent, input.accent) < 4.5 ? 'That text color is hard to read on the accent. The app will adjust button text, and you can pick another pair.' : '',
  }
}

export function saveLogo(io: WizardIo, filename: string, dataBase64: string) {
  const logo = decodeLogo(filename, dataBase64)
  const path = join(io.root, 'apps/web/public/brand', logo.filename)
  writeFileSync(path, logo.bytes)
  writeOperatorConfig(io.root, { logo: `/brand/${logo.filename}` })
  return { ok: true as const, logo: `/brand/${logo.filename}` }
}

export function saveOps(io: WizardIo, input: { placement: 'subdomain' | 'path'; subdomain: string; path: string }) {
  const subdomain = input.subdomain.trim() || 'ops'
  const path = input.path.trim().startsWith('/') ? input.path.trim() : `/${input.path.trim() || 'ops'}`
  if (!/^[a-z0-9-]+$/.test(subdomain)) throw new StepError('The ops subdomain can use letters, numbers, and hyphens.', 'ops')
  if (!/^\/[a-z0-9/-]+$/.test(path)) throw new StepError('The ops path should look like /ops.', 'ops')
  writeOperatorConfig(io.root, { ops: { placement: input.placement, subdomain, path } })
  return { ok: true as const }
}

export function saveMaps(io: WizardIo, input: { tiles: string; routing: string; search: string; keys?: Record<string, string> }) {
  const choice = { tiles: input.tiles.trim(), routing: input.routing.trim(), search: input.search.trim() }
  const registry = loadMapsRegistry()
  if (!registry.tiles().some((provider) => provider.id === choice.tiles) || !registry.routing().some((provider) => provider.id === choice.routing) || !registry.search().some((provider) => provider.id === choice.search)) {
    throw new StepError('Choose a tiles, routing, and address search provider from the list.', 'maps')
  }
  const env = readEnv(io.root)
  const updates: Record<string, string> = {}
  for (const provider of requiredMapSecrets(choice, registry)) {
    const pasted = (input.keys?.[provider.secretEnv] ?? '').trim()
    if (pasted) {
      const keyError = mapKeyError(provider.secretEnv, pasted)
      if (keyError) throw new StepError(keyError, 'maps_key')
      updates[provider.secretEnv] = pasted
    } else if (!env.get(provider.secretEnv)) {
      throw new StepError(`Paste the ${provider.label} key. It is stored in .env and is not written to operator.config.ts.`, 'maps_key')
    }
  }
  if (Object.keys(updates).length > 0) writeEnv(io.root, updates)
  writeOperatorConfig(io.root, { maps: choice })
  const now = nowIso(io)
  const summary = `${choice.tiles}, ${choice.routing}, ${choice.search}`
  const state = withStep(
    { ...openState(io.root, now), maps: choice },
    'maps',
    'done',
    now,
    { summary },
    secrets(io.root),
  )
  persist(io.root, state)
  return { ok: true as const, state, warnings: licenseWarnings(choice, registry) }
}

export function launchView(io: WizardIo) {
  return bootstrap(io)
}

export function markLaunch(io: WizardIo, summary: string) {
  const now = nowIso(io)
  const state = withStep(openState(io.root, now), 'launch', 'done', now, { summary })
  persist(io.root, state)
  return state
}

/** Environment for scripts/deploy-static.ts. Host tokens stay. Admin and database secrets are removed. */
export function deployEnvironment(root: string): NodeJS.ProcessEnv {
  const state = openState(root, new Date().toISOString())
  if (!state.host.connected) throw new StepError('Connect a static host first, or skip launch.', 'host_missing')
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const [key, value] of readEnv(root)) env[key] = value
  if (state.host.provider) env.STATIC_HOST = state.host.provider
  for (const key of ['SETUP_ADMIN_PASSWORD', 'SETUP_ADMIN_TOTP_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_DB_PASSWORD', 'SUPABASE_ACCESS_TOKEN', 'STRIPE_SECRET_KEY', 'GOOGLE_CLIENT_SECRET', 'SUPABASE_OAUTH_CLIENT_SECRET', ...MAP_SECRET_ENV]) {
    delete env[key]
  }
  return env
}

export function assertAnswersHaveNoSecrets(text: string): void {
  if (/sk_(?:test|live)_|sb_secret_|ghp_|sbp_|pk\.eyJ|sk\.eyJ|AIza[0-9A-Za-z_-]{20,}/.test(text)) {
    throw new StepError('The answers file contains a secret. Put secrets in the environment, not in that file.', 'answers_secret')
  }
  const walk = (value: unknown, key = ''): void => {
    if (/token|secret|password|apikey/.test(key.toLowerCase()) && typeof value === 'string' && value.trim()) {
      throw new StepError('The answers file contains a secret field. Put secrets in the environment, not in that file.', 'answers_secret')
    }
    if (Array.isArray(value)) value.forEach((item) => walk(item))
    else if (value && typeof value === 'object') {
      for (const [child, nested] of Object.entries(value)) walk(nested, child)
    }
  }
  walk(JSON.parse(text) as unknown)
}

function qrPath(root: string): string {
  return join(root, '.setup', 'totp.svg')
}

function oauthPath(root: string): string {
  return join(root, '.setup', 'oauth.json')
}

function writePrivate(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true, mode: 0o700 })
  writeFileSync(path, text, { mode: 0o600 })
  chmodSync(path, 0o600)
}

function rmQuiet(path: string): void {
  rmSync(path, { force: true })
}

function readOAuth(root: string): { state: string; verifier: string; redirectUri: string; clientId: string } | null {
  const path = oauthPath(root)
  if (!existsSync(path)) return null
  const body = JSON.parse(readFileSync(path, 'utf8')) as { state?: string; verifier?: string; redirectUri?: string; clientId?: string }
  if (!body.state || !body.verifier || !body.redirectUri || !body.clientId) return null
  return { state: body.state, verifier: body.verifier, redirectUri: body.redirectUri, clientId: body.clientId }
}

export function previewPatch(source: string, patch: ConfigPatch): string {
  return applyOperatorPatch(source, patch)
}

export { loadRegionRegistry }
