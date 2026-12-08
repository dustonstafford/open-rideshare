import { describe, expect, it } from 'vitest'
import { riderAndDriverLinks } from './demo'

describe('preview links', () => {
  it('points at the rider app and /drive beside this dashboard', () => {
    expect(riderAndDriverLinks('/open-rideshare/operator/')).toEqual({
      rider: '/open-rideshare/',
      driver: '/open-rideshare/drive',
    })
  })
})
