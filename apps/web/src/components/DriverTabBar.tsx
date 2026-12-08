import type { DrivePage } from '../routing/drive'
import { IconPerson, IconReceipt, IconRide } from './Icons'

const tabs: { id: DrivePage; label: string; name: string; icon: typeof IconRide }[] = [
  { id: 'home', label: 'Drive', name: 'Drive', icon: IconRide },
  { id: 'earnings', label: 'Earnings', name: 'Earnings', icon: IconReceipt },
  { id: 'rates', label: 'Rates', name: 'Rates', icon: IconReceipt },
  { id: 'account', label: 'Account', name: 'Driver account', icon: IconPerson },
]

export function DriverTabBar({ page, onChange }: { page: DrivePage; onChange: (page: DrivePage) => void }) {
  const current = page === 'hotspots' ? 'home' : page
  return (
    <nav className="tabbar" aria-label="Driver">
      {tabs.map((item) => {
        const Icon = item.icon
        const selected = current === item.id
        return (
          <button
            key={item.id}
            type="button"
            className={selected ? 'is-on' : ''}
            aria-current={selected ? 'page' : undefined}
            aria-label={item.name}
            onClick={() => onChange(item.id)}
          >
            <Icon />
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
