import { describe, expect, it } from 'vitest'
import { operator } from '../../operator.config'
import { geocoderIds, mapProviderIds, routerIds } from './registry'
import { effectiveMapVendor, licenseRow, licenseRows, licenseWarnings } from './licenses'

const registered = new Set<string>([...mapProviderIds, ...routerIds, ...geocoderIds])

describe('license table', () => {
  it('covers every shipped id and keeps Google and Mapbox unshipped', () => {
    for (const row of licenseRows) {
      expect(row.termsUrl.startsWith('https://')).toBe(true)
      if (row.shipped) expect(registered.has(row.id)).toBe(true)
      else expect(registered.has(row.id)).toBe(false)
    }
    expect(licenseRow('google-routes').shipped).toBe(false)
    expect(licenseRow('google-geocoding').maxDays).toBe(30)
    expect(licenseRow('mapbox-directions').storeResults).toBe('forbidden')
    expect(licenseRow('openfreemap').note).toMatch(/3,000 tiles/)
  })

  it('warns when Google or Mapbox results would be shown or stored against their terms', () => {
    expect(
      licenseWarnings({
        map: operator.maps.tiles,
        mapVendor: 'osm',
        router: operator.maps.routing,
        geocoder: operator.maps.search,
      }),
    ).toEqual([])

    const googleOnOsm = licenseWarnings({
      map: 'openfreemap',
      mapVendor: 'google',
      router: 'google-routes',
      geocoder: 'photon',
    })
    expect(googleOnOsm.join('\n')).toMatch(/non-Google map/)
    expect(googleOnOsm.join('\n')).toMatch(/30 consecutive days/)
    expect(effectiveMapVendor({ map: 'openfreemap', mapVendor: 'google', router: 'valhalla', geocoder: 'photon' })).toBe(
      'osm',
    )

    const googleOnGoogle = licenseWarnings({
      map: 'style-url',
      mapVendor: 'google',
      router: 'google-routes',
      geocoder: 'google-geocoding',
    })
    expect(googleOnGoogle.join('\n')).not.toMatch(/non-Google map/)
    expect(googleOnGoogle.join('\n')).toMatch(/30 consecutive days/)

    const mapboxOnOsm = licenseWarnings({
      map: 'openfreemap',
      mapVendor: 'osm',
      router: 'mapbox-directions',
      geocoder: 'mapbox-geocoding',
    })
    expect(mapboxOnOsm.join('\n')).toMatch(/non-Mapbox map/)
    expect(mapboxOnOsm.join('\n')).toMatch(/must not be stored|cannot be stored/)

    const mapboxOnMapbox = licenseWarnings({
      map: 'style-url',
      mapVendor: 'mapbox',
      router: 'mapbox-directions',
      geocoder: 'photon',
    })
    expect(mapboxOnMapbox.join('\n')).not.toMatch(/non-Mapbox map/)
    expect(mapboxOnMapbox.join('\n')).toMatch(/clause 2\.10\.1/)
  })
})
