import { expect, test, type Browser, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const mailpit = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
const riderEmail = 'rider@example.com'
const driverEmail = 'driver@example.com'
const artifactDir = process.env.LIVE_RIDE_ARTIFACT_DIR ?? resolve(tmpdir(), 'live-ride-artifacts')

async function latestMagicLink(email: string, afterMs: number): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const list = await fetch(`${mailpit}/api/v1/messages`)
    const body = (await list.json()) as {
      messages?: { ID: string; Created?: string; To: { Address: string }[] }[]
    }
    const matches = (body.messages ?? [])
      .filter((message) => message.To?.some((to) => to.Address.toLowerCase() === email.toLowerCase()))
      .filter((message) => !message.Created || Date.parse(message.Created) >= afterMs - 2000)
      .sort((left, right) => Date.parse(right.Created ?? '') - Date.parse(left.Created ?? ''))
    const match = matches[0]
    if (match) {
      const detail = await fetch(`${mailpit}/api/v1/message/${match.ID}`)
      const message = (await detail.json()) as { HTML?: string; Text?: string }
      const haystack = `${message.HTML ?? ''}\n${message.Text ?? ''}`
      const link = haystack.match(/https?:\/\/[^\s"'<>]+/g)?.find((href) => href.includes('token') || href.includes('magic') || href.includes('verify'))
      if (link) return link.replace(/&amp;/g, '&')
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 500))
  }
  throw new Error(`No magic link for ${email}`)
}

async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  const requestedAt = Date.now()
  await page.getByRole('button', { name: 'Continue with email' }).click()
  await expect(page.getByText('Check your email for a sign-in link.')).toBeVisible()
  const link = await latestMagicLink(email, requestedAt)
  await page.goto(link)
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20000 })
}

async function allowLocationIfAsked(page: Page) {
  const prompt = page.getByRole('dialog', { name: 'Location while you are online' })
  if (await prompt.isVisible().catch(() => false)) {
    await prompt.getByRole('button', { name: 'Continue' }).click()
  }
}

async function openSession(browser: Browser, email: string, path: string) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    geolocation: { latitude: 32.7234, longitude: -117.1687 },
    permissions: ['geolocation'],
  })
  const page = await context.newPage()
  await signIn(page, email)
  if (path !== '/') await page.goto(path)
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20000 })
  return { context, page }
}

test('rider and driver complete a live ride in two browsers', async ({ browser }) => {
  mkdirSync(artifactDir, { recursive: true })
  const driver = await openSession(browser, driverEmail, '/drive')
  const rider = await openSession(browser, riderEmail, '/')

  await allowLocationIfAsked(driver.page)
  const online = driver.page.getByRole('button', { name: 'Online' })
  if ((await online.getAttribute('aria-pressed')) !== 'true') await online.click()
  await allowLocationIfAsked(driver.page)
  await expect(driver.page.getByRole('heading', { name: 'You are online' })).toBeVisible()

  await expect(rider.page.getByText(/Current location|India/i).first()).toBeVisible({ timeout: 20000 })
  await rider.page.getByRole('button', { name: 'Drop-off address' }).click()
  await rider.page.getByPlaceholder('Street address or place').fill('Balboa')
  await rider.page.getByRole('button', { name: /Balboa Park/ }).click()
  await rider.page.getByRole('button', { name: 'Confirm dropoff' }).click()
  await expect(rider.page.getByRole('heading', { name: 'Choose a ride' })).toBeVisible({ timeout: 20000 })
  await rider.page.getByRole('radio', { name: 'Best match' }).click()
  await expect(rider.page.getByRole('button', { name: 'Confirm ride' })).toBeVisible({ timeout: 15000 })
  await expect(rider.page.getByText(/Honda Civic/i).first()).toBeVisible()
  await rider.page.getByTestId('ride-option').scrollIntoViewIfNeeded()
  await rider.page.screenshot({ path: resolve(artifactDir, 'live-rider-fares-390.png'), fullPage: true })
  await rider.page.getByRole('button', { name: 'Confirm ride' }).click()

  // Online rides auto-accept. The driver sees the booked pickup and can decline inside the grace window.
  const accept = driver.page.getByRole('button', { name: 'Accept' })
  const pickup = driver.page.getByRole('heading', { name: /Pick up Alex/ })
  await expect(accept.or(pickup)).toBeVisible({ timeout: 30000 })
  if (await accept.isVisible().catch(() => false)) {
    await driver.page.screenshot({ path: resolve(artifactDir, 'live-driver-offer-390.png'), fullPage: true })
    await accept.click()
  }
  await expect(pickup).toBeVisible({ timeout: 15000 })
  await expect(driver.page.getByRole('button', { name: 'Decline' })).toBeVisible()
  if (!(await driver.page.getByRole('button', { name: 'Accept' }).isVisible().catch(() => false))) {
    await driver.page.screenshot({ path: resolve(artifactDir, 'live-driver-offer-390.png'), fullPage: true })
  }

  const simulate = driver.page.getByRole('button', { name: 'Pilot: simulate movement along the route' })
  if (await simulate.isVisible().catch(() => false)) await simulate.click()
  await driver.page.getByRole('button', { name: 'Arrived' }).click()
  await expect(driver.page.getByText('At the pickup')).toBeVisible({ timeout: 15000 })
  await driver.page.getByRole('button', { name: 'Start trip' }).click()

  await expect(rider.page.getByText(/Sam/i).first()).toBeVisible({ timeout: 20000 })
  await expect(rider.page.getByText(/Civic/i).first()).toBeVisible()
  await expect(rider.page.getByText(/7ABC123/i).first()).toBeVisible()
  await expect(rider.page.getByText('On the trip')).toBeVisible({ timeout: 15000 })
  await expect(driver.page.getByRole('button', { name: 'End trip' })).toBeVisible({ timeout: 15000 })
  await rider.page.screenshot({ path: resolve(artifactDir, 'live-rider-trip-390.png'), fullPage: true })
  await driver.page.screenshot({ path: resolve(artifactDir, 'live-driver-trip-390.png'), fullPage: true })

  const inCar = rider.page.getByRole('button', { name: "I'm in the car" })
  if (await inCar.isVisible().catch(() => false)) await inCar.click()
  await driver.page.getByRole('button', { name: 'End trip' }).click()
  await expect(driver.page.getByTestId('driver-earnings')).toBeVisible({ timeout: 20000 })

  await rider.page.getByRole('button', { name: 'History and receipts' }).click()
  await expect(rider.page.getByText(/Balboa Park/i).first()).toBeVisible({ timeout: 20000 })

  await driver.context.close()
  await rider.context.close()
})
