import { describe, expect, it } from 'vitest'
import { photoPlaceholderUrl } from './matchPhotos'

describe('match photos', () => {
  it('uses an honest placeholder when a live photo is missing', () => {
    const url = photoPlaceholderUrl('Photo unavailable')
    expect(url.startsWith('data:image/svg+xml')).toBe(true)
    expect(decodeURIComponent(url)).toContain('Photo unavailable')
    expect(decodeURIComponent(url)).not.toContain('Honda')
  })
})
