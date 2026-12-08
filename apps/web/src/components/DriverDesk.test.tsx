import { render, screen } from '@testing-library/react'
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
})
