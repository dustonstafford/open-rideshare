import { useEffect, useState } from 'react'
import { api, type Bootstrap, type SignIn } from './api'
import { licenseWarnings, loadMapsRegistry, requiredMapSecrets, type MapProviderChoice } from './lib/maps'

const STEPS = [
  ['admin', 'Admin'],
  ['connect', 'Services'],
  ['brand', 'Brand'],
  ['maps', 'Maps'],
  ['launch', 'Launch'],
] as const

type StepId = (typeof STEPS)[number][0]

export function App() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [step, setStep] = useState<StepId>('admin')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load(initial = false) {
    const next = await api<Bootstrap>('/api/bootstrap')
    setData(next)
    if (!initial) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('error')) setError(params.get('error'))
    const requested = params.get('step')
    if (requested === 'admin' || requested === 'connect' || requested === 'brand' || requested === 'maps' || requested === 'launch') setStep(requested)
    else setStep(next.state.current)
  }

  useEffect(() => {
    load(true).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'The wizard did not load.'))
  }, [])

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await task()
      await load()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The step failed.')
    } finally {
      setBusy(false)
    }
  }

  if (!data) {
    return <main><p>Loading setup…</p>{error && <p className="error" role="alert">{error}</p>}</main>
  }

  const status = (id: StepId) => data.state.steps[id].status

  return (
    <div className="shell" data-ready="true" data-step={step}>
      <aside>
        <p className="mark">Open Rideshare</p>
        <p className="aside-note">First-run setup. Each step can be skipped and resumed. Secrets stay in your .env file.</p>
        {STEPS.map(([id, label]) => (
          <button key={id} type="button" className={step === id ? 'step-link is-on' : 'step-link'} data-step-link={id} onClick={() => void run(async () => { await api('/api/steps/goto', { step: id }); setStep(id) })}>
            <span>{label}</span>
            <span className={status(id) === 'error' ? 'pill status-error' : 'pill'}>{labelFor(status(id))}</span>
          </button>
        ))}
      </aside>
      <main>
        <div className="step-head">
          <div>
            <h1>{STEPS.find(([id]) => id === step)?.[1]}</h1>
            <p className="lede">{lede(step)}</p>
          </div>
          <div className="actions">
            <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => { await api('/api/steps/skip', { step }); const order: StepId[] = ['admin', 'connect', 'brand', 'maps', 'launch']; const next = order[order.indexOf(step) + 1]; if (next) setStep(next) })}>Skip</button>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {step === 'admin' && <Admin data={data} busy={busy} run={run} />}
        {step === 'connect' && <Connect data={data} busy={busy} run={run} />}
        {step === 'brand' && <Brand data={data} busy={busy} run={run} />}
        {step === 'maps' && <Maps data={data} busy={busy} run={run} />}
        {step === 'launch' && <Launch data={data} busy={busy} run={run} />}
      </main>
    </div>
  )
}

function labelFor(status: string): string {
  if (status === 'in_progress') return 'In progress'
  if (status === 'done') return 'Done'
  if (status === 'skipped') return 'Skipped'
  if (status === 'error') return 'Needs attention'
  return 'Not started'
}

function lede(step: StepId): string {
  if (step === 'admin') return 'Create the first operator admin and choose how riders and drivers sign in.'
  if (step === 'connect') return 'Connect your own Supabase, Stripe, and static host. Nothing here is a shared project account.'
  if (step === 'brand') return 'Name, logo, colors, service area, and region. The preview updates as you type. Save writes operator.config.ts.'
  if (step === 'maps') return 'Pick map tiles, routing, and address search. Defaults are OpenFreeMap, Valhalla, and Photon. Keys stay in .env.'
  return 'Publish the rider app and the operator site. Store upload stays a checklist until you add your own credentials.'
}

function Admin({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const [email, setEmail] = useState(data.state.admin.email)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [signIn, setSignIn] = useState<SignIn>(data.state.signIn)
  const [qr, setQr] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const warning = signIn.google && !signIn.apple
    ? 'Sign in with Apple is required on iOS if other social logins are offered. Google is on and Apple is off. You can keep going on the web. The App Store checklist stays blocked until Apple is on.'
    : ''

  return (
    <div className="grid">
      <form className="card" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/admin/save', { email, password, confirm, signIn }) }) }}>
        <label>Admin email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <div className="row-2">
          <label>Password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={data.state.admin.credentialsStored ? 'Saved in .env' : ''} /></label>
          <label>Confirm<input type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>
        </div>
        <fieldset>
          <legend>Rider and driver sign-in</legend>
          <label className="check"><input type="checkbox" checked={signIn.google} onChange={(event) => setSignIn({ ...signIn, google: event.target.checked })} /> Google</label>
          <label className="check"><input type="checkbox" checked={signIn.emailMagicLink} onChange={(event) => setSignIn({ ...signIn, emailMagicLink: event.target.checked })} /> Email magic link</label>
          <label className="check"><input type="checkbox" checked={signIn.apple} onChange={(event) => setSignIn({ ...signIn, apple: event.target.checked })} /> Sign in with Apple</label>
        </fieldset>
        <button className="btn-primary" type="submit" disabled={busy}>Save admin</button>
        {data.state.admin.credentialsStored && <p className="ok">Password stored in the local .env file. It is not in the wizard state.</p>}
      </form>
      <section className="panel">
        {warning && <p className="warn" role="status">{warning}</p>}
        <h2>Authenticator</h2>
        <p className="fine">The operator admin uses Supabase TOTP. The ops app then requires that code on every sign-in. There is no bypass code.</p>
        {data.state.admin.totpVerified ? <p className="ok">Authenticator verified.</p> : (
          <>
            <button type="button" className="btn" disabled={busy || !data.state.admin.credentialsStored || !data.state.supabase.connected} onClick={() => void run(async () => {
              const result = await api<{ qr?: string; secret?: string; alreadyVerified?: boolean }>('/api/admin/enroll')
              setQr(result.qr ?? '')
              setSecret(result.secret ?? '')
            })}>Create admin and show code</button>
            {!data.state.supabase.connected && <p className="fine">Connect Supabase on the next step. This page keeps the saved email and finishes the authenticator after the project exists.</p>}
            {qr && <img className="qr" alt="Authenticator setup code" src={qr.startsWith('<svg') ? `data:image/svg+xml,${encodeURIComponent(qr)}` : qr} />}
            {secret && <p className="secret">Manual key <code>{secret}</code></p>}
            <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/admin/verify', { code }) }) }}>
              <label>Six-digit code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} /></label>
              <button className="btn-primary" type="submit" disabled={busy || !data.state.admin.factorId}>Confirm code</button>
            </form>
          </>
        )}
        {signIn.apple && <p className="fine">Apple’s Services ID is created in your Apple developer account. <a href={data.guides.apple}>Identifiers</a></p>}
      </section>
    </div>
  )
}

function Connect({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const [open, setOpen] = useState<'supabase' | 'stripe' | 'host' | 'google' | null>(null)
  return (
    <>
      <div className="cards">
        <Service title="Supabase" body={data.state.supabase.connected ? `Project ${data.state.supabase.projectRef}` : 'Create a project, run migrations, and store the URL and keys in .env.'} onConnect={() => setOpen('supabase')} />
        <Service title="Stripe" body={data.state.stripe.connected ? `Test account ${data.state.stripe.accountId}` : 'Your platform account, test mode first. This only checks the keys.'} onConnect={() => setOpen('stripe')} />
        <Service title="Static host" body={data.state.host.connected ? `${data.state.host.provider} · ${data.state.host.accountLabel}` : 'Cloudflare Pages, Netlify, or GitHub Pages.'} onConnect={() => setOpen('host')} />
        <Service title="Google sign-in" body={data.state.google.validated ? 'Client ID checked' : 'Client creation stays in Google Cloud. Paste the client ID to check it.'} onConnect={() => setOpen('google')} />
      </div>
      {open === 'supabase' && <SupabasePanel data={data} busy={busy} run={run} />}
      {open === 'stripe' && <StripePanel busy={busy} run={run} guide={data.guides.stripe} />}
      {open === 'host' && <HostPanel busy={busy} run={run} guides={data.guides} />}
      {open === 'google' && <GooglePanel data={data} busy={busy} run={run} />}
      <p className="actions"><button type="button" className="btn-primary" disabled={busy} onClick={() => void run(async () => { await api('/api/connect/finish') })}>Services are ready</button></p>
    </>
  )
}

function Service({ title, body, onConnect }: { title: string; body: string; onConnect: () => void }) {
  return (
    <article className="card">
      <div className="card-top"><h2>{title}</h2><button type="button" className="btn-primary" onClick={onConnect}>Connect</button></div>
      <p>{body}</p>
    </article>
  )
}

function SupabasePanel({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const [token, setToken] = useState('')
  const [slug, setSlug] = useState(data.state.supabase.organizations[0]?.slug ?? '')
  const [name, setName] = useState(data.brand.appName)
  const [regionGroup, setRegionGroup] = useState<'americas' | 'emea' | 'apac'>('americas')
  const [ref, setRef] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [dbPassword, setDbPassword] = useState('')
  return (
    <section className="panel">
      <h2>Supabase</h2>
      <p className="fine">Use an access token from <a href={data.guides.supabaseToken}>your account tokens</a>, or an OAuth app you registered yourself. This wizard does not ship a shared OAuth client.</p>
      <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/connect/supabase/token', { accessToken: token }); setToken('') }) }}>
        <label>Access token<input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} /></label>
        <button className="btn-primary" disabled={busy}>Check token</button>
      </form>
      <form onSubmit={(event) => { event.preventDefault(); void run(async () => { const result = await api<{ url: string }>('/api/connect/supabase/oauth/start', { clientId, clientSecret }); window.location.href = result.url }) }}>
        <div className="row-2">
          <label>OAuth client id<input value={clientId} onChange={(event) => setClientId(event.target.value)} /></label>
          <label>OAuth client secret<input type="password" value={clientSecret} onChange={(event) => setClientSecret(event.target.value)} /></label>
        </div>
        <button className="btn" disabled={busy}>Use OAuth</button>
      </form>
      {data.state.supabase.organizations.length > 0 && (
        <form onSubmit={(event) => { event.preventDefault(); void run(async () => {
          const result = await api<{ dbPassword?: string }>('/api/connect/supabase/create', { organizationSlug: slug, name, regionGroup })
          setDbPassword(result.dbPassword ?? '')
        }) }}>
          <label>Organization<select value={slug} onChange={(event) => setSlug(event.target.value)}>{data.state.supabase.organizations.map((org) => <option key={org.slug} value={org.slug}>{org.name}</option>)}</select></label>
          <div className="row-2">
            <label>Project name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label>Region group<select value={regionGroup} onChange={(event) => setRegionGroup(event.target.value as 'americas' | 'emea' | 'apac')}><option value="americas">Americas</option><option value="emea">EMEA</option><option value="apac">APAC</option></select></label>
          </div>
          <button className="btn-primary" disabled={busy}>Create project</button>
        </form>
      )}
      {dbPassword && <p className="warn">Database password, shown once. It is also in your local .env. <code className="secret">{dbPassword}</code></p>}
      <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/connect/supabase/use', { ref }) }) }}>
        <label>Existing project ref<input value={ref} onChange={(event) => setRef(event.target.value)} /></label>
        <button className="btn" disabled={busy}>Use this project</button>
      </form>
      <button type="button" className="btn" disabled={busy || !data.state.supabase.projectRef} onClick={() => void run(async () => { await api('/api/connect/supabase/finish') })}>Run migrations</button>
      <p className="fine">Migrations already in supabase/migrations are applied in order. The service-role key is written only to .env.</p>
    </section>
  )
}

function StripePanel({ busy, run, guide }: { busy: boolean; run: (task: () => Promise<void>) => Promise<void>; guide: string }) {
  const [secretKey, setSecretKey] = useState('')
  const [publishableKey, setPublishableKey] = useState('')
  return (
    <form className="panel" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/connect/stripe', { secretKey, publishableKey }); setSecretKey('') }) }}>
      <h2>Stripe test mode</h2>
      <p className="fine">Copy the test keys from <a href={guide}>the Stripe dashboard</a>. Live keys are refused. No charges are created.</p>
      <label>Secret key<input type="password" value={secretKey} onChange={(event) => setSecretKey(event.target.value)} /></label>
      <label>Publishable key<input value={publishableKey} onChange={(event) => setPublishableKey(event.target.value)} /></label>
      <button className="btn-primary" disabled={busy}>Check keys</button>
    </form>
  )
}

function HostPanel({ busy, run, guides }: { busy: boolean; run: (task: () => Promise<void>) => Promise<void>; guides: Record<string, string> }) {
  const [provider, setProvider] = useState<'cloudflare' | 'netlify' | 'github-pages'>('cloudflare')
  const [token, setToken] = useState('')
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([])
  const [accountId, setAccountId] = useState('')
  return (
    <form className="panel" onSubmit={(event) => { event.preventDefault(); void run(async () => {
      const result = await api<{ chooseAccount?: Array<{ id: string; name: string }> }>('/api/connect/host', { provider, token, accountId })
      setAccounts(result.chooseAccount ?? [])
      if (!result.chooseAccount) setToken('')
    }) }}>
      <h2>Static host</h2>
      <p className="fine">Publish uses <code>scripts/deploy-static.ts</code>. <a href={guides.cloudflare}>Cloudflare</a>, <a href={guides.netlify}>Netlify</a>, or <a href={guides.github}>GitHub</a>.</p>
      <label>Host<select value={provider} onChange={(event) => setProvider(event.target.value as 'cloudflare' | 'netlify' | 'github-pages')}><option value="cloudflare">Cloudflare Pages</option><option value="netlify">Netlify</option><option value="github-pages">GitHub Pages</option></select></label>
      <label>Access token<input type="password" value={token} onChange={(event) => setToken(event.target.value)} placeholder={provider === 'github-pages' ? 'Optional' : ''} /></label>
      {accounts.length > 0 && <label>Cloudflare account<select value={accountId} onChange={(event) => setAccountId(event.target.value)}><option value="">Choose</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>}
      <button className="btn-primary" disabled={busy}>Connect</button>
    </form>
  )
}

function GooglePanel({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const [clientId, setClientId] = useState(data.state.google.clientId)
  const ref = data.state.supabase.projectRef
  return (
    <form className="panel" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/connect/google', { clientId }) }) }}>
      <h2>Google OAuth client</h2>
      <ol className="fine">
        <li>Open <a href={data.guides.google}>Google Cloud credentials</a> and create a Web client.</li>
        <li>Add the authorized redirect <code>{ref ? `https://${ref}.supabase.co/auth/v1/callback` : 'https://<project-ref>.supabase.co/auth/v1/callback'}</code>.</li>
        <li>Follow the <a href={data.guides.googleDocs}>Supabase Google guide</a> and paste the client secret in the Supabase dashboard. Do not put that secret in operator.config.ts.</li>
      </ol>
      <label>Client ID<input value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="123.apps.googleusercontent.com" /></label>
      <button className="btn-primary" disabled={busy}>Check client ID</button>
    </form>
  )
}

function Brand({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const [form, setForm] = useState({
    appName: data.brand.appName,
    shortName: data.brand.shortName,
    description: data.brand.description,
    domain: data.brand.domain,
    accent: data.brand.accent,
    onAccent: data.brand.onAccent,
    splash: data.brand.splash,
    serviceAreaName: data.brand.serviceAreaName,
    serviceAreaDescription: data.brand.serviceAreaDescription,
    timezone: data.brand.timezone,
    regionId: data.brand.regionId,
    logo: data.brand.logo,
  })
  const region = data.regions.find((item) => item.id === form.regionId)
  const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value })
  return (
    <div className="grid">
      <form className="card" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/brand', form) }) }}>
        <div className="row-2">
          <label>App name<input value={form.appName} onChange={(event) => set('appName', event.target.value)} /></label>
          <label>Short name<input value={form.shortName} onChange={(event) => set('shortName', event.target.value)} /></label>
        </div>
        <label>Description<input value={form.description} onChange={(event) => set('description', event.target.value)} /></label>
        <label>Public domain<input value={form.domain} onChange={(event) => set('domain', event.target.value)} /></label>
        <div className="row">
          <label>Accent<input value={form.accent} onChange={(event) => set('accent', event.target.value)} /></label>
          <label>Text on accent<input value={form.onAccent} onChange={(event) => set('onAccent', event.target.value)} /></label>
          <label>Splash<input value={form.splash} onChange={(event) => set('splash', event.target.value)} /></label>
        </div>
        <div className="row-2">
          <label>Service area<input value={form.serviceAreaName} onChange={(event) => set('serviceAreaName', event.target.value)} placeholder="Optional. No drawn polygon yet." /></label>
          <label>Timezone<select value={form.timezone} onChange={(event) => set('timezone', event.target.value)}>{data.timezones.map((zone) => <option key={zone}>{zone}</option>)}</select></label>
        </div>
        <label>Service area note<input value={form.serviceAreaDescription} onChange={(event) => set('serviceAreaDescription', event.target.value)} /></label>
        <label>Region<select value={form.regionId} onChange={(event) => set('regionId', event.target.value)}>{data.regions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        {region && <p className="fine">{region.note}</p>}
        <label>Logo<input type="file" accept="image/svg+xml,image/png,image/jpeg" onChange={(event) => {
          const file = event.target.files?.[0]
          if (!file) return
          const reader = new FileReader()
          reader.onload = () => {
            const result = String(reader.result ?? '')
            const dataBase64 = result.slice(result.indexOf(',') + 1)
            void run(async () => {
              const saved = await api<{ logo: string }>('/api/brand/logo', { filename: file.name, dataBase64 })
              set('logo', saved.logo)
            })
          }
          reader.readAsDataURL(file)
        }} /></label>
        <button className="btn-primary" disabled={busy}>Save branding</button>
      </form>
      <Preview form={form} />
    </div>
  )
}

function Maps({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const registry = loadMapsRegistry()
  const [tiles, setTiles] = useState(data.state.maps.tiles)
  const [routing, setRouting] = useState(data.state.maps.routing)
  const [search, setSearch] = useState(data.state.maps.search)
  const [keys, setKeys] = useState<Record<string, string>>({})
  const choice = { tiles, routing, search }
  const warnings = licenseWarnings(choice)
  const needed = requiredMapSecrets(choice)
  const selected = [
    findChoice(registry.tiles(), tiles),
    findChoice(registry.routing(), routing),
    findChoice(registry.search(), search),
  ]
  return (
    <form className="card map-card" onSubmit={(event) => {
      event.preventDefault()
      void run(async () => {
        await api('/api/maps', { tiles, routing, search, keys })
        setKeys({})
      })
    }}>
      <p className="fine">Saving writes the three ids into operator.config.ts. It does not contact the provider. API keys are stored in .env only.</p>
      <div className="row">
        <label>Map tiles
          <select value={tiles} onChange={(event) => setTiles(event.target.value)}>{optionsFor(registry.tiles(), tiles)}</select>
        </label>
        <label>Routing
          <select value={routing} onChange={(event) => setRouting(event.target.value)}>{optionsFor(registry.routing(), routing)}</select>
        </label>
        <label>Address search
          <select value={search} onChange={(event) => setSearch(event.target.value)}>{optionsFor(registry.search(), search)}</select>
        </label>
      </div>
      {selected.map((provider) => provider && <p key={`${provider.id}-${provider.secretEnv}-${provider.note}`} className="fine">{provider.label}: {provider.note}</p>)}
      {warnings.map((warning) => <p key={warning} className="warn" role="status">{warning}</p>)}
      {needed.map((provider) => {
        const stored = data.mapKeysPresent.includes(provider.secretEnv)
        return (
          <label key={provider.secretEnv}>{provider.label} key
            <input
              type="password"
              autoComplete="off"
              value={keys[provider.secretEnv] ?? ''}
              placeholder={stored ? 'Already in .env. Leave blank to keep it.' : 'Stored in .env, not in operator.config.ts'}
              onChange={(event) => setKeys({ ...keys, [provider.secretEnv]: event.target.value })}
            />
          </label>
        )
      })}
      <button className="btn-primary" disabled={busy}>Save map choices</button>
    </form>
  )
}

function findChoice(list: readonly MapProviderChoice[], id: string): MapProviderChoice | undefined {
  return list.find((provider) => provider.id === id)
}

function optionsFor(list: readonly MapProviderChoice[], current: string) {
  const extra = list.some((provider) => provider.id === current) ? [] : [{ id: current, label: current }]
  return [...extra, ...list].map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)
}

function Preview({ form }: { form: { appName: string; description: string; accent: string; onAccent: string; splash: string; logo: string; serviceAreaName: string; regionId: string } }) {
  return (
    <div className="phone" style={{ background: form.splash }} aria-hidden="false">
      <header>
        <img src={form.logo} alt="" />
        <strong>{form.appName || 'App'}</strong>
      </header>
      <div className="sheet">
        <p>{form.description}</p>
        <p className="fine">{form.serviceAreaName ? `Pickups: ${form.serviceAreaName}` : 'No pickup area yet.'} Region: {form.regionId || 'none'}.</p>
        <button type="button" className="ride" style={{ background: form.accent, color: form.onAccent }}>Request a ride</button>
      </div>
    </div>
  )
}

function Launch({ data, busy, run }: { data: Bootstrap; busy: boolean; run: (task: () => Promise<void>) => Promise<void> }) {
  const [placement, setPlacement] = useState(data.brand.opsPlacement)
  const [subdomain, setSubdomain] = useState(data.brand.opsSubdomain)
  const [path, setPath] = useState(data.brand.opsPath)
  return (
    <div className="grid">
      <section className="card">
        <h2>Web and ops</h2>
        <p className="fine">{data.deploy.note}</p>
        <p className="fine">{data.deploy.sites.map((site) => site.hostname).join(' · ')}</p>
        <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await api('/api/launch/ops', { placement, subdomain, path }) }) }}>
          <label>Operator site<select value={placement} onChange={(event) => setPlacement(event.target.value as 'subdomain' | 'path')}><option value="subdomain">Subdomain</option><option value="path">Path on the rider site</option></select></label>
          <div className="row-2">
            <label>Subdomain<input value={subdomain} onChange={(event) => setSubdomain(event.target.value)} /></label>
            <label>Path<input value={path} onChange={(event) => setPath(event.target.value)} /></label>
          </div>
          <button className="btn" disabled={busy}>Save placement</button>
        </form>
        <p className="actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void run(async () => { await api('/api/launch/deploy') })}>Deploy web app and ops site</button>
        </p>
        <h2>Stores</h2>
        <p className="fine">Bundle ids in operator.config.ts: {data.brand.ios} and {data.brand.android}. The wizard does not change them.</p>
        <ul className="fine">{data.native.map((line) => <li key={line}>{line}</li>)}</ul>
        <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => { await api('/api/launch/prepare') })}>Mark the store pipeline ready</button>
      </section>
      <section className="panel">
        <h2>Store listing and first review</h2>
        <ul className="list">
          {data.checklist.map((item) => <li key={item.id} className={item.blocked ? 'blocked' : undefined}>{item.label}</li>)}
        </ul>
      </section>
    </div>
  )
}
