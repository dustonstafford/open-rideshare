import { operator } from '../../operator.config'

/**
 * Which backend the factories construct.
 * Demo mode and a missing Supabase URL or anon key stay on the mocks, so the
 * GitHub Pages preview does not need a project.
 */
export interface BackendConfig {
  kind: 'mock' | 'supabase'
  demo: boolean
  supabaseUrl: string
  supabaseAnonKey: string
  googleClientId: string
}

export interface BackendEnv {
  demo?: string
  supabaseUrl?: string
  supabaseAnonKey?: string
  googleClientId?: string
}

export function backendConfig(
  env: BackendEnv = {
    demo: import.meta.env.VITE_DEMO,
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
    supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  },
  file: { supabaseUrl: string; supabaseAnonKey: string; googleClientId: string } = operator.auth,
): BackendConfig {
  const supabaseUrl = (env.supabaseUrl || file.supabaseUrl || '').trim()
  const supabaseAnonKey = (env.supabaseAnonKey || file.supabaseAnonKey || '').trim()
  const googleClientId = (env.googleClientId || file.googleClientId || '').trim()
  const demo = env.demo === 'true'
  const kind = demo || !supabaseUrl || !supabaseAnonKey ? 'mock' : 'supabase'
  return { kind, demo, supabaseUrl, supabaseAnonKey, googleClientId }
}

export function useMockBackend(): boolean {
  return backendConfig().kind === 'mock'
}
