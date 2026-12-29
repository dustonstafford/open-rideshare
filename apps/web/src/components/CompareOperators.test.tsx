import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { currentLocationPlace, samplePlaces } from '../data/mock/places'
import { CompareOperators } from './CompareOperators'

const balboa = samplePlaces.find((place) => place.id === 'balboa')!

describe('Compare operators view', () => {
  it('shows Best Match, home and other labels, price, ETA, fee share, and rating', async () => {
    render(
      <CompareOperators
        trip={{ pickup: currentLocationPlace, dropoff: balboa }}
        onPickHome={() => undefined}
        onClose={() => undefined}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Compare operators' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByTestId('operator-quote').length).toBeGreaterThan(1))
    expect(screen.getByRole('radio', { name: 'Best Match' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Cheapest' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Fastest' })).toBeInTheDocument()
    expect(screen.getAllByText('Best Match').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Cheapest').length).toBeGreaterThan(1)
    expect(screen.getAllByText('Fastest').length).toBeGreaterThan(1)
    expect(screen.getByText('Home')).toBeInTheDocument()
    expect(screen.getAllByText('Other operator').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Operator fee/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Driver share/).length).toBeGreaterThan(0)
    expect(screen.getByText('Harbor Co-op')).toBeInTheDocument()
    expect(screen.queryByText('Dune LA')).not.toBeInTheDocument()
    const bestFirst = screen.getAllByTestId('operator-quote')[0]
    expect(bestFirst).toHaveTextContent('Harbor Co-op')
    expect(bestFirst).toHaveTextContent('Best Match')
    expect(bestFirst).toHaveTextContent('Cheapest')
    fireEvent.click(screen.getByRole('radio', { name: 'Fastest' }))
    expect(screen.getByRole('radio', { name: 'Fastest' })).toBeChecked()
    expect(screen.getAllByTestId('operator-quote')[0]).toHaveTextContent('Fastest')
    fireEvent.click(screen.getByRole('radio', { name: 'Cheapest' }))
    expect(screen.getAllByTestId('operator-quote')[0]).toHaveTextContent('Cheapest')
    fireEvent.click(screen.getByRole('button', { name: /Harbor Co-op/ }))
    expect(screen.getByTestId('operator-handoff')).toHaveTextContent('Continue with Harbor Co-op')
    expect(screen.getByTestId('operator-handoff')).toHaveTextContent(/name, phone, and account stay with this app/)
  })
})
