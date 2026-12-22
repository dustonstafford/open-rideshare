import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Dashboard } from './dashboard'
import { demoCoveragePlan } from './coveragePlan'

describe('fleet coverage', () => {
  it('shows mixed human and self-driving cars, demand balance, and advisory recommendations', () => {
    const plan = demoCoveragePlan()
    expect(plan.summary.humanOnline).toBeGreaterThan(0)
    expect(plan.summary.autonomousOnline).toBeGreaterThan(0)
    expect(plan.zones.some((zone) => zone.suppressed)).toBe(true)
    expect(plan.recommendations.every((row) => row.advisory)).toBe(true)

    render(<Dashboard role="operator_admin" initialPage="coverage" />)
    expect(screen.getByRole('heading', { name: 'Fleet coverage' })).toBeInTheDocument()
    expect(screen.getByTestId('operator-coverage-view')).toBeInTheDocument()
    expect(screen.getByText(/does not keep a location trail/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Online cars' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Demand zones' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Positioning advice' })).toBeInTheDocument()
    expect(screen.getAllByText(/Self-driving/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Human/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Hidden until 5 riders/)).toBeInTheDocument()
  })
})
