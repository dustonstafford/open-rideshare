import { describe, expect, it } from 'vitest'
import { backendConfig } from './config'

const file = { supabaseUrl: '', supabaseAnonKey: '', googleClientId: '' }

describe('backend config', () => {
  it('uses the mocks when the demo flag is set, even with a URL', () => {
    const config = backendConfig(
      { demo: 'true', supabaseUrl: 'http://127.0.0.1:54321', supabaseAnonKey: 'anon' },
      file,
    )
    expect(config.kind).toBe('mock')
    expect(config.demo).toBe(true)
  })

  it('uses the mocks when the URL or the anon key is missing', () => {
    expect(backendConfig({ supabaseUrl: '', supabaseAnonKey: 'anon' }, file).kind).toBe('mock')
    expect(backendConfig({ supabaseUrl: 'http://127.0.0.1:54321', supabaseAnonKey: '' }, file).kind).toBe('mock')
  })

  it('uses Supabase when a URL and anon key are set and demo is off', () => {
    const config = backendConfig(
      {
        demo: 'false',
        supabaseUrl: 'http://127.0.0.1:54321',
        supabaseAnonKey: 'anon-key',
        googleClientId: 'google-client',
      },
      file,
    )
    expect(config.kind).toBe('supabase')
    expect(config.googleClientId).toBe('google-client')
  })

  it('lets an env value override the committed operator config', () => {
    const config = backendConfig(
      { supabaseUrl: 'http://env.example', supabaseAnonKey: 'env-anon' },
      { supabaseUrl: 'http://file.example', supabaseAnonKey: 'file-anon', googleClientId: 'file-google' },
    )
    expect(config.supabaseUrl).toBe('http://env.example')
    expect(config.supabaseAnonKey).toBe('env-anon')
    expect(config.googleClientId).toBe('file-google')
  })
})
