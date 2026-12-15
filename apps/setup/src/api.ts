export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = (await response.json()) as T & { ok?: boolean; error?: string }
  if (!response.ok || json.ok === false) throw new Error(json.error || 'The step failed.')
  return json
}

export interface SignIn {
  google: boolean
  emailMagicLink: boolean
  apple: boolean
}

export interface StepRecord {
  status: 'pending' | 'in_progress' | 'done' | 'skipped' | 'error'
  summary?: string
  error?: string
}

export interface Bootstrap {
  ok: true
  state: {
    current: 'admin' | 'connect' | 'brand' | 'maps' | 'launch'
    steps: Record<'admin' | 'connect' | 'brand' | 'maps' | 'launch', StepRecord>
    signIn: SignIn
    admin: { email: string; credentialsStored: boolean; totpVerified: boolean; factorId: string }
    supabase: { connected: boolean; projectRef: string; organizations: Array<{ slug: string; name: string }> }
    stripe: { connected: boolean; accountId: string }
    host: { provider: string; connected: boolean; accountLabel: string }
    google: { clientId: string; validated: boolean }
    maps: { tiles: string; routing: string; search: string }
  }
  mapWarnings: string[]
  mapKeysPresent: string[]
  regions: Array<{ id: string; label: string; note: string }>
  timezones: string[]
  brand: {
    appName: string
    shortName: string
    description: string
    domain: string
    logo: string
    accent: string
    onAccent: string
    splash: string
    serviceAreaName: string
    serviceAreaDescription: string
    timezone: string
    regionId: string
    opsPlacement: 'subdomain' | 'path'
    opsSubdomain: string
    opsPath: string
    ios: string
    android: string
    googleClientId: string
  }
  warning: string | null
  contrast: number
  checklist: Array<{ id: string; label: string; required: boolean; blocked: boolean }>
  deploy: { note: string; sites: Array<{ id: string; hostname: string }>; combined: boolean }
  native: string[]
  guides: Record<string, string>
}
