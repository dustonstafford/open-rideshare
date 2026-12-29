import { describe, expect, it, vi } from 'vitest'
import { createPresenceUploader } from './presenceUpload'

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
})
