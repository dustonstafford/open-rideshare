import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FleetDesk } from './fleets'

describe('fleet approval', () => {
  it('requires a signed dispatch agreement before approval', () => {
    render(<FleetDesk admin />)
    const northline = screen.getByTestId('fleet-northline')
    expect(within(northline).getByRole('button', { name: 'Approve' })).toBeDisabled()
    expect(within(northline).getByText(/signed dispatch agreement is required/)).toBeInTheDocument()

    const file = new File(['signed-bytes'], 'northline-dispatch.pdf', { type: 'application/pdf' })
    fireEvent.change(within(northline).getByLabelText('Dispatch agreement file for Northline'), {
      target: { files: [file] },
    })
    fireEvent.change(within(northline).getByLabelText('Agreement signed date for Northline'), {
      target: { value: '2027-01-01' },
    })
    expect(within(northline).getByRole('alert')).toHaveTextContent(/future/)
    expect(within(northline).getByRole('button', { name: 'Save agreement' })).toBeDisabled()

    fireEvent.change(within(northline).getByLabelText('Agreement signed date for Northline'), {
      target: { value: '2026-12-01' },
    })
    fireEvent.change(within(northline).getByLabelText('Operator party for Northline'), {
      target: { value: 'City operator' },
    })
    expect(screen.queryByText('signed-bytes')).not.toBeInTheDocument()
    fireEvent.click(within(northline).getByRole('button', { name: 'Save agreement' }))
    expect(within(northline).getByText(/northline-dispatch.pdf, signed 2026-12-01/)).toBeInTheDocument()
    expect(within(northline).getByText(/Northline and City operator/)).toBeInTheDocument()
    expect(within(northline).getByRole('button', { name: 'Approve' })).toBeEnabled()
    fireEvent.click(within(northline).getByRole('button', { name: 'Approve' }))
    expect(northline).toHaveTextContent(/Northline · approved/)
  })
})
