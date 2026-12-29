import { expect, test } from '@playwright/test'

test.use({
  viewport: { width: 390, height: 844 },
  geolocation: { latitude: 32.7234, longitude: -117.1687 },
  permissions: ['geolocation'],
})

test('rider can search, see fares immediately, and hide the panel', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('heading', { name: 'Where to?' })).toBeVisible()
  await expect(page.getByText(/Current location|Little Italy|India/i).first()).toBeVisible({ timeout: 15000 })
  await page.getByRole('button', { name: 'Drop-off address' }).click()
  await page.getByPlaceholder('Street address or place').fill('Balboa')
  await page.getByRole('button', { name: /Balboa Park/ }).click()
  await page.getByRole('button', { name: 'Confirm dropoff' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a ride' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByTestId('ride-option').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm ride' })).toBeVisible()
  await expect(page.getByText(/Wait 30 seconds/)).toHaveCount(0)
  await expect(page.locator('.map-marker.is-pickup svg')).toBeVisible()
  await expect(page.locator('.map-marker.is-dropoff svg')).toBeVisible()
  await page.getByTestId('map').click({ position: { x: 40, y: 180 } })
  await expect(page.getByRole('button', { name: 'Show panel' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Choose a ride' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Show panel' }).click()
  await expect(page.getByRole('heading', { name: 'Choose a ride' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Show panel' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Choose a ride' })).toBeHidden()
  await page.getByRole('button', { name: 'Show panel' }).click()
  await expect(page.getByTestId('ride-option').first()).toBeVisible()
})
