import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RateAssistant } from './RateAssistant'

const wageFloor = {
  wageModuleEnabled: true,
  floorPerMileMicrocents: 0,
  floorPerMinuteMicrocents: 41_820_000,
  ceilingPerMileMicrocents: null,
  ceilingPerMinuteMicrocents: null,
}

function fillSample() {
  fireEvent.click(screen.getByRole('button', { name: 'Fill a sample cost sheet' }))
}

describe('rate assistant', () => {
  it('starts empty, leaves the minimum off, and does not offer a trip-length refusal or a base fee', () => {
    render(<RateAssistant demo onBack={() => undefined} />)
    expect(screen.getByRole('group', { name: 'Free pickup grace, minutes' })).toHaveTextContent('2 min')
    expect(screen.getByRole('group', { name: 'Max extra wait a rider can buy, minutes' })).toHaveTextContent('10 min')
    expect(screen.getByLabelText('Loading and unloading, minutes')).toHaveValue('2')
    expect(screen.getByLabelText('Turnaround after drop-off, minutes')).toHaveValue('2')
    expect(screen.getByRole('checkbox', { name: 'Also spread per-ride time into my rates' })).not.toBeChecked()
    expect(screen.getByText(/count them twice/i)).toBeInTheDocument()
    expect(screen.getByText(/This is not a base fee/)).toBeInTheDocument()
    expect(screen.getByText(/There is no minimum trip distance/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /minimum distance/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /base fee/i })).toBeNull()
    expect(screen.getAllByText(/not tax advice/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/stays off until you accept it/)).toBeInTheDocument()
  })

  it('keeps Use suggestion from turning the minimum on, then accepts it separately', () => {
    render(<RateAssistant demo onBack={() => undefined} />)
    fillSample()
    expect(screen.queryByLabelText('Self-employment tax percent')).toBeNull()
    expect(screen.getByLabelText('Online hours you expect this year')).toBeInTheDocument()
    expect(screen.getAllByText(/Schedule SE/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Suggested \$0\.450 per mile and \$0\.408 per minute/)).toBeInTheDocument()
    expect(screen.getByText(/Suggested minimum \$3\.25/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use suggestion' }))
    expect(screen.getByText(/Minimum fare is off/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use this minimum' }))
    expect(screen.getByText(/Minimum fare \$3\.25/)).toBeInTheDocument()
  })

  it('leaves per-ride minutes out of the minimum when they are spread into the rate', () => {
    render(<RateAssistant demo onBack={() => undefined} />)
    fillSample()
    fireEvent.change(screen.getByLabelText('Rides'), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Also spread per-ride time into my rates' }))
    expect(screen.getAllByText(/does not pay them twice/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Per-ride time, spread into the rate/)).toBeInTheDocument()
    expect(screen.getByText(/Suggested minimum \$0\.75/)).toBeInTheDocument()
    expect(screen.queryByText(/Suggested minimum \$3\.25/)).toBeNull()
  })

  it('computes an electric cost per mile and hides a small area sample', () => {
    render(<RateAssistant demo onBack={() => undefined} />)
    fireEvent.click(screen.getByRole('button', { name: 'Electric' }))
    fireEvent.change(screen.getByLabelText('Price per kWh'), { target: { value: '0.16' } })
    fireEvent.change(screen.getByLabelText('Miles per kWh'), { target: { value: '4' } })
    expect(screen.getByText('$0.160 per kWh ÷ 4 miles per kWh = $0.040 per mile.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Sample of 24 drivers' }))
    expect(screen.getByText(/\$1\.100/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sample under 10' }))
    expect(screen.getByText(/Fewer than 10 other drivers/)).toBeInTheDocument()
    expect(screen.queryByText(/9\.99/)).toBeNull()
    expect(screen.queryByText(/999/)).toBeNull()
  })

  it('rejects a typed rate under the floor and keeps the exact suggestion above it', () => {
    render(<RateAssistant demo bounds={wageFloor} onBack={() => undefined} />)
    fillSample()
    fireEvent.click(screen.getByRole('button', { name: 'Use suggestion' }))
    expect(screen.queryByText(/below the operator floor/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Your per-mile rate'), { target: { value: '0.10' } })
    fireEvent.change(screen.getByLabelText('Your per-minute rate'), { target: { value: '0.10' } })
    expect(screen.getByRole('alert')).toHaveTextContent(/below the operator floor/)
  })

  it('warns when a car payment and depreciation would count the same drop twice', () => {
    render(<RateAssistant demo onBack={() => undefined} />)
    fillSample()
    expect(screen.queryByText(/both set/i)).toBeNull()
    fireEvent.change(screen.getByLabelText('Car payment per month'), { target: { value: '200' } })
    expect(screen.getByText(/both set/i)).toBeInTheDocument()
  })
})
