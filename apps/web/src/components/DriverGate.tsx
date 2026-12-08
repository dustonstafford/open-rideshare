import { eligibilitySummary } from '../domain/eligibility'
import type { DriverStatus } from '../platform/launch'
import { PrimaryButton } from './PrimaryButton'

export function DriverGate({
  appName,
  status,
  onRequestApproval,
  onBackToRider,
}: {
  appName: string
  status: DriverStatus
  onRequestApproval: () => void
  onBackToRider: () => void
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
      <ol className="steps">
        <li>Profile</li>
        <li>Vehicle</li>
        <li>Documents and insurance</li>
        <li>Inspection</li>
        <li>Pending operator approval</li>
      </ol>
      <ul className="plain-list" aria-label="California eligibility">
        {eligibilitySummary().map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <p className="fine">These are California legal minimums. An operator cannot change them.</p>
      <PrimaryButton onClick={onRequestApproval}>Request approval</PrimaryButton>
      <button type="button" className="text-btn" onClick={onBackToRider}>
        Stay a rider
      </button>
    </section>
  )
}
