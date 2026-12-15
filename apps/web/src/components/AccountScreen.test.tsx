import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AccountScreen } from './AccountScreen'

const session = {
  userId: 'u1',
  name: 'Alex Rivera',
  email: 'alex.rivera@gmail.com',
  provider: 'google' as const,
  role: 'rider' as const,
}

function renderAccount(role: 'rider' | 'pending_driver' | 'driver') {
  render(
    <AccountScreen
      appName="Northwind"
      description="Request a ride."
      session={session}
      role={role}
      onDriveWithUs={() => undefined}
      onSwitchToDriving={() => undefined}
      theme="light"
      onTheme={() => undefined}
      settings={{
        standbyWindowSeconds: 30,
        maxPickupMinutes: 15,
        reviewsBeforeRated: 5,
        tipsEnabled: true,
        timezone: 'America/Los_Angeles',
        areaName: 'San Diego',
      }}
      emergencyName=""
      emergencyPhone=""
      onEmergency={() => undefined}
      supportEnabled={false}
      termsUrl=""
      privacyUrl=""
      notificationPermission={null}
      onEnableNotifications={() => undefined}
      onOpenPayment={() => undefined}
      onOpenHelp={() => undefined}
      onSignOut={() => undefined}
    />,
  )
}

describe('rider account', () => {
  it('offers Drive with us and no mode toggle', () => {
    renderAccount('rider')
    expect(screen.getByRole('button', { name: /Drive with us/ })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'App mode' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Driver' })).toBeNull()
  })

  it('shows only pending status for an applicant', () => {
    renderAccount('pending_driver')
    expect(screen.getByRole('status').textContent).toMatch(/Pending operator approval/)
    expect(screen.queryByRole('button', { name: /Drive with us/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Switch to driving/ })).toBeNull()
  })
})
