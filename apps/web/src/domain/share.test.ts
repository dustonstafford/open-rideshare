import { describe, expect, it } from 'vitest'
import { tripShareUrl, validEmail } from './share'

describe('share links', () => {
  it('builds a live trip link from the operator domain', () => {
    expect(tripShareUrl('rides.example.com', 'trip-1')).toBe('https://rides.example.com/?trip=trip-1')
    expect(tripShareUrl('https://rides.example.com/', 'a b')).toBe(
      'https://rides.example.com/?trip=a%20b',
    )
  })

  it('checks email shape', () => {
    expect(validEmail('a@b.co')).toBe(true)
    expect(validEmail('not-an-email')).toBe(false)
  })
})
