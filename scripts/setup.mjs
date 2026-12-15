import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const setup = join(root, 'apps/setup')

if (!existsSync(join(setup, 'node_modules'))) {
  const install = spawnSync('npm', ['install', '--prefix', setup], { stdio: 'inherit', cwd: root })
  if (install.status !== 0) process.exit(install.status ?? 1)
}

const child = spawnSync('npm', ['run', 'setup', '--prefix', setup, '--', ...process.argv.slice(2)], {
  stdio: 'inherit',
  cwd: root,
})
process.exit(child.status ?? 1)
