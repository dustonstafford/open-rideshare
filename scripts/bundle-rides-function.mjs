import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const result = spawnSync(
  'npx',
  [
    '--yes',
    'esbuild',
    resolve(root, 'supabase/functions/rides/handler.ts'),
    '--bundle',
    '--format=esm',
    '--platform=neutral',
    `--alias:@open-rideshare/engine=${resolve(root, 'packages/engine/src/index.ts')}`,
    `--outfile=${resolve(root, 'supabase/functions/rides/bundled.js')}`,
  ],
  { stdio: 'inherit' },
)
if (result.status !== 0) process.exit(result.status ?? 1)
