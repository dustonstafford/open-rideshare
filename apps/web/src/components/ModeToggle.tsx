export function ModeToggle({
  mode,
  onChange,
}: {
  mode: 'rider' | 'driver'
  onChange: (mode: 'rider' | 'driver') => void
}) {
  return (
    <div className="mode-toggle" role="radiogroup" aria-label="App mode">
      {(['rider', 'driver'] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={mode === value}
          className={mode === value ? 'is-on' : ''}
          onClick={() => onChange(value)}
        >
          {value === 'rider' ? 'Rider' : 'Driver'}
        </button>
      ))}
    </div>
  )
}
