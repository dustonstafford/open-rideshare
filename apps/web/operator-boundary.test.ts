import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = resolve(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return name.endsWith('.ts') || name.endsWith('.tsx') ? [path] : []
  })
}

describe('rider bundle boundary', () => {
  it('does not import the operator app or its staff roles', () => {
    const root = resolve(process.cwd(), 'src')
    const text = sourceFiles(root).map((file) => readFileSync(file, 'utf8')).join('\n')
    expect(text).not.toContain('apps/operator')
    expect(text).not.toContain('operator_admin')
    expect(text).not.toContain('operator_support')
    expect(text).not.toContain('Set up an authenticator')
    expect(text).not.toContain('Market signals')
  })
})
