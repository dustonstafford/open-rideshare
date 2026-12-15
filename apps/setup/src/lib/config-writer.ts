import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { findSecret, jwtRole } from './redact.ts'

export interface ConfigPatch {
  appName?: string
  shortName?: string
  description?: string
  domain?: string
  logo?: string
  colors?: { accent?: string; onAccent?: string; splash?: string }
  auth?: {
    supabaseUrl?: string
    supabaseAnonKey?: string
    googleClientId?: string
    providers?: { google?: boolean; emailMagicLink?: boolean; apple?: boolean }
  }
  payments?: { stripePublishableKey?: string }
  service?: { timezone?: string }
  region?: string
  maps?: { tiles?: string; routing?: string; search?: string }
  serviceArea?: { name?: string; description?: string; timezone?: string }
  ops?: { placement?: 'subdomain' | 'path'; subdomain?: string; path?: string }
}

interface Prop {
  key: string
  valueStart: number
  valueEnd: number
  nested: Prop[] | null
}

const WRITABLE = new Set([
  'appName',
  'shortName',
  'description',
  'domain',
  'logo',
  'colors.accent',
  'colors.onAccent',
  'colors.splash',
  'auth.supabaseUrl',
  'auth.supabaseAnonKey',
  'auth.googleClientId',
  'auth.providers.google',
  'auth.providers.emailMagicLink',
  'auth.providers.apple',
  'payments.stripePublishableKey',
  'service.timezone',
  'region',
  'maps.tiles',
  'maps.routing',
  'maps.search',
  'serviceArea.name',
  'serviceArea.description',
  'serviceArea.timezone',
  'ops.placement',
  'ops.subdomain',
  'ops.path',
])

export function configPath(root: string): string {
  return join(root, 'apps/web/operator.config.ts')
}

export function quoteTs(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

function unquote(literal: string): string {
  const quote = literal[0]
  if ((quote !== "'" && quote !== '"') || literal.at(-1) !== quote) return literal
  const body = literal.slice(1, -1)
  return body.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\')
}

function skipString(source: string, index: number): number {
  const quote = source[index]
  let i = index + 1
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2
      continue
    }
    if (source[i] === quote) return i + 1
    i += 1
  }
  throw new Error('operator.config.ts has an unclosed string.')
}

function skipSpaceAndComments(source: string, index: number): number {
  let i = index
  while (i < source.length) {
    if (/\s/.test(source[i] ?? '')) {
      i += 1
      continue
    }
    if (source[i] === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i += 1
      continue
    }
    if (source[i] === '/' && source[i + 1] === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1
      i += 2
      continue
    }
    break
  }
  return i
}

function parseObject(source: string, openBrace: number): { end: number; props: Prop[] } {
  const props: Prop[] = []
  let i = openBrace + 1
  while (i < source.length) {
    i = skipSpaceAndComments(source, i)
    if (source[i] === ',') {
      i += 1
      continue
    }
    if (source[i] === '}') return { end: i + 1, props }
    let key = ''
    if (source[i] === "'" || source[i] === '"') {
      const end = skipString(source, i)
      key = unquote(source.slice(i, end))
      i = end
    } else {
      const start = i
      while (i < source.length && /[\w$]/.test(source[i] ?? '')) i += 1
      key = source.slice(start, i)
    }
    if (!key) throw new Error('operator.config.ts has an object entry without a key.')
    i = skipSpaceAndComments(source, i)
    if (source[i] !== ':') throw new Error(`Expected a colon after ${key} in operator.config.ts.`)
    i = skipSpaceAndComments(source, i + 1)
    const valueStart = i
    if (source[i] === '{') {
      const child = parseObject(source, i)
      props.push({ key, valueStart, valueEnd: child.end, nested: child.props })
      i = child.end
      continue
    }
    if (source[i] === "'" || source[i] === '"') {
      i = skipString(source, i)
      props.push({ key, valueStart, valueEnd: i, nested: null })
      continue
    }
    while (i < source.length && source[i] !== ',' && source[i] !== '\n' && source[i] !== '}') i += 1
    props.push({ key, valueStart, valueEnd: i, nested: null })
  }
  throw new Error('operator.config.ts has an unclosed operator object.')
}

function operatorObject(source: string): { props: Prop[] } {
  const marker = 'export const operator: OperatorConfig = '
  const start = source.indexOf(marker)
  if (start < 0) throw new Error('operator.config.ts has no operator object.')
  const brace = source.indexOf('{', start)
  if (brace < 0) throw new Error('operator.config.ts has no operator object.')
  return parseObject(source, brace)
}

function findProp(props: Prop[], path: string[]): Prop | null {
  const [head, ...rest] = path
  if (!head) return null
  const prop = props.find((item) => item.key === head)
  if (!prop) return null
  if (rest.length === 0) return prop
  if (!prop.nested) return null
  return findProp(prop.nested, rest)
}

function literal(value: string | boolean): string {
  return typeof value === 'boolean' ? String(value) : quoteTs(value)
}

export function assertPublicConfigValue(path: string, value: string | boolean): void {
  if (!WRITABLE.has(path)) throw new Error(`Refusing to write ${path} into operator.config.ts.`)
  if (typeof value === 'boolean') return
  if (findSecret(value) || jwtRole(value) === 'service_role' || value.includes('sb_secret_')) {
    throw new Error(`Refusing to write a secret into operator.config.ts (${path}).`)
  }
  if (path === 'payments.stripePublishableKey' && value !== '' && !value.startsWith('pk_test_')) {
    throw new Error('Setup writes a Stripe test publishable key (pk_test_) or leaves it empty.')
  }
  if ((path.startsWith('maps.') || path === 'region') && !/^[a-z0-9-]{1,40}$/.test(value)) {
    throw new Error('Provider and region ids are short names. API keys stay in .env.')
  }
  if (path === 'auth.supabaseAnonKey' && value !== '') {
    const role = jwtRole(value)
    if (role && role !== 'anon') throw new Error('auth.supabaseAnonKey only accepts an anon key.')
    if (!role && !value.startsWith('sb_publishable_')) {
      throw new Error('auth.supabaseAnonKey only accepts an anon key or a publishable key.')
    }
  }
}

function assignments(patch: ConfigPatch): Array<[string, string | boolean]> {
  const rows: Array<[string, string | boolean]> = []
  const add = (path: string, value: string | boolean | undefined) => {
    if (value !== undefined) rows.push([path, value])
  }
  add('appName', patch.appName)
  add('shortName', patch.shortName)
  add('description', patch.description)
  add('domain', patch.domain)
  add('logo', patch.logo)
  add('colors.accent', patch.colors?.accent)
  add('colors.onAccent', patch.colors?.onAccent)
  add('colors.splash', patch.colors?.splash)
  add('auth.supabaseUrl', patch.auth?.supabaseUrl)
  add('auth.supabaseAnonKey', patch.auth?.supabaseAnonKey)
  add('auth.googleClientId', patch.auth?.googleClientId)
  add('auth.providers.google', patch.auth?.providers?.google)
  add('auth.providers.emailMagicLink', patch.auth?.providers?.emailMagicLink)
  add('auth.providers.apple', patch.auth?.providers?.apple)
  add('payments.stripePublishableKey', patch.payments?.stripePublishableKey)
  add('service.timezone', patch.service?.timezone)
  add('region', patch.region)
  add('maps.tiles', patch.maps?.tiles)
  add('maps.routing', patch.maps?.routing)
  add('maps.search', patch.maps?.search)
  add('serviceArea.name', patch.serviceArea?.name)
  add('serviceArea.description', patch.serviceArea?.description)
  add('serviceArea.timezone', patch.serviceArea?.timezone)
  add('ops.placement', patch.ops?.placement)
  add('ops.subdomain', patch.ops?.subdomain)
  add('ops.path', patch.ops?.path)
  return rows
}

export function applyOperatorPatch(source: string, patch: ConfigPatch): string {
  const rows = assignments(patch)
  for (const [path, value] of rows) assertPublicConfigValue(path, value)
  const { props } = operatorObject(source)
  const edits: Array<{ start: number; end: number; text: string }> = []
  for (const [path, value] of rows) {
    const prop = findProp(props, path.split('.'))
    if (!prop || prop.nested) throw new Error(`operator.config.ts is missing ${path}.`)
    edits.push({ start: prop.valueStart, end: prop.valueEnd, text: literal(value) })
  }
  edits.sort((a, b) => b.start - a.start)
  let next = source
  for (const edit of edits) next = `${next.slice(0, edit.start)}${edit.text}${next.slice(edit.end)}`
  if (findSecret(next)) throw new Error('Refusing to write operator.config.ts because the result contains a secret.')
  return next
}

function readLiteral(source: string, props: Prop[], path: string): string {
  const prop = findProp(props, path.split('.'))
  if (!prop || prop.nested) throw new Error(`operator.config.ts is missing ${path}.`)
  const raw = source.slice(prop.valueStart, prop.valueEnd).trim()
  if (raw === 'true' || raw === 'false') return raw
  return unquote(raw)
}

export interface OperatorFields {
  appName: string
  shortName: string
  description: string
  domain: string
  logo: string
  accent: string
  onAccent: string
  splash: string
  supabaseUrl: string
  googleClientId: string
  google: boolean
  emailMagicLink: boolean
  apple: boolean
  stripePublishableKey: string
  timezone: string
  regionId: string
  mapsTiles: string
  mapsRouting: string
  mapsSearch: string
  serviceAreaName: string
  serviceAreaDescription: string
  serviceAreaTimezone: string
  opsPlacement: 'subdomain' | 'path'
  opsSubdomain: string
  opsPath: string
  ios: string
  android: string
}

export function extractOperatorFields(source: string): OperatorFields {
  const { props } = operatorObject(source)
  const read = (path: string) => readLiteral(source, props, path)
  const placement = read('ops.placement')
  return {
    appName: read('appName'),
    shortName: read('shortName'),
    description: read('description'),
    domain: read('domain'),
    logo: read('logo'),
    accent: read('colors.accent'),
    onAccent: read('colors.onAccent'),
    splash: read('colors.splash'),
    supabaseUrl: read('auth.supabaseUrl'),
    googleClientId: read('auth.googleClientId'),
    google: read('auth.providers.google') === 'true',
    emailMagicLink: read('auth.providers.emailMagicLink') === 'true',
    apple: read('auth.providers.apple') === 'true',
    stripePublishableKey: read('payments.stripePublishableKey'),
    timezone: read('service.timezone'),
    regionId: read('region'),
    mapsTiles: read('maps.tiles'),
    mapsRouting: read('maps.routing'),
    mapsSearch: read('maps.search'),
    serviceAreaName: read('serviceArea.name'),
    serviceAreaDescription: read('serviceArea.description'),
    serviceAreaTimezone: read('serviceArea.timezone'),
    opsPlacement: placement === 'path' ? 'path' : 'subdomain',
    opsSubdomain: read('ops.subdomain'),
    opsPath: read('ops.path'),
    ios: read('appIds.ios'),
    android: read('appIds.android'),
  }
}

export function writeOperatorConfig(root: string, patch: ConfigPatch): void {
  const path = configPath(root)
  const next = applyOperatorPatch(readFileSync(path, 'utf8'), patch)
  writeFileSync(path, next)
}
