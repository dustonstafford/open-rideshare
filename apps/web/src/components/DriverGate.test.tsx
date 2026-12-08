import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DriverGate } from './DriverGate'

describe('driver onboarding', () => {
  it('shows the California legal minimums and no operator vehicle or age limit', () => {
    render(
      <DriverGate
        appName="Northwind"
        status="none"
        onRequestApproval={() => undefined}
        onBackToRider={() => undefined}
      />,
    )
    expect(screen.getByText(/21 or older/)).toBeInTheDocument()
    expect(screen.getByText(/1 year of driving history/)).toBeInTheDocument()
    expect(screen.getByText(/19-point inspection/)).toBeInTheDocument()
    expect(screen.getByText(/8 or fewer seats/)).toBeInTheDocument()
    expect(screen.getByText(/no vehicle-age limit/)).toBeInTheDocument()
    expect(screen.getByText(/display only/)).toBeInTheDocument()
    expect(screen.queryByText(/checks the operator requires/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: /year/i })).not.toBeInTheDocument()
  })
})
