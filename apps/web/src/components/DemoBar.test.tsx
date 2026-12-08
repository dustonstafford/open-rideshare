import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { demoBanner } from '../demo/preview'
import { DemoBar } from './DemoBar'

describe('demo bar', () => {
  it('stays hidden unless the preview build asks for it', () => {
    const { container } = render(<DemoBar enabled={false} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the fake-data banner and the three roles', () => {
    render(<DemoBar enabled />)
    expect(screen.getByText(demoBanner)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rider' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Driver' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Operator' })).toBeInTheDocument()
  })
})
