import { PrimaryButton } from './PrimaryButton'

export function DriverlessConsentScreen({
  vehicleName,
  fleetName,
  photoUrl,
  agreedAt,
  onAgree,
}: {
  vehicleName: string
  fleetName: string | null
  photoUrl: string
  agreedAt: string | null
  onAgree: () => void
}) {
  const who = fleetName ? `${fleetName} ${vehicleName}` : vehicleName
  return (
    <section className="sheet" data-testid="av-consent" aria-labelledby="av-consent-title">
      <p className="eyebrow">Before your first driverless ride</p>
      <h1 id="av-consent-title">This is a driverless vehicle</h1>
      <img className="consent-photo" src={photoUrl} alt={`${who}, a driverless vehicle`} />
      <p>
        This ride is in a driverless vehicle. No person is driving. You can ask {fleetName ? `${fleetName}'s` : "the fleet's"} remote
        team for help during the ride.
      </p>
      <p>You only need to agree once. We save the time you tap I agree.</p>
      <PrimaryButton onClick={onAgree} disabled={agreedAt !== null}>
        I agree
      </PrimaryButton>
      {agreedAt ? <p>Saved {agreedAt}</p> : null}
    </section>
  )
}
