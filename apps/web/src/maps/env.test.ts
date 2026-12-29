import { describe, expect, it } from 'vitest'
import { mapsEnv } from './env'

describe('maps env', () => {
  it('falls back to the operator config Supabase URL and anon key', () => {
    const env = mapsEnv(
      { supabaseUrl: '', supabaseAnonKey: '' },
      { supabaseUrl: 'http://file.example', supabaseAnonKey: 'file-anon' },
    )
    expect(env.supabaseUrl).toBe('http://file.example')
    expect(env.supabaseAnonKey).toBe('file-anon')
  })

  it('lets a Vite value override the operator config', () => {
    const env = mapsEnv(
      { supabaseUrl: 'http://env.example', supabaseAnonKey: 'env-anon', publicOsm: 'true' },
      { supabaseUrl: 'http://file.example', supabaseAnonKey: 'file-anon' },
    )
    expect(env.supabaseUrl).toBe('http://env.example')
    expect(env.publicOsm).toBe(true)
  })
})
