import { describe, expect, it } from 'vitest'
import { isAllowedAppUrl, isNativeAuthCallback, nativeAuthRedirect } from './allowlist'

const config = {
  domain: 'rides.example.com',
  urlScheme: 'openrideshare',
  extra: ['https://auth.example.com/callback'],
  allowHttpLocalhost: true,
}

const storeConfig = { ...config, allowHttpLocalhost: false }

describe('deep link allowlist', () => {
  it('allows the operator site, the custom scheme, and local Capacitor origins', () => {
    expect(isAllowedAppUrl('https://rides.example.com/?trip=1', config)).toBe(true)
    expect(isAllowedAppUrl('https://www.rides.example.com/drive', config)).toBe(true)
    expect(isAllowedAppUrl('openrideshare://auth/callback?code=abc', config)).toBe(true)
    expect(isAllowedAppUrl('https://localhost/', config)).toBe(true)
    expect(isAllowedAppUrl('http://127.0.0.1:5173/', config)).toBe(true)
    expect(isAllowedAppUrl('capacitor://localhost/', config)).toBe(true)
    expect(isAllowedAppUrl('https://auth.example.com/callback?code=1', config)).toBe(true)
  })

  it('rejects another host, a script URL, and plain http on the public site', () => {
    expect(isAllowedAppUrl('https://evil.example/?code=stolen', config)).toBe(false)
    expect(isAllowedAppUrl('javascript:alert(1)', config)).toBe(false)
    expect(isAllowedAppUrl('http://rides.example.com/', config)).toBe(false)
    expect(isAllowedAppUrl('otherapp://auth/callback', config)).toBe(false)
  })

  it('allows http localhost only in a development build', () => {
    expect(isAllowedAppUrl('http://localhost:5173/', storeConfig)).toBe(false)
    expect(isAllowedAppUrl('http://127.0.0.1:5173/', storeConfig)).toBe(false)
    expect(isAllowedAppUrl('https://localhost/', storeConfig)).toBe(true)
    expect(isAllowedAppUrl('capacitor://localhost/', storeConfig)).toBe(true)
  })

  it('accepts only the native auth callback path', () => {
    expect(isNativeAuthCallback('openrideshare://auth/callback?code=abc', config)).toBe(true)
    expect(isNativeAuthCallback('openrideshare://ride/123?code=abc', config)).toBe(false)
    expect(isNativeAuthCallback('https://rides.example.com/?code=abc', config)).toBe(false)
  })

  it('builds the native OAuth return from the operator scheme', () => {
    expect(nativeAuthRedirect(config)).toBe('openrideshare://auth/callback')
  })
})
