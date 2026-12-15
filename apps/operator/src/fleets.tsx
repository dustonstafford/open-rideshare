import { useState } from 'react'
import { expiryWarnings, incidentOverdue } from '../../../packages/fleet-gateway/src/compliance'
import { reviewDateError, signedDateError } from '../../../packages/fleet-gateway/src/permitExpiry'

export const FLEET_NOW = new Date('2026-12-15T12:00:00.000Z')

type FleetStatus = 'pending' | 'approved' | 'suspended' | 'paused'
type ComplaintOwner = 'fleet' | 'operator'

interface FleetIncident {
  id: string
  summary: string
  occurredAt: string
  reportedAt: string | null
}

interface DispatchAgreement {
  fileRef: string
  signedOn: string
  fleetParty: string
  operatorParty: string
}

interface OperatorFleet {
  id: string
  name: string
  status: FleetStatus
  tcpNumber: string | null
  policyNumber: string | null
  insuranceExpiresOn: string | null
  agreement: DispatchAgreement | null
  permits: { label: string; expiresOn: string }[]
  incidents: FleetIncident[]
  complaint: { body: string; owner: ComplaintOwner } | null
}

const sampleFleets: OperatorFleet[] = [
  {
    id: 'northline',
    name: 'Northline',
    status: 'pending',
    tcpNumber: 'PSG441290',
    policyNumber: 'POL-441',
    insuranceExpiresOn: '2027-06-01',
    agreement: null,
    permits: [
      { label: 'CPUC driverless deployment permit', expiresOn: '2027-01-10' },
      { label: 'California DMV driverless deployment permit', expiresOn: '2027-06-01' },
    ],
    incidents: [],
    complaint: null,
  },
  {
    id: 'harbor',
    name: 'Harbor',
    status: 'approved',
    tcpNumber: 'PSG220018',
    policyNumber: 'POL-220',
    insuranceExpiresOn: '2027-01-04',
    agreement: {
      fileRef: 'agreements/harbor/dispatch.pdf',
      signedOn: '2026-11-02',
      fleetParty: 'Harbor',
      operatorParty: 'City operator',
    },
    permits: [
      { label: 'CPUC driverless deployment permit', expiresOn: '2027-06-01' },
      { label: 'California DMV driverless deployment permit', expiresOn: '2027-06-01' },
    ],
    incidents: [
      {
        id: 'curb',
        summary: 'Low-speed curb contact. No injury.',
        occurredAt: '2026-12-14T18:00:00.000Z',
        reportedAt: '2026-12-14T20:00:00.000Z',
      },
      {
        id: 'lane',
        summary: 'Another vehicle changed lanes into the car.',
        occurredAt: '2026-12-13T08:00:00.000Z',
        reportedAt: '2026-12-14T12:00:00.000Z',
      },
    ],
    complaint: { body: 'The car stopped short of the curb.', owner: 'fleet' },
  },
  {
    id: 'coast',
    name: 'Coast',
    status: 'paused',
    tcpNumber: 'PSG009100',
    policyNumber: 'POL-009',
    insuranceExpiresOn: '2026-12-01',
    agreement: null,
    permits: [{ label: 'CPUC driverless deployment permit', expiresOn: '2027-06-01' }],
    incidents: [],
    complaint: null,
  },
  {
    id: 'mesa',
    name: 'Mesa',
    status: 'pending',
    tcpNumber: null,
    policyNumber: null,
    insuranceExpiresOn: null,
    agreement: null,
    permits: [],
    incidents: [],
    complaint: null,
  },
]

function warningsFor(fleet: OperatorFleet) {
  const items = [
    ...(fleet.insuranceExpiresOn ? [{ label: 'Insurance', expiresOn: fleet.insuranceExpiresOn }] : []),
    ...fleet.permits,
  ]
  return expiryWarnings(items, FLEET_NOW)
}

function canApprove(fleet: OperatorFleet): boolean {
  if (fleet.status === 'suspended' || fleet.status === 'approved') return false
  if (!fleet.policyNumber || !fleet.insuranceExpiresOn || !fleet.agreement) return false
  const insurance = expiryWarnings([{ label: 'Insurance', expiresOn: fleet.insuranceExpiresOn }], FLEET_NOW)
  const expired = fleet.insuranceExpiresOn < '2026-12-15'
  return !expired && insurance.every((item) => item.daysLeft >= 0)
}

export function FleetDesk({ admin }: { admin: boolean }) {
  const [fleets, setFleets] = useState(sampleFleets)
  function patch(id: string, change: Partial<OperatorFleet>) {
    setFleets((current) => current.map((fleet) => (fleet.id === id ? { ...fleet, ...change } : fleet)))
  }
  return (
    <section data-testid="operator-fleets">
      <h1>Fleets</h1>
      <p className="lede">
        Approve, suspend, or review a self-driving fleet. Insurance and a signed dispatch agreement are required before
        approval.
      </p>
      <ul>
        {fleets.map((fleet) => {
          const warnings = warningsFor(fleet)
          const insured = Boolean(fleet.policyNumber && fleet.insuranceExpiresOn)
          return (
            <li key={fleet.id} data-testid={`fleet-${fleet.id}`}>
              <strong>{fleet.name}</strong> · {fleet.status}
              <p>
                {insured
                  ? `Insurance ${fleet.policyNumber}, expires ${fleet.insuranceExpiresOn}`
                  : 'Proof of insurance is required.'}
              </p>
              <p>{fleet.tcpNumber ? `TCP ${fleet.tcpNumber}` : 'TCP number is required for California.'}</p>
              {fleet.agreement ? (
                <p>
                  Dispatch agreement {fleet.agreement.fileRef}, signed {fleet.agreement.signedOn}. Parties:{' '}
                  {fleet.agreement.fleetParty} and {fleet.agreement.operatorParty}.
                </p>
              ) : (
                <DispatchAgreementFields
                  fleetName={fleet.name}
                  admin={admin}
                  onSave={(agreement) => patch(fleet.id, { agreement })}
                />
              )}
              {fleet.id === 'mesa' && <DmvReviewFields />}
              {warnings.map((warning) => (
                <p key={warning.label} className="callout" role="status">
                  {warning.label} expires in {warning.daysLeft} days ({warning.expiresOn}).
                </p>
              ))}
              {fleet.status === 'paused' && <p className="warn">Paused because a permit or the insurance expired.</p>}
              {fleet.incidents.map((incident) => {
                const overdue = incidentOverdue(
                  Date.parse(incident.occurredAt),
                  incident.reportedAt ? Date.parse(incident.reportedAt) : null,
                  FLEET_NOW.getTime(),
                )
                return (
                  <p key={incident.id}>
                    {incident.summary} {overdue ? <span className="overdue">Overdue report</span> : <span>Reported on time</span>}
                  </p>
                )
              })}
              {fleet.complaint && (
                <p>
                  Complaint with the {fleet.complaint.owner}: {fleet.complaint.body}
                  {admin && fleet.complaint.owner === 'fleet' && (
                    <button
                      type="button"
                      onClick={() => {
                        const complaint = fleet.complaint
                        if (!complaint) return
                        patch(fleet.id, { complaint: { ...complaint, owner: 'operator' } })
                      }}
                    >
                      Take over
                    </button>
                  )}
                </p>
              )}
              <div className="row-actions">
                <button
                  type="button"
                  disabled={!admin || !canApprove(fleet)}
                  onClick={() => patch(fleet.id, { status: 'approved' })}
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={!admin || fleet.status !== 'approved'}
                  onClick={() => patch(fleet.id, { status: 'suspended' })}
                >
                  Suspend
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function DispatchAgreementFields({
  fleetName,
  admin,
  onSave,
}: {
  fleetName: string
  admin: boolean
  onSave: (agreement: DispatchAgreement) => void
}) {
  const [fileRef, setFileRef] = useState('')
  const [signedOn, setSignedOn] = useState('')
  const [fleetParty, setFleetParty] = useState(fleetName)
  const [operatorParty, setOperatorParty] = useState('')
  const signedError = signedOn ? signedDateError(signedOn, FLEET_NOW) : null
  const ready = Boolean(fileRef && signedOn && !signedError && fleetParty.trim() && operatorParty.trim())
  return (
    <div data-testid="dispatch-agreement">
      <p>A signed dispatch agreement is required before approval.</p>
      <label>
        Agreement file
        <input
          aria-label={`Dispatch agreement file for ${fleetName}`}
          type="file"
          disabled={!admin}
          onChange={(event) => {
            const file = event.target.files?.[0]
            setFileRef(file?.name ?? '')
          }}
        />
      </label>
      {fileRef ? <p>File reference {fileRef}</p> : null}
      <label>
        Signed date
        <input
          aria-label={`Agreement signed date for ${fleetName}`}
          type="date"
          value={signedOn}
          disabled={!admin}
          onChange={(event) => setSignedOn(event.target.value)}
        />
      </label>
      <label>
        Fleet party
        <input
          aria-label={`Fleet party for ${fleetName}`}
          value={fleetParty}
          disabled={!admin}
          onChange={(event) => setFleetParty(event.target.value)}
        />
      </label>
      <label>
        Operator party
        <input
          aria-label={`Operator party for ${fleetName}`}
          value={operatorParty}
          disabled={!admin}
          onChange={(event) => setOperatorParty(event.target.value)}
        />
      </label>
      {signedError ? <p role="alert">{signedError}</p> : null}
      <button
        type="button"
        disabled={!admin || !ready}
        onClick={() =>
          onSave({
            fileRef,
            signedOn,
            fleetParty: fleetParty.trim(),
            operatorParty: operatorParty.trim(),
          })
        }
      >
        Save agreement
      </button>
    </div>
  )
}

function DmvReviewFields() {
  const [tcp, setTcp] = useState('')
  const [reviewOn, setReviewOn] = useState('')
  const error = reviewOn ? reviewDateError(reviewOn, FLEET_NOW) : null
  return (
    <div>
      <label>
        TCP number
        <input aria-label="TCP number" value={tcp} onChange={(event) => setTcp(event.target.value)} />
      </label>
      <label>
        DMV review date
        <input
          aria-label="DMV review date"
          type="date"
          value={reviewOn}
          onChange={(event) => setReviewOn(event.target.value)}
        />
      </label>
      <p>When the DMV permit has no printed expiry, this review date is the expiry. It can be at most 1 year out.</p>
      {error ? <p role="alert">{error}</p> : null}
      {tcp && reviewOn && !error ? <p>Review date {reviewOn} is the expiry for TCP {tcp}.</p> : null}
    </div>
  )
}
