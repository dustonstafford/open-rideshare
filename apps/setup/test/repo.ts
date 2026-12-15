import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))

export function realConfig(): string {
  return join(repoRoot, 'apps/web/operator.config.ts')
}

/** A git repo with the same ignore rules the wizard relies on. */
export function tempRepo(): string {
  const root = mkdtempSync(join(tmpdir(), 'rideshare-setup-'))
  execFileSync('git', ['init'], { cwd: root })
  writeFileSync(join(root, '.gitignore'), 'deploy/out/\n.env\n.env.*\n!.env.example\n.setup/\n')
  mkdirSync(join(root, 'apps/web/public/brand'), { recursive: true })
  cpSync(realConfig(), join(root, 'apps/web/operator.config.ts'))
  return root
}

export function trackedFiles(root: string): string[] {
  execFileSync('git', ['add', '-A'], { cwd: root })
  const out = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: root, encoding: 'utf8' })
  return out.split('\n').map((line) => line.trim()).filter(Boolean)
}
