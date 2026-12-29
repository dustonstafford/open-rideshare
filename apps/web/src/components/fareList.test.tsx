import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { defaultFilters, type RideOption } from '../domain/match'
import { historyReceipts } from '../data/mock/receipts'
import { chargedCents } from '../domain/receipt'
import { ReceiptView } from './ReceiptView'
import { RequestCard } from './RequestCard'
import { RideOptionCard } from './RideOptionCard'

const zone = 'America/Los_Angeles'

function option(partial: Partial<RideOption> & Pick<RideOption, 'id' | 'totalCents'>): RideOption {
  return {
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
    operatorChecks: { backgroundCheckOnFile: true, vehicleInspectionOnFile: true },
    ...partial,
  }
}

describe('fare row', () => {
  it('shows a New badge instead of the star average under 5 reviews', () => {
    render(
      <RideOptionCard
        option={option({ id: 'new', totalCents: 1800, firstName: 'Quinn', rating: 4.2, reviewCount: 3, model: 'Crosstrek' })}
        timeZone={zone}
        selected={false}
        reviewsBeforeRated={5}
        onSelect={() => undefined}
      />,
    )
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.queryByText(/4\.2/)).not.toBeInTheDocument()
    expect(screen.queryByText(/plate/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.queryByText(/Standard|XL|Per-mile/)).not.toBeInTheDocument()
    expect(screen.getByText(/Crosstrek/)).toBeInTheDocument()
    expect(screen.getByText(/5 seats/)).toBeInTheDocument()
  })

  it('shows the star average once the driver has 5 reviews', () => {
    render(
      <RideOptionCard
        option={option({ id: 'rated', totalCents: 2100, reviewCount: 5, rating: 4.8 })}
        timeZone={zone}
        selected
        reviewsBeforeRated={5}
        onSelect={() => undefined}
      />,
    )
    expect(screen.getByText('★ 4.8')).toBeInTheDocument()
    expect(screen.queryByText('New')).not.toBeInTheDocument()
  })
})

describe('request filters', () => {
  const filters = defaultFilters({ maxPickupMinutes: 15, reviewsBeforeRated: 5 })
  const fares = [
    option({ id: 'a', totalCents: 2200, firstName: 'Riley', minutesUntilPickup: 8 }),
    option({ id: 'b', totalCents: 3100, firstName: 'Sam', minutesUntilPickup: 4, rating: 4.6, reviewCount: 18 }),
  ]

  it('puts Include new drivers next to the rating filter and lists fares', async () => {
    const onSelect = vi.fn()
    render(
      <RequestCard
        standbySeconds={30}
        remainingSeconds={0}
        standbyActive={false}
        askedCount={2}
        filters={filters}
        onFilters={() => undefined}
        options={fares}
        selectedId="a"
        onSelect={onSelect}
        timeZone={zone}
        onConfirm={() => undefined}
        onWaitAgain={() => undefined}
        onCancel={() => undefined}
      />,
    )
    expect(screen.getByRole('checkbox', { name: 'Include new drivers' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '4.8+' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Cheapest' })).toBeChecked()
    expect(screen.queryByText(/specific car model/i)).not.toBeInTheDocument()
    expect(screen.getAllByTestId('ride-option')).toHaveLength(2)
    expect(screen.queryByTestId('operator-checks')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sam/ }))
    expect(onSelect).toHaveBeenCalledWith('b')
  })

  it('shows fares immediately and does not start a standby wait', () => {
    render(
      <RequestCard
        askedCount={2}
        filters={filters}
        onFilters={() => undefined}
        options={fares}
        selectedId="a"
        onSelect={() => undefined}
        timeZone={zone}
        onConfirm={() => undefined}
        onWaitAgain={() => undefined}
        onCancel={() => undefined}
      />,
    )
    expect(screen.getByText('Choose a ride')).toBeInTheDocument()
    expect(screen.getAllByTestId('ride-option')).toHaveLength(2)
    expect(screen.queryByText('Wait 30 seconds for more drivers')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm ride' })).toBeInTheDocument()
  })

  it('says when no verified wheelchair-accessible vehicle is available', () => {
    const onFilters = vi.fn()
    render(
      <RequestCard
        standbySeconds={30}
        remainingSeconds={0}
        standbyActive={false}
        askedCount={2}
        filters={{ ...filters, wheelchairAccessibleOnly: true }}
        onFilters={onFilters}
        options={[]}
        selectedId={null}
        onSelect={() => undefined}
        timeZone={zone}
        onConfirm={() => undefined}
        onWaitAgain={() => undefined}
        onCancel={() => undefined}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/No wheelchair-accessible vehicle is available/)
    expect(screen.getByRole('status')).toHaveTextContent(/folding wheelchair/)
    fireEvent.click(screen.getByRole('button', { name: 'Use a folding wheelchair instead' }))
    expect(onFilters).toHaveBeenCalledWith(expect.objectContaining({ wheelchairAccessibleOnly: false }))
  })
})

describe('receipt view', () => {
  it('shows card processing, high-demand adjustment, and the tip in the charged total', () => {
    const receipt = historyReceipts[0]
    render(<ReceiptView receipt={receipt} timeZone={zone} onBack={() => undefined} onReport={() => undefined} />)
    expect(screen.getByText('Card processing')).toBeInTheDocument()
    expect(screen.getByTestId('receipt-split')).toHaveTextContent(/Operator fee/)
    expect(screen.getByTestId('receipt-split')).toHaveTextContent(/Driver share/)
    expect(screen.getByText('High-demand adjustment')).toBeInTheDocument()
    expect(screen.getByText('Tip')).toBeInTheDocument()
    expect(screen.getByTestId('amount-charged')).toHaveTextContent('$28.10')
    expect(chargedCents(receipt)).toBe(2810)
    expect(screen.getByRole('button', { name: 'Report a safety issue' })).toBeInTheDocument()
  })

  it('labels a receipt that used approximate pilot routing', () => {
    const receipt = { ...historyReceipts[0], approximateRouting: true }
    render(<ReceiptView receipt={receipt} timeZone={zone} onBack={() => undefined} />)
    expect(screen.getByTestId('receipt-approximate')).toHaveTextContent(/Approximate pilot routing/)
  })
})
