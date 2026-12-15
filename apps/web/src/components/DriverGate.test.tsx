import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { noneRegion } from '../regions/none'
import { DriverGate } from './DriverGate'

function stepNames(): string[] {
  return within(screen.getByRole('list', { name: 'Become a driver steps' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '')
}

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
    expect(screen.getByText(/An operator cannot change them/)).toBeInTheDocument()
    expect(stepNames()).toEqual([
      'Profile',
      'Vehicle',
      'Documents and insurance',
      'Inspection',
      'Pending operator approval',
    ])
  })

  it('shows no eligibility rules when the region is none', () => {
    render(
      <DriverGate
        appName="Northwind"
        status="none"
        region={noneRegion}
        onRequestApproval={() => undefined}
        onBackToRider={() => undefined}
      />,
    )
    expect(screen.queryByText(/21 or older/)).not.toBeInTheDocument()
    expect(screen.queryByText(/19-point inspection/)).not.toBeInTheDocument()
    expect(screen.getByText(/No contributed eligibility rules apply here/)).toBeInTheDocument()
    expect(screen.getByText(/cannot add a driver-age or vehicle limit/)).toBeInTheDocument()
    expect(stepNames()).toEqual([
      'Profile',
      'Vehicle',
      'Documents and insurance',
      'Pending operator approval',
    ])
  })
})
