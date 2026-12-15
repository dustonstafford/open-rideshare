/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

export {}

declare global {
  interface ImportMetaEnv {
    readonly VITE_DEMO?: string
    readonly VITE_SUPABASE_URL?: string
    readonly VITE_SUPABASE_ANON_KEY?: string
    readonly VITE_GOOGLE_CLIENT_ID?: string
  }
  interface Window {
    __MAP_READY?: boolean
  }
}
