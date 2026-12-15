/** Recorded Valhalla and OSRM responses for one 5 km, 600 second trip. */
export const FIXTURE_POLYLINE = 'gzxk}@vg}m~Eoic@gf_@'

export const valhallaFixture = {
  trip: {
    units: 'kilometers',
    summary: { time: 600, length: 5 },
    legs: [{ summary: { time: 600, length: 5 }, shape: FIXTURE_POLYLINE }],
  },
}

export const osrmFixture = {
  code: 'Ok',
  routes: [{ distance: 5000, duration: 600, geometry: FIXTURE_POLYLINE }],
}

export const photonFixture = {
  features: [
    {
      geometry: { type: 'Point', coordinates: [-117.144, 32.731] },
      properties: {
        osm_type: 'W',
        osm_id: 123,
        name: 'Balboa Park',
        city: 'San Diego',
        state: 'California',
        country: 'United States',
      },
    },
  ],
}

export const peliasFixture = {
  features: [
    {
      geometry: { type: 'Point', coordinates: [-117.144, 32.731] },
      properties: {
        gid: 'openstreetmap:venue:123',
        name: 'Balboa Park',
        locality: 'San Diego',
        region: 'California',
        country: 'United States',
        label: 'Balboa Park, San Diego, CA, USA',
      },
    },
  ],
}
