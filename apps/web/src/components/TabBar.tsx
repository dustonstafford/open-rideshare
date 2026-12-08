import { IconPerson, IconReceipt, IconRide } from './Icons'

export type TabId = 'ride' | 'history' | 'account'

const tabs: { id: TabId; label: string; name: string; icon: typeof IconRide }[] = [
  { id: 'ride', label: 'Ride', name: 'Ride', icon: IconRide },
  { id: 'history', label: 'History', name: 'History and receipts', icon: IconReceipt },
  { id: 'account', label: 'Account', name: 'Account and settings', icon: IconPerson },
]

export function TabBar({ tab, onChange }: { tab: TabId; onChange: (tab: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Primary">
      {tabs.map((item) => {
        const Icon = item.icon
        const selected = tab === item.id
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
