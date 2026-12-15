/**
 * Build the rider app and the operator app, then publish both.
 *
 *   node --experimental-strip-types scripts/deploy-static.ts
 *   STATIC_HOST=cloudflare node --experimental-strip-types scripts/deploy-static.ts
 *   STATIC_HOST=netlify node --experimental-strip-types scripts/deploy-static.ts
 *   STATIC_HOST=github-pages node --experimental-strip-types scripts/deploy-static.ts
 *
 * With no STATIC_HOST, the script builds and writes deploy/out, then stops.
 * ops.placement in apps/web/operator.config.ts chooses a subdomain or /ops.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { planStaticDeploy, staticRedirects, type StaticHost } from '../apps/operator/src/deployPlan.ts'
import { operator } from '../apps/web/operator.config.ts'

const root = resolve(import.meta.dirname, '..')
const pagesPreview = process.argv.includes('--pages-preview')
const host = process.env.STATIC_HOST as StaticHost | undefined
const plan = planStaticDeploy({
  domain: operator.domain,
  placement: operator.ops.placement,
  subdomain: operator.ops.subdomain,
  path: operator.ops.path,
  host: host ?? 'cloudflare',
  pagesPreview,
})

const buildEnv = {
  ...process.env,
  GITHUB_PAGES: pagesPreview ? 'true' : '',
  VITE_DEMO: pagesPreview ? 'true' : '',
}

run('npm', ['run', 'build'], resolve(root, 'apps/web'), buildEnv)
run('npm', ['run', 'build'], resolve(root, 'apps/operator'), buildEnv)

const out = resolve(root, 'deploy/out')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

if (plan.combined) {
  cpSync(resolve(root, 'apps/web/dist'), out, { recursive: true })
  const mount = resolve(out, plan.operatorMount)
  mkdirSync(mount, { recursive: true })
  cpSync(resolve(root, 'apps/operator/dist'), mount, { recursive: true })
  if (pagesPreview) cpSync(resolve(root, 'prototype'), resolve(out, 'prototype'), { recursive: true })
  writeFileSync(resolve(out, '_redirects'), staticRedirects(plan))
} else {
  cpSync(resolve(root, 'apps/web/dist'), resolve(out, 'rider'), { recursive: true })
  cpSync(resolve(root, 'apps/operator/dist'), resolve(out, 'ops'), { recursive: true })
  writeFileSync(resolve(out, 'rider/_redirects'), '/* /index.html 200\n')
  writeFileSync(resolve(out, 'ops/_redirects'), '/* /index.html 200\n')
  writeFileSync(resolve(out, 'ops/_headers'), '/*\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n')
}

console.log(plan.note)
console.log(`Rider base ${plan.riderBase}. Operator base ${plan.operatorBase}.`)
for (const site of plan.sites) console.log(`  ${site.id}: https://${site.hostname}`)

if (!host) {
  console.log('Set STATIC_HOST to cloudflare, netlify, or github-pages to publish deploy/out.')
  process.exit(0)
}

if (host === 'cloudflare') publishCloudflare()
else if (host === 'netlify') publishNetlify()
else if (host === 'github-pages') publishGitHubPages()
else {
  console.error('STATIC_HOST must be cloudflare, netlify, or github-pages.')
  process.exit(1)
}

function publishCloudflare() {
  requireEnv(['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'])
  const riderProject = process.env.CLOUDFLARE_RIDER_PROJECT ?? 'rideshare-rider'
  const opsProject = process.env.CLOUDFLARE_OPS_PROJECT ?? 'rideshare-ops'
  if (plan.combined) {
    wrangler(out, riderProject)
    return
  }
  wrangler(resolve(out, 'rider'), riderProject)
  wrangler(resolve(out, 'ops'), opsProject)
}

function publishNetlify() {
  requireEnv(['NETLIFY_AUTH_TOKEN', 'NETLIFY_RIDER_SITE_ID'])
  netlify(plan.combined ? out : resolve(out, 'rider'), process.env.NETLIFY_RIDER_SITE_ID ?? '')
  if (!plan.combined) {
    requireEnv(['NETLIFY_OPS_SITE_ID'])
    netlify(resolve(out, 'ops'), process.env.NETLIFY_OPS_SITE_ID ?? '')
  }
}

function publishGitHubPages() {
  if (!plan.combined && !process.env.OPS_PAGES_REPO) {
    console.error(plan.note)
    process.exit(1)
  }
  console.log('GitHub Pages publishes from GitHub Actions, with Source set to GitHub Actions.')
  console.log(`The site directory is ${out}.`)
  if (process.env.OPS_PAGES_REPO) console.log(`Ops repository: ${process.env.OPS_PAGES_REPO}`)
}

function wrangler(dir: string, project: string) {
  run('npx', ['--yes', 'wrangler@4', 'pages', 'deploy', dir, `--project-name=${project}`, '--commit-dirty=true'], root)
}

function netlify(dir: string, site: string) {
  run('npx', ['--yes', 'netlify-cli', 'deploy', '--prod', `--dir=${dir}`, `--site=${site}`], root, {
    NETLIFY_AUTH_TOKEN: process.env.NETLIFY_AUTH_TOKEN,
  })
}

function requireEnv(names: string[]) {
  const missing = names.filter((name) => !process.env[name])
  if (missing.length > 0) {
    console.error(`Missing ${missing.join(', ')}`)
    process.exit(1)
  }
}

function run(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
