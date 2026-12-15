/**
 * Process stand-in for Supabase Vault.
 * A deployment stores the secret with `vault.create_secret` and keeps only the name
 * on the fleet row. This map is the same contract: read and write by name, never by
 * putting the secret on the fleet record.
 */
export class MemoryVault {
  private readonly values = new Map<string, string>()

  put(name: string, secret: string): void {
    const key = name.trim()
    if (!key) throw new Error('vault name is empty')
    if (this.values.has(key)) throw new Error('vault name already exists')
    this.values.set(key, secret)
  }

  read(name: string): string | null {
    return this.values.get(name) ?? null
  }
}
