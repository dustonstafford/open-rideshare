import { describe, expect, it } from 'vitest'
import { joinBase, stripBase } from './base'

const pages = '/open-rideshare/'

describe('pages base path', () => {
  it('prefixes app routes and strips them back off', () => {
    expect(joinBase('/', pages)).toBe('/open-rideshare/')
    expect(joinBase('/drive', pages)).toBe('/open-rideshare/drive')
    expect(joinBase('/drive/rates', pages)).toBe('/open-rideshare/drive/rates')
    expect(joinBase('/operator/', pages)).toBe('/open-rideshare/operator/')
    expect(stripBase('/open-rideshare/drive', pages)).toBe('/drive')
    expect(stripBase('/open-rideshare/drive/earnings', pages)).toBe('/drive/earnings')
    expect(stripBase('/open-rideshare/', pages)).toBe('/')
    expect(stripBase('/open-rideshare', pages)).toBe('/')
  })

  it('leaves paths alone when the app is served from the origin root', () => {
    expect(joinBase('/drive', '/')).toBe('/drive')
    expect(stripBase('/drive', '/')).toBe('/drive')
    expect(stripBase('/', '/')).toBe('/')
  })
})
