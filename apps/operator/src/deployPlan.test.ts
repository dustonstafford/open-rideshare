import { describe, expect, it } from 'vitest'
import { planStaticDeploy, staticRedirects } from './deployPlan'

describe('static deploy plan', () => {
  it('publishes the operator app on a subdomain by default', () => {
    const plan = planStaticDeploy({
      domain: 'rides.example.com',
      placement: 'subdomain',
      subdomain: 'ops',
      path: '/ops',
      host: 'cloudflare',
    })
    expect(plan.combined).toBe(false)
    expect(plan.operatorBase).toBe('/')
    expect(plan.sites.map((site) => site.hostname)).toEqual(['rides.example.com', 'ops.rides.example.com'])
  })

  it('can publish the operator app at /ops on the rider site', () => {
    const plan = planStaticDeploy({
      domain: 'rides.example.com',
      placement: 'path',
      subdomain: 'ops',
      path: '/ops',
      host: 'netlify',
    })
    expect(plan.combined).toBe(true)
    expect(plan.operatorBase).toBe('/ops/')
    expect(plan.operatorMount).toBe('ops')
    expect(staticRedirects(plan)).toBe('/ops/* /ops/index.html 200\n/* /index.html 200\n')
  })

  it('keeps the GitHub Pages preview at /operator/', () => {
    const plan = planStaticDeploy({
      domain: 'rides.example.com',
      placement: 'subdomain',
      subdomain: 'ops',
      path: '/ops',
      host: 'github-pages',
      pagesPreview: true,
    })
    expect(plan.operatorBase).toBe('/open-rideshare/operator/')
    expect(plan.operatorMount).toBe('operator')
  })

  it('tells a GitHub Pages subdomain deploy that one repository is one site', () => {
    const plan = planStaticDeploy({
      domain: 'rides.example.com',
      placement: 'subdomain',
      subdomain: 'ops',
      path: '/ops',
      host: 'github-pages',
    })
    expect(plan.combined).toBe(false)
    expect(plan.note).toContain('OPS_PAGES_REPO')
  })
})
