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

describe('supabase stays in its folder', () => {
  it('does not import the Supabase SDK from screens or domain code', () => {
    const root = resolve(process.cwd(), 'src')
    const offenders = sourceFiles(root).filter((file) => {
      if (file.includes(`${resolve(root, 'backend/supabase')}`)) return false
      return /from '@supabase\/supabase-js'/.test(readFileSync(file, 'utf8'))
    })
    expect(offenders).toEqual([])
  })
})
