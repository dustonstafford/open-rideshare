import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer as createVite } from 'vite'
import { secretValues } from './lib/env.ts'
import { redact } from './lib/redact.ts'
import { isStepId, type StepId } from './lib/state.ts'
import { StepError } from './lib/validators.ts'
import {
  adminQr,
  beginSupabaseOAuth,
  bootstrap,
  connectGoogle,
  connectHost,
  connectStripe,
  connectSupabaseToken,
  createSupabaseProject,
  deployEnvironment,
  enrollAdmin,
  finishConnect,
  finishSupabase,
  finishSupabaseOAuth,
  goto,
  launchView,
  markLaunch,
  saveAdmin,
  saveBrand,
  saveLogo,
  saveMaps,
  saveOps,
  skip,
  attachSupabaseProject,
  verifyAdmin,
  type BrandInput,
  type WizardIo,
} from './lib/wizard.ts'

interface Reply {
  status: number
  body?: unknown
  redirect?: string
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function bool(value: unknown): boolean {
  return value === true
}

function signInOf(body: Record<string, unknown>) {
  const signIn = asRecord(body.signIn)
  return { google: bool(signIn.google), emailMagicLink: bool(signIn.emailMagicLink), apple: bool(signIn.apple) }
}

export async function handleApi(method: string, url: URL, body: unknown, io: WizardIo, port: number): Promise<Reply> {
  const path = url.pathname
  const record = asRecord(body)
  try {
    if (method === 'GET' && path === '/api/bootstrap') return { status: 200, body: bootstrap(io) }
    if (method === 'GET' && path === '/api/health') return { status: 200, body: { ok: true } }
    if (method === 'GET' && path === '/api/admin/qr') return { status: 200, body: { ok: true, ...adminQr(io) } }
    if (method === 'GET' && path === '/api/launch') return { status: 200, body: launchView(io) }
    if (method === 'POST' && path === '/api/steps/skip') {
      if (!isStepId(text(record.step))) throw new StepError('Unknown step.', 'step')
      return { status: 200, body: { ok: true, state: skip(io, text(record.step) as StepId) } }
    }
    if (method === 'POST' && path === '/api/steps/goto') {
      if (!isStepId(text(record.step))) throw new StepError('Unknown step.', 'step')
      return { status: 200, body: { ok: true, state: goto(io, text(record.step) as StepId) } }
    }
    if (method === 'POST' && path === '/api/admin/save') {
      return { status: 200, body: saveAdmin(io, { email: text(record.email), password: text(record.password), confirm: text(record.confirm), signIn: signInOf(record) }) }
    }
    if (method === 'POST' && path === '/api/admin/enroll') return { status: 200, body: await enrollAdmin(io) }
    if (method === 'POST' && path === '/api/admin/verify') return { status: 200, body: await verifyAdmin(io, text(record.code)) }
    if (method === 'POST' && path === '/api/connect/supabase/token') return { status: 200, body: await connectSupabaseToken(io, text(record.accessToken)) }
    if (method === 'POST' && path === '/api/connect/supabase/oauth/start') {
      const redirectUri = `http://127.0.0.1:${port}/api/connect/supabase/oauth/callback`
      return { status: 200, body: beginSupabaseOAuth(io, { clientId: text(record.clientId), clientSecret: text(record.clientSecret), redirectUri }) }
    }
    if (method === 'GET' && path === '/api/connect/supabase/oauth/callback') {
      try {
        await finishSupabaseOAuth(io, { code: url.searchParams.get('code') ?? '', state: url.searchParams.get('state') ?? '' })
        return { status: 302, redirect: '/?step=connect' }
      } catch (error) {
        const message = redact(error instanceof Error ? error.message : 'Supabase sign-in failed.', secretValues(io.root))
        return { status: 302, redirect: `/?step=connect&error=${encodeURIComponent(message)}` }
      }
    }
    if (method === 'POST' && path === '/api/connect/supabase/create') {
      const region = text(record.regionGroup)
      if (region !== 'americas' && region !== 'emea' && region !== 'apac') throw new StepError('Choose americas, emea, or apac.', 'supabase_region')
      return {
        status: 200,
        body: await createSupabaseProject(io, { organizationSlug: text(record.organizationSlug), name: text(record.name), regionGroup: region }),
      }
    }
    if (method === 'POST' && path === '/api/connect/supabase/use') return { status: 200, body: await attachSupabaseProject(io, text(record.ref)) }
    if (method === 'POST' && path === '/api/connect/supabase/finish') return { status: 200, body: await finishSupabase(io) }
    if (method === 'POST' && path === '/api/connect/stripe') {
      return { status: 200, body: await connectStripe(io, { secretKey: text(record.secretKey), publishableKey: text(record.publishableKey) }) }
    }
    if (method === 'POST' && path === '/api/connect/host') {
      const provider = text(record.provider)
      if (provider !== 'cloudflare' && provider !== 'netlify' && provider !== 'github-pages') {
        throw new StepError('Choose Cloudflare Pages, Netlify, or GitHub Pages.', 'host')
      }
      return { status: 200, body: await connectHost(io, { provider, token: text(record.token), accountId: text(record.accountId), siteName: text(record.siteName) }) }
    }
    if (method === 'POST' && path === '/api/connect/google') return { status: 200, body: connectGoogle(io, text(record.clientId)) }
    if (method === 'POST' && path === '/api/connect/finish') return { status: 200, body: finishConnect(io) }
    if (method === 'POST' && path === '/api/maps') {
      const keys = asRecord(record.keys)
      const clean: Record<string, string> = {}
      for (const [key, value] of Object.entries(keys)) {
        if (typeof value === 'string') clean[key] = value
      }
      return { status: 200, body: saveMaps(io, { tiles: text(record.tiles), routing: text(record.routing), search: text(record.search), keys: clean }) }
    }
    if (method === 'POST' && path === '/api/brand') return { status: 200, body: saveBrand(io, record as unknown as BrandInput) }
    if (method === 'POST' && path === '/api/brand/logo') return { status: 200, body: saveLogo(io, text(record.filename), text(record.dataBase64)) }
    if (method === 'POST' && path === '/api/launch/ops') {
      const placement = text(record.placement)
      if (placement !== 'subdomain' && placement !== 'path') throw new StepError('Choose a subdomain or a path.', 'ops')
      return { status: 200, body: saveOps(io, { placement, subdomain: text(record.subdomain), path: text(record.path) }) }
    }
    if (method === 'POST' && path === '/api/launch/prepare') {
      const state = markLaunch(io, 'Store pipeline is ready to run when you add CI secrets')
      return { status: 200, body: { ok: true, state, native: launchView(io).native, checklist: launchView(io).checklist } }
    }
    return { status: 404, body: { ok: false, error: 'That setup action does not exist.' } }
  } catch (error) {
    const message = redact(error instanceof Error ? error.message : 'The step failed.', secretValues(io.root))
    const status = error instanceof StepError ? error.status : 400
    return { status, body: { ok: false, error: message } }
  }
}

async function readBody(req: import('node:http').IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.from(chunk as Buffer)
    size += buf.length
    if (size > 2_000_000) throw new StepError('That upload is too large.', 'body')
    chunks.push(buf)
  }
  if (size === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  } catch {
    throw new StepError('Send JSON.', 'json')
  }
}

export function startDeploy(io: WizardIo): { pid: number } {
  const env = deployEnvironment(io.root)
  const child = spawn(process.execPath, ['--experimental-strip-types', 'scripts/deploy-static.ts'], {
    cwd: io.root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const log = (chunk: Buffer) => {
    const line = redact(chunk.toString('utf8'), secretValues(io.root)).trim()
    if (line) console.log(line)
  }
  child.stdout?.on('data', log)
  child.stderr?.on('data', log)
  child.on('exit', (code) => {
    console.log(code === 0 ? 'Static publish finished.' : `Static publish stopped (${code ?? 'unknown'}).`)
  })
  return { pid: child.pid ?? 0 }
}

export async function listen(options: { repoRoot: string; setupRoot: string; port: number; openBrowser: boolean }) {
  const io: WizardIo = { root: options.repoRoot }
  const vite = await createVite({
    root: options.setupRoot,
    server: { middlewareMode: true },
    appType: 'spa',
  })
  const server = createServer(async (req, res) => {
    const host = req.headers.host ?? ''
    const port = options.port
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.statusCode = 403
      res.end('The setup wizard only answers on localhost.')
      return
    }
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
    if (url.pathname.startsWith('/brand/')) {
      const brandRoot = resolve(options.repoRoot, 'apps/web/public/brand')
      const file = resolve(brandRoot, url.pathname.slice('/brand/'.length))
      if (file !== brandRoot && !file.startsWith(`${brandRoot}${sep}`)) {
        res.statusCode = 403
        res.end()
        return
      }
      if (!existsSync(file)) {
        res.statusCode = 404
        res.end()
        return
      }
      res.setHeader('content-type', file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream')
      res.end(readFileSync(file))
      return
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'POST' && url.pathname === '/api/launch/deploy') {
        try {
          const started = startDeploy(io)
          res.statusCode = 200
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ ok: true, pid: started.pid, note: 'Publishing in this terminal. The wizard does not upload to the app stores.' }))
        } catch (error) {
          const message = redact(error instanceof Error ? error.message : 'Deploy did not start.', secretValues(io.root))
          res.statusCode = 400
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ ok: false, error: message }))
        }
        return
      }
      try {
        const body = req.method === 'POST' ? await readBody(req) : {}
        const reply = await handleApi(req.method ?? 'GET', url, body, io, port)
        if (reply.redirect) {
          res.statusCode = reply.status
          res.setHeader('location', reply.redirect)
          res.end()
          return
        }
        res.statusCode = reply.status
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(reply.body ?? {}))
      } catch (error) {
        const message = redact(error instanceof Error ? error.message : 'The step failed.', secretValues(io.root))
        res.statusCode = 400
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify({ ok: false, error: message }))
      }
      return
    }
    vite.middlewares(req, res, () => {
      res.statusCode = 404
      res.end('Not found')
    })
  })
  await new Promise<void>((resolve) => server.listen(portSafe(options.port), '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : options.port
  const page = `http://127.0.0.1:${port}/`
  console.log(`Setup wizard at ${page}`)
  if (options.openBrowser) {
    const opener = process.platform === 'darwin' ? 'open' : 'xdg-open'
    spawn(opener, [page], { detached: true, stdio: 'ignore' }).unref()
  }
  return { server, port, page }
}

function portSafe(port: number): number {
  return port
}

export function setupPackageRoot(): string {
  return fileURLToPath(new URL('..', import.meta.url))
}
