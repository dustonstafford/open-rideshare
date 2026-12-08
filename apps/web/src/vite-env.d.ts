/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

export {}

declare global {
  interface ImportMetaEnv {
    readonly VITE_DEMO?: string
  }
  interface Window {
    __MAP_READY?: boolean
  }
}
