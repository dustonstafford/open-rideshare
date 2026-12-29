import { describe, expect, it, vi } from 'vitest'
import { completeAuthFromUrl } from './oauth'

describe('OAuth return', () => {
  it('does not exchange a code from a URL outside the allowlist', async () => {
    const exchangeCodeForSession = vi.fn()
    const client = { auth: { exchangeCodeForSession, setSession: vi.fn() } }
    await expect(completeAuthFromUrl(client as never, 'https://evil.example/?code=stolen')).resolves.toBe(false)
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('exchanges a code from the operator scheme', async () => {
    const exchangeCodeForSession = vi.fn().mockResolvedValue({ error: null })
    const client = { auth: { exchangeCodeForSession, setSession: vi.fn() } }
    await expect(completeAuthFromUrl(client as never, 'openrideshare://auth/callback?code=abc')).resolves.toBe(true)
    expect(exchangeCodeForSession).toHaveBeenCalledWith('abc')
  })
})
