import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { operatorSiteBase } from '../web/operator.config'

const pages = process.env.GITHUB_PAGES === 'true'

export default defineConfig({
  base: operatorSiteBase({ githubPages: pages }),
  plugins: [
    react(),
    {
      name: 'operator-spa-fallback',
      apply: 'build',
      closeBundle() {
        copyFileSync(resolve('dist/index.html'), resolve('dist/404.html'))
      },
    },
  ],
  server: { host: '127.0.0.1', port: 5174, fs: { allow: ['..'] } },
  preview: { host: '127.0.0.1', port: 4174 },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.ts' },
})
