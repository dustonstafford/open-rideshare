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
    expect(demo.freeze).toBe(true)
  })
})
