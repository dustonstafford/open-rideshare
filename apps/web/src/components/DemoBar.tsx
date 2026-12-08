import { demoBanner, demoMode, driverStatusKey } from '../demo/preview'
import { withBase } from '../routing/base'

export function DemoBar({ enabled = demoMode }: { enabled?: boolean }) {
  if (!enabled) return null
  function open(role: 'rider' | 'driver' | 'operator') {
    if (role === 'operator') {
      window.location.assign(withBase('/operator/'))
      return
    }
    localStorage.setItem(driverStatusKey, role === 'driver' ? 'approved' : 'none')
    window.location.assign(withBase(role === 'driver' ? '/drive' : '/'))
  }
  return (
    <div className="demo-bar">
      <p>{demoBanner}</p>
      <div role="group" aria-label="Demo role">
        <button type="button" onClick={() => open('rider')}>
          Rider
        </button>
        <button type="button" onClick={() => open('driver')}>
          Driver
        </button>
        <button type="button" onClick={() => open('operator')}>
          Operator
        </button>
      </div>
    </div>
  )
}
