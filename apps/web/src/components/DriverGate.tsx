import type { DriverStatus } from '../platform/launch'
import { activeRegion } from '../regions/active'
import type { RegionModule } from '../regions/types'
import { PrimaryButton } from './PrimaryButton'

export function DriverGate({
  appName,
  status,
  onRequestApproval,
  onBackToRider,
  region = activeRegion,
}: {
  appName: string
  status: DriverStatus
  onRequestApproval: () => void
  onBackToRider: () => void
  /** Defaults to the region selected in operator.config.ts. */
  region?: RegionModule
}) {
  if (status === 'approved') {
    return (
      <section className="sheet" aria-labelledby="driver-title">
        <h1 id="driver-title">Driver mode</h1>
        <p className="lede">
          You're approved on {appName}. Going online and trips will show up here. The operator dashboard is a
          separate app. Driver mode will later include a minimum rider rating and an Include new riders control.
        </p>
        <button type="button" className="text-btn" onClick={onBackToRider}>
          Back to rider
        </button>
      </section>
    )
  }
  if (status === 'pending') {
    return (
      <section className="sheet" aria-labelledby="driver-title">
        <h1 id="driver-title">Pending operator approval</h1>
        <p className="lede">
          You can't go online yet. Your operator reviews your profile, vehicle, documents, and insurance before
          you drive.
        </p>
        <PrimaryButton onClick={onBackToRider}>Back to rider</PrimaryButton>
      </section>
    )
  }
  return (
    <section className="sheet" aria-labelledby="driver-title">
      <h1 id="driver-title">Become a driver</h1>
      <p className="lede">
        Rider mode only needed a sign-in. Driving on {appName} starts with setup, then your operator approves the
        account.
      </p>
      <ol className="steps" aria-label="Become a driver steps">
        {driverSteps(region).map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {region.driverCopy.length > 0 && (
        <ul className="plain-list" aria-label="Driver eligibility">
          {region.driverCopy.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      )}
      {region.driverNote && <p className="fine">{region.driverNote}</p>}
      <PrimaryButton onClick={onRequestApproval}>Request approval</PrimaryButton>
      <button type="button" className="text-btn" onClick={onBackToRider}>
        Stay a rider
      </button>
    </section>
  )
}

/** Inspection is a region's rule. A region with no inspection, including none, does not list that step. */
export function driverSteps(region: RegionModule): string[] {
  return [
    'Profile',
    'Vehicle',
    'Documents and insurance',
    ...(region.eligibility?.inspection ? ['Inspection'] : []),
    'Pending operator approval',
  ]
}
