import { describe, expect, it } from 'vitest'
import { photonGeocoder } from './geocoders/photon'
import type { Transport } from './http'
import { clearMapsCache } from './cache'

describe('photon geocoder', () => {
  it('biases search near the rider and reads a street address', async () => {
    clearMapsCache()
    const calls: string[] = []
    const transport: Transport = {
      mode: 'direct',
      baseUrl: 'http://photon.test',
      proxyUrl: '',
      anonKey: '',
      fetchImpl: async (input) => {
        calls.push(String(input))
        return new Response(
          JSON.stringify({
            features: [
              {
                geometry: { coordinates: [-117.03, 32.78] },
                properties: {
                  osm_id: 9,
                  osm_type: 'W',
                  housenumber: '6305',
                  street: 'El Cajon Blvd',
                  city: 'San Diego',
                  state: 'California',
                },
              },
            ],
          }),
          { status: 200 },
        )
      },
    }
    const places = await photonGeocoder(transport).search('6305 El Cajon', {
      near: { lat: 32.78, lng: -117.03 },
    })
    expect(calls[0]).toContain('lat=32.78')
    expect(calls[0]).toContain('lon=-117.03')
    expect(places[0]?.name).toBe('6305 El Cajon Blvd')
    expect(places[0]?.subtitle).toContain('San Diego')
  })
})
