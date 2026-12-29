import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DriverDesk } from './DriverDesk'
import { demoDriverPayouts, emptyDriverPayouts } from '../driver/payouts'

describe('driver offer', () => {
  it('shows New for a rider with fewer than 5 reviews', () => {
    render(
      <DriverDesk
        initialView="offer"
        initialOnline
        focusRequestId="jamie"
        page="home"
        reviewsBeforeRated={5}
        onNavigate={() => undefined}
      />,
    )
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.queryByText(/★/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Google Maps' })).toBeNull()
  })

  it('reports a ride offer by id once while the driver stays online', () => {
    const onRideOffer = vi.fn()
    const { rerender } = render(
      <DriverDesk
        initialView="home"
        page="home"
        initialOnline
        reviewsBeforeRated={5}
        onNavigate={() => undefined}
        onRideOffer={onRideOffer}
      />,
    )
    expect(onRideOffer).toHaveBeenCalledTimes(1)
    expect(onRideOffer.mock.calls[0]?.[0]).toMatchObject({ id: 'alex' })
    rerender(
      <DriverDesk
        initialView="home"
        page="home"
        initialOnline
        reviewsBeforeRated={5}
        onNavigate={() => undefined}
        onRideOffer={onRideOffer}
      />,
    )
    expect(onRideOffer).toHaveBeenCalledTimes(1)
  })

  it('shows Online as pressed while the driver is online, and Offline when they switch', () => {
    render(
      <DriverDesk initialView="home" page="home" initialOnline reviewsBeforeRated={5} onNavigate={() => undefined} />,
    )
    const online = screen.getByRole('button', { name: 'Online' })
    const offline = screen.getByRole('button', { name: 'Offline' })
    expect(online).toHaveAttribute('aria-pressed', 'true')
    expect(offline).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('checkbox', { name: /offline/i })).toBeNull()
    fireEvent.click(offline)
    expect(screen.getByRole('heading', { name: 'You are offline' })).toBeInTheDocument()
    expect(offline).toHaveAttribute('aria-pressed', 'true')
    expect(online).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows an optional positioning card when the idle driver has a worthwhile zone', () => {
    render(
      <DriverDesk
        initialView="home"
        page="home"
        initialOnline
        idleDemo
        reviewsBeforeRated={5}
        onNavigate={() => undefined}
      />,
    )
    const card = screen.getByTestId('driver-positioning-card')
    expect(card).toHaveTextContent(/Higher likelihood of getting a ride near /)
    expect(screen.getByRole('link', { name: 'Navigate' }).getAttribute('href')).toContain('google.com/maps/dir')
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument()
    expect(screen.getByText(/no penalty/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Navigate' }))
    expect(screen.getByTestId('driver-positioning-heading')).toHaveTextContent(/optional/i)
    fireEvent.click(screen.getByRole('button', { name: 'Not heading there' }))
    const firstZone = card.textContent ?? ''
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    const next = screen.queryByTestId('driver-positioning-card')
    if (next) expect(next.textContent).not.toBe(firstZone)
  })

  it('shows per-operator take rates so a driver can move to the cheapest operator', () => {
    render(
      <DriverDesk
        initialView="earnings"
        page="earnings"
        initialOnline
        reviewsBeforeRated={5}
        payouts={demoDriverPayouts}
        onNavigate={() => undefined}
      />,
    )
    expect(screen.getByTestId('driver-earnings')).toBeInTheDocument()
    expect(screen.getByTestId('trip-earnings-total')).toHaveTextContent('$63.50')
    expect(screen.getByText('Trip earnings. Pending, available, and paid below come from the same ledger.')).toBeInTheDocument()
    expect(screen.getByTestId('operator-take-rates')).toHaveTextContent('Harbor Co-op')
    expect(screen.getByTestId('operator-take-rates')).toHaveTextContent(/take rate/)
    expect(screen.getByTestId('cheapest-operator')).toHaveTextContent('Harbor Co-op')
    expect(screen.getByTestId('driver-payouts')).toHaveTextContent('Pending')
    expect(screen.getByTestId('driver-payouts')).toHaveTextContent('Available')
    expect(screen.getByTestId('payout-history')).toHaveTextContent('standard')
    expect(screen.getByText(/standard payout costs you nothing/i)).toBeInTheDocument()
  })

  it('keeps instant payout off until the driver picks it and then shows the processor cost', () => {
    render(
      <DriverDesk
        initialView="earnings"
        page="earnings"
        initialOnline
        reviewsBeforeRated={5}
        payouts={demoDriverPayouts}
        onNavigate={() => undefined}
      />,
    )
    expect(screen.queryByTestId('instant-payout-quote')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Use instant payout' }))
    expect(screen.getByTestId('instant-payout-quote')).toHaveTextContent(/Processor cost/)
    expect(screen.getByRole('button', { name: 'Confirm instant payout' })).toBeInTheDocument()
  })

  it('shows a consistent demo total and a way to appeal a fault decision', () => {
    render(
      <DriverDesk
        initialView="earnings"
        page="earnings"
        initialOnline
        reviewsBeforeRated={5}
        payouts={demoDriverPayouts}
        onNavigate={() => undefined}
      />,
    )
    expect(screen.getByTestId('driver-payouts')).toHaveTextContent('$22.40')
    expect(screen.getByTestId('driver-payouts')).toHaveTextContent('$18.60')
    expect(screen.getByTestId('driver-payouts')).toHaveTextContent('$22.50')
    expect(screen.getByTestId('driver-dispute-appeal')).toHaveTextContent('Appeal a fault decision')
  })

  it('does not show demo payout money on a live empty ledger', () => {
    render(
      <DriverDesk
        initialView="earnings"
        page="earnings"
        initialOnline
        reviewsBeforeRated={5}
        payouts={emptyDriverPayouts}
        onNavigate={() => undefined}
      />,
    )
    expect(screen.getByTestId('trip-earnings-total')).toHaveTextContent('$0.00')
    expect(screen.getByTestId('driver-payouts')).not.toHaveTextContent('$22.40')
  })

  it('keeps a ramp or lift off until claimed, then shows pending verification', () => {
    render(
      <DriverDesk initialView="rates" page="rates" initialOnline reviewsBeforeRated={5} onNavigate={() => undefined} />,
    )
    const ramp = screen.getByRole('checkbox', { name: 'My car is wheelchair-accessible (ramp or lift)' })
    const folding = screen.getByRole('checkbox', { name: 'Carries a folding wheelchair' })
    expect(ramp).not.toBeChecked()
    expect(folding).toBeChecked()
    expect(screen.queryByText(/Pending verification/)).toBeNull()
    fireEvent.click(ramp)
    expect(ramp).toBeChecked()
    expect(screen.getByRole('status')).toHaveTextContent(/Pending verification/)
  })
})
