import { describe, expect, it } from 'vitest'
import { parseLaunchUrl } from './launch'

describe('deep links', () => {
  it('reads a shared trip and a demo screen', () => {
    const launch = parseLaunchUrl('https://rides.example.com/?trip=share-live-1&theme=dark')
    expect(launch.trip).toBe('share-live-1')
    expect(launch.theme).toBe('dark')
    const demo = parseLaunchUrl('http://localhost:4173/?screen=dropoff&freeze=1')
    expect(demo.screen).toBe('dropoff')
    expect(parseLaunchUrl('http://localhost:4173/?screen=av-consent').screen).toBe('av-consent')
    expect(parseLaunchUrl('http://localhost:4173/?screen=driver-positioning').screen).toBe('driver-positioning')
    expect(parseLaunchUrl('http://localhost:4173/?screen=compare-operators').screen).toBe('compare-operators')
    expect(parseLaunchUrl('http://localhost:4173/?screen=location-permission').screen).toBe('location-permission')
    expect(parseLaunchUrl('http://localhost:4173/?screen=notify-permission').screen).toBe('notify-permission')
    expect(demo.freeze).toBe(true)
    expect(demo.handoff).toBeNull()
  })

  it('reads a coarse operator handoff and drops a handoff that carries personal data', () => {
    const launch = parseLaunchUrl(
      'https://harbor.example.com/?handoff=1&v=1&quoteId=harbor-coop-1&pickupLat=32.7157&pickupLng=-117.1611&dropoffLat=32.7341&dropoffLng=-117.1446&region=us-ca',
    )
    expect(launch.handoff?.quoteId).toBe('harbor-coop-1')
    expect(launch.handoff?.pickup).toEqual({ lat: 32.716, lng: -117.161 })
    expect(
      parseLaunchUrl(
        'https://harbor.example.com/?handoff=1&quoteId=harbor-coop-1&pickupLat=32.716&pickupLng=-117.161&dropoffLat=32.734&dropoffLng=-117.145&email=rider@example.com',
      ).handoff,
    ).toBeNull()
  })
})
