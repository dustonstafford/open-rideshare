import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DriverDesk } from './DriverDesk'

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
