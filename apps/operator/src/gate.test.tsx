import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { previewFromLocation, OperatorApp } from './App'
import { Dashboard } from './dashboard'
import { demoOperatorPayments, emptyOperatorPayments } from './payments'

describe('operator screens', () => {
  it('ignores a screen query unless this is the demo build', () => {
    expect(previewFromLocation('?screen=admin', false)).toBeNull()
    expect(previewFromLocation('?screen=enroll', true)).toBe('enroll')
  })

  it('shows the shared login and the authenticator enrollment', () => {
    render(<OperatorApp preview="login" />)
    expect(screen.getByRole('heading', { name: 'Open Rideshare' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeInTheDocument()

    render(<OperatorApp preview="enroll" />)
    expect(screen.getByRole('heading', { name: 'Set up an authenticator' })).toBeInTheDocument()
    expect(screen.getByLabelText('Six-digit code')).toBeInTheDocument()
    expect(screen.getByText(/aal2/)).toBeInTheDocument()
  })

  it('disables rate, fee, and approval controls for support', () => {
    render(<Dashboard role="operator_support" initialPage="rates" />)
    expect(screen.getByRole('button', { name: 'Save floor' })).toBeDisabled()
    expect(screen.getByLabelText('Per-mile floor (cents)')).toBeDisabled()
    expect(screen.getByText(/Support can view this/)).toBeInTheDocument()
  })

  it('leaves those controls available for an admin', () => {
    render(<Dashboard role="operator_admin" initialPage="rates" />)
    expect(screen.getByRole('button', { name: 'Save floor' })).toBeEnabled()
    render(<Dashboard role="operator_admin" initialPage="approvals" />)
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled()
    render(<Dashboard role="operator_support" initialPage="disputes" payments={demoOperatorPayments} />)
    expect(screen.getAllByRole('button', { name: 'Mark resolved' })[0]).toBeDisabled()
    expect(screen.getByText(/Case 1842/)).toBeInTheDocument()
    render(<Dashboard role="operator_admin" initialPage="payouts" payments={demoOperatorPayments} />)
    expect(screen.getByTestId('operator-payouts')).toHaveTextContent('3 days')
    expect(screen.getByTestId('operator-payouts')).toHaveTextContent('fee $0.00')
  })

  it('does not show demo payout money when the live ledger is empty', () => {
    render(<Dashboard role="operator_admin" initialPage="payouts" payments={emptyOperatorPayments} />)
    expect(screen.getByTestId('operator-payouts')).toHaveTextContent('$0.00')
    expect(screen.getByTestId('operator-payouts')).not.toHaveTextContent('$39.60')
  })

  it('shows the admin pilot settings and keeps one switch from clearing another', () => {
    render(<Dashboard role="operator_admin" initialPage="pilot" />)
    expect(screen.getByRole('heading', { name: 'Pilot settings' })).toBeInTheDocument()
    const pilot = screen.getByRole('checkbox', { name: 'Pilot mode' })
    const ledger = screen.getByRole('checkbox', { name: 'Ledger-only settlement' })
    fireEvent.click(ledger)
    expect(ledger).toBeChecked()
    expect(pilot).not.toBeChecked()
    fireEvent.click(pilot)
    expect(pilot).toBeChecked()
    expect(ledger).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Approximate pilot routing' }))
    expect(screen.getByRole('checkbox', { name: 'Approximate pilot routing' })).toBeChecked()
    expect(pilot).toBeChecked()
    expect(ledger).toBeChecked()
  })

  it('hides pilot settings from support', () => {
    render(<Dashboard role="operator_support" initialPage="rates" />)
    expect(screen.queryByRole('button', { name: 'Pilot settings' })).toBeNull()
  })

  it('requires a written reason and a confirmation before finding a payee at fault', () => {
    render(<Dashboard role="operator_admin" initialPage="disputes" payments={demoOperatorPayments} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Find payee at fault' })[0]!)
    expect(screen.getByRole('button', { name: 'Review at-fault decision' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Written reason'), { target: { value: 'The trip log does not match.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Review at-fault decision' }))
    expect(screen.getByRole('button', { name: 'Confirm payee at fault' })).toBeInTheDocument()
  })
})
