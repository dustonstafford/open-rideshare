export type StaticHost = 'cloudflare' | 'netlify' | 'github-pages'
export type OpsPlacement = 'subdomain' | 'path'

export interface DeploySite {
  id: 'rider' | 'ops'
  hostname: string
}

export interface DeployPlan {
  placement: OpsPlacement
  riderBase: string
  operatorBase: string
  /** True when both apps are files in one site directory. */
  combined: boolean
  /** Directory name under the rider site. Empty when the ops app has its own origin. */
  operatorMount: string
  sites: DeploySite[]
  /** Shown when the host cannot publish the chosen placement as one site. */
  note: string
}

function cleanPath(path: string): string {
  const withSlash = path.startsWith('/') ? path : `/${path}`
  return withSlash.endsWith('/') ? withSlash : `${withSlash}/`
}

function mountName(path: string): string {
  return cleanPath(path).replaceAll('/', '')
}

export function planStaticDeploy(input: {
  domain: string
  placement: OpsPlacement
  subdomain: string
  path: string
  host: StaticHost
  /** This repository's public preview copies the operator build to /operator/. */
  pagesPreview?: boolean
}): DeployPlan {
  const domain = input.domain.replace(/\/$/, '')
  if (input.pagesPreview) {
    return {
      placement: 'path',
      riderBase: '/open-rideshare/',
      operatorBase: '/open-rideshare/operator/',
      combined: true,
      operatorMount: 'operator',
      sites: [{ id: 'rider', hostname: 'dustonstafford.github.io' }],
      note: 'The public preview is one GitHub Pages site. The operator app stays at /operator/ with the fake authenticator step.',
    }
  }

  if (input.placement === 'path') {
    const base = cleanPath(input.path)
    return {
      placement: 'path',
      riderBase: '/',
      operatorBase: base,
      combined: true,
      operatorMount: mountName(base),
      sites: [{ id: 'rider', hostname: domain }],
      note: `Both apps publish to ${domain}. The operator app is at ${base}.`,
    }
  }

  const opsHost = `${input.subdomain}.${domain}`
  const note =
    input.host === 'github-pages'
      ? 'GitHub Pages serves one site per repository. Set OPS_PAGES_REPO to a second repository for the ops hostname, or set ops.placement to path so both apps share this site.'
      : `The rider app publishes to ${domain}. The operator app publishes to ${opsHost}.`
  return {
    placement: 'subdomain',
    riderBase: '/',
    operatorBase: '/',
    combined: false,
    operatorMount: '',
    sites: [
      { id: 'rider', hostname: domain },
      { id: 'ops', hostname: opsHost },
    ],
    note,
  }
}

/** Host redirect file. The ops path is listed before the rider fallback. */
export function staticRedirects(plan: DeployPlan): string {
  if (!plan.combined || !plan.operatorMount) return '/* /index.html 200\n'
  const mount = plan.operatorMount
  return `/${mount}/* /${mount}/index.html 200\n/* /index.html 200\n`
}
