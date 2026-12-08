export function tripShareUrl(domain: string, token: string): string {
  const host = domain.replace(/^https?:\/\//, '').replace(/\/$/, '')
  return `https://${host}/?trip=${encodeURIComponent(token)}`
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}
