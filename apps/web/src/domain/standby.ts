export function standbyTitle(seconds: number): string {
  const unit = seconds === 1 ? 'second' : 'seconds'
  return `Wait ${seconds} ${unit} for more drivers`
}

export function standbyAgainLabel(seconds: number): string {
  const unit = seconds === 1 ? 'second' : 'seconds'
  return `Wait another ${seconds} ${unit}`
}

/**
 * An exact count of one would point at a single offline driver, so the
 * screen uses a bucket instead of the number.
 */
export function askedDriversCopy(count: number): string {
  if (count <= 0) return 'Looking for nearby drivers'
  if (count === 1) return 'Asked nearby drivers'
  return `Asked ${count} nearby drivers`
}

export function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safe / 60)
  const rest = safe % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}
