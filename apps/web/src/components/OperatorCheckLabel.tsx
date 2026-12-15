/** Informational region copy. A span so it can sit inside the fare button. */
export function OperatorCheckLabel({ label }: { label: string | null }) {
  if (!label) return null
  return (
    <span className="check-label" data-testid="operator-checks">
      {label}
    </span>
  )
}
