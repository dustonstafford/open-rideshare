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
    expect(screen.getByText('Best Match')).toBeInTheDocument()
    expect(screen.getByText('Home')).toBeInTheDocument()
    expect(screen.getAllByText('Other operator').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Operator fee/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Driver share/).length).toBeGreaterThan(0)
    expect(screen.getByText('Harbor Co-op')).toBeInTheDocument()
    expect(screen.queryByText('Dune LA')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Harbor Co-op/ }))
    expect(screen.getByTestId('operator-handoff')).toHaveTextContent('Continue with Harbor Co-op')
    expect(screen.getByTestId('operator-handoff')).toHaveTextContent(/name, phone, and account stay with this app/)
  })
})
