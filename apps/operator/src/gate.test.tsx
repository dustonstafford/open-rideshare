import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { previewFromLocation, OperatorApp } from './App'
import { Dashboard } from './dashboard'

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
    render(<Dashboard role="operator_support" initialPage="disputes" />)
    expect(screen.getByRole('button', { name: 'Mark resolved' })).toBeDisabled()
    expect(screen.getByText(/Case 1842/)).toBeInTheDocument()
    render(<Dashboard role="operator_admin" initialPage="payouts" />)
    expect(screen.getByTestId('operator-payouts')).toHaveTextContent('3 days')
    expect(screen.getByTestId('operator-payouts')).toHaveTextContent('fee $0.00')
  })
})
