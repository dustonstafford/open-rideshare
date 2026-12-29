import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { locationPermissionBody, PermissionPrompt } from './PermissionPrompt'

describe('permission prompts', () => {
  it('explains online location, the 7-day trip trace, and uses Continue', () => {
    render(<PermissionPrompt kind="location-online" onAllow={() => undefined} onSkip={() => undefined} />)
    expect(screen.getByRole('dialog', { name: 'Location while you are online' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Location while you are online' })).toBeInTheDocument()
    expect(screen.getByText(/Going offline stops it/)).toBeInTheDocument()
    expect(screen.getByText(/GPS trace may be kept for up to 7 days/)).toBeInTheDocument()
    expect(screen.queryByText(/does not keep a location trail/)).toBeNull()
    expect(screen.queryByText(/Android/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument()
  })

  it('keeps web and phone location copy short and platform-specific', () => {
    expect(locationPermissionBody('web')).toMatch(/this page uses your location/)
    expect(locationPermissionBody('ios')).toMatch(/if you leave the app/)
    expect(locationPermissionBody('android')).toMatch(/if you leave the app/)
    expect(locationPermissionBody('android')).not.toMatch(/Android/)
  })

  it('explains the in-app fallback for notifications', () => {
    render(<PermissionPrompt kind="notifications" onAllow={() => undefined} onSkip={() => undefined} />)
    expect(screen.getByText(/still appear in the app/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument()
  })
})
