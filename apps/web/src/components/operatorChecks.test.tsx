import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ActiveTrip } from '../data/types'
import type { RideOption } from '../domain/match'
import { matchPhotoUrls } from '../domain/matchPhotos'
import { operatorCheckLabel } from '../regions/none'
import { RequestCard } from './RequestCard'
import { RideOptionCard } from './RideOptionCard'
import { TripCard } from './TripCard'
import { defaultFilters } from '../domain/match'

const zone = 'America/Los_Angeles'

function option(partial: Partial<RideOption> = {}): RideOption {
  return {
    id: 'civic',
    totalCents: 1800,
    firstName: 'Jordan',
    make: 'Honda',
    model: 'Civic',
    seats: 5,
    rating: 4.9,
    reviewCount: 42,
    minutesUntilPickup: 6,
    pickupAt: '2026-12-08T23:00:00.000Z',
    rideMinutes: 12,
    dropoffAt: '2026-12-08T23:18:00.000Z',
    pickupGraceMinutes: 2,
    operatorChecks: { backgroundCheckOnFile: true, vehicleInspectionOnFile: false },
    ...partial,
  }
}

const trip: ActiveTrip = {
  id: 'live-1',
  option: option(),
  plate: '8NXR241',
  ...matchPhotoUrls({ firstName: 'Jordan', make: 'Honda', model: 'Civic', plate: '8NXR241' }),
  leg: 'to-pickup',
  driver: { lng: -117.17, lat: 32.72 },
  driverStart: { lng: -117.17, lat: 32.72 },
  pickupPoint: { lng: -117.16, lat: 32.72 },
  dropoffPoint: { lng: -117.15, lat: 32.73 },
  pickupLabel: 'Little Italy',
  dropoffLabel: 'Balboa Park',
}

describe('rider check label under none', () => {
  const label = operatorCheckLabel(option().operatorChecks)

  it('shows the label on a fare', () => {
    render(
      <RideOptionCard
        option={option()}
        timeZone={zone}
        selected={false}
        reviewsBeforeRated={5}
        onSelect={() => undefined}
        checkLabel={label}
      />,
    )
    expect(screen.getByTestId('operator-checks')).toHaveTextContent(
      'Background check on file. Vehicle not inspected.',
    )
  })

  it('shows the label on each fare in the list', () => {
    render(
      <RequestCard
        standbySeconds={30}
        remainingSeconds={0}
        standbyActive={false}
        askedCount={1}
        filters={defaultFilters({ maxPickupMinutes: 15, reviewsBeforeRated: 5 })}
        onFilters={() => undefined}
        options={[option()]}
        selectedId="civic"
        onSelect={() => undefined}
        timeZone={zone}
        onConfirm={() => undefined}
        onWaitAgain={() => undefined}
        onCancel={() => undefined}
        checkLabelFor={(checks) => (checks ? operatorCheckLabel(checks) : null)}
      />,
    )
    expect(screen.getByRole('button', { name: /Jordan/ })).toHaveTextContent(
      'Background check on file. Vehicle not inspected.',
    )
  })

  it('shows the same label on driver details', () => {
    render(
      <TripCard
        trip={trip}
        timeZone={zone}
        onShare={() => undefined}
        onEnteredCar={() => undefined}
        onEnd={() => undefined}
        onCancel={() => undefined}
        onReport={() => undefined}
        checkLabel={label}
      />,
    )
    expect(screen.getByRole('heading', { name: /Jordan/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Photo of Jordan' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Photo of Honda Civic, plate 8NXR241' })).toBeInTheDocument()
    expect(screen.getByLabelText('Plate 8NXR241')).toHaveTextContent('8NXR241')
    expect(screen.getByTestId('operator-checks')).toHaveTextContent(
      'Background check on file. Vehicle not inspected.',
    )
  })

  it('leaves the fare and the driver details unlabeled when the region does not ask', () => {
    render(
      <RideOptionCard
        option={option()}
        timeZone={zone}
        selected={false}
        reviewsBeforeRated={5}
        onSelect={() => undefined}
      />,
    )
    expect(screen.queryByTestId('operator-checks')).not.toBeInTheDocument()
    render(
      <TripCard
        trip={trip}
        timeZone={zone}
        onShare={() => undefined}
        onEnteredCar={() => undefined}
        onEnd={() => undefined}
        onCancel={() => undefined}
        onReport={() => undefined}
      />,
    )
    expect(screen.queryByTestId('operator-checks')).not.toBeInTheDocument()
  })
})
