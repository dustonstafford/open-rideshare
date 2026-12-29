import { describe, expect, it, vi } from 'vitest'
import { createPresenceUploader, startPresenceHeartbeat } from './presenceUpload'

describe('presence upload throttle', () => {
  it('sends the first point immediately and keeps only the latest pending point', () => {
    vi.useFakeTimers()
    const upload = vi.fn()
    let now = 0
    const send = createPresenceUploader(upload, 5000, () => now)
    send({ lat: 1, lng: 1 })
    send({ lat: 2, lng: 2 })
    send({ lat: 3, lng: 3 })
    expect(upload).toHaveBeenCalledTimes(1)
    expect(upload).toHaveBeenLastCalledWith({ lat: 1, lng: 1 })
    now = 5000
    vi.advanceTimersByTime(5000)
    expect(upload).toHaveBeenCalledTimes(2)
    expect(upload).toHaveBeenLastCalledWith({ lat: 3, lng: 3 })
    vi.useRealTimers()
  })

  it('drops a pending write after stop so a later timer cannot recreate the row', () => {
    vi.useFakeTimers()
    const upload = vi.fn()
    let now = 0
    const send = createPresenceUploader(upload, 5000, () => now)
    send({ lat: 1, lng: 1 })
    send({ lat: 2, lng: 2 })
    send.stop()
    now = 5000
    vi.advanceTimersByTime(5000)
    send({ lat: 3, lng: 3 })
    expect(upload).toHaveBeenCalledTimes(1)
    send.start()
    send({ lat: 4, lng: 4 })
    expect(upload).toHaveBeenLastCalledWith({ lat: 4, lng: 4 })
    vi.useRealTimers()
  })
})

describe('presence heartbeat', () => {
  it('re-sends the latest point while tracking and stops with the watcher', () => {
    vi.useFakeTimers()
    const send = vi.fn()
    let latest = { lat: 32.7, lng: -117.1 }
    const stop = startPresenceHeartbeat(() => latest, send, 45000)
    vi.advanceTimersByTime(45000)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenLastCalledWith(latest)
    latest = { lat: 32.8, lng: -117.2 }
    vi.advanceTimersByTime(45000)
    expect(send).toHaveBeenLastCalledWith(latest)
    stop()
    vi.advanceTimersByTime(45000)
    expect(send).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})
