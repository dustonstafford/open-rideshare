import { describe, expect, it, vi } from 'vitest'
import { completeAuthFromUrl } from './oauth'

describe('OAuth return', () => {
  it('does not exchange a code on the web, where detectSessionInUrl already runs', async () => {
    const exchangeCodeForSession = vi.fn()
    const client = { auth: { exchangeCodeForSession, setSession: vi.fn() } }
    await expect(
      completeAuthFromUrl(client as never, 'openrideshare://auth/callback?code=abc', false),
    ).resolves.toBe(false)
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('does not exchange a code from a URL outside the allowlist', async () => {
    const exchangeCodeForSession = vi.fn()
    const client = { auth: { exchangeCodeForSession, setSession: vi.fn() } }
    await expect(completeAuthFromUrl(client as never, 'https://evil.example/?code=stolen', true)).resolves.toBe(false)
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('does not plant a session from implicit access and refresh tokens', async () => {
    const exchangeCodeForSession = vi.fn()
    const setSession = vi.fn()
    const client = { auth: { exchangeCodeForSession, setSession } }
    await expect(
      completeAuthFromUrl(
        client as never,
        'openrideshare://auth/callback#access_token=stolen&refresh_token=stolen',
        true,
      ),
    ).resolves.toBe(false)
    expect(setSession).not.toHaveBeenCalled()
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
  })

  it('exchanges a PKCE code from the native callback path', async () => {
    const exchangeCodeForSession = vi.fn().mockResolvedValue({ error: null })
    const client = { auth: { exchangeCodeForSession, setSession: vi.fn() } }
    await expect(
      completeAuthFromUrl(client as never, 'openrideshare://auth/callback?code=abc', true),
    ).resolves.toBe(true)
    expect(exchangeCodeForSession).toHaveBeenCalledWith('abc')
  })

  it('ignores a code on another native path', async () => {
    const exchangeCodeForSession = vi.fn()
    const client = { auth: { exchangeCodeForSession, setSession: vi.fn() } }
    await expect(completeAuthFromUrl(client as never, 'openrideshare://ride/1?code=abc', true)).resolves.toBe(false)
    expect(exchangeCodeForSession).not.toHaveBeenCalled()
  })
})
