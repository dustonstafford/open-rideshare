/** Date-only values expire at the end of that UTC day. */
export function permitExpiry(expiresOn: string): Date | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiresOn.trim())
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    const parsed = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
      return null
    }
    return parsed
  }
  const instant = new Date(expiresOn)
  if (Number.isNaN(instant.getTime())) return null
  return instant
}
