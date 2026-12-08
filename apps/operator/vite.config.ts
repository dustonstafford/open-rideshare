import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const pages = process.env.GITHUB_PAGES === 'true'

export default defineConfig({
  base: pages ? '/open-rideshare/operator/' : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5174 },
  preview: { host: '127.0.0.1', port: 4174 },
  test: { environment: 'node' },
})
