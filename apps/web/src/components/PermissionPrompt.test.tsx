import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PermissionPrompt } from './PermissionPrompt'

describe('permission prompts', () => {
  it('explains background location and that going offline stops it', () => {
    render(<PermissionPrompt kind="location-online" onAllow={() => undefined} onSkip={() => undefined} />)
    expect(screen.getByRole('dialog', { name: 'Location while you are online' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Location while you are online' })).toBeInTheDocument()
    expect(screen.getByText(/Going offline stops it/)).toBeInTheDocument()
    expect(screen.getByText(/does not keep a location trail/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Allow location' })).toBeInTheDocument()
  })

  it('explains the in-app fallback for notifications', () => {
    render(<PermissionPrompt kind="notifications" onAllow={() => undefined} onSkip={() => undefined} />)
    expect(screen.getByText(/still appear in the app/)).toBeInTheDocument()
  })
})
