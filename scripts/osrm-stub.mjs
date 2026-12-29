// Routing stub for local live rides and CI.
// It speaks OSRM /route/v1/driving and Valhalla POST /route.
// It is not a hidden production bypass.

import { createServer } from 'node:http'

const port = Number(process.env.OSRM_STUB_PORT ?? process.env.ROUTING_STUB_PORT ?? 5000)

function haversineMeters(a, b) {
  const toRad = (degrees) => (degrees * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function encodePolyline(points, precision = 6) {
  const factor = 10 ** precision
  let lastLat = 0
  let lastLng = 0
  let output = ''
  for (const point of points) {
    const lat = Math.round(point.lat * factor)
    const lng = Math.round(point.lng * factor)
    output += encodeDelta(lat - lastLat) + encodeDelta(lng - lastLng)
    lastLat = lat
    lastLng = lng
  }
  return output
}

function encodeDelta(value) {
  let next = value < 0 ? ~(value << 1) : value << 1
  let output = ''
  while (next >= 0x20) {
    output += String.fromCharCode((0x20 | (next & 0x1f)) + 63)
    next >>= 5
  }
  output += String.fromCharCode(next + 63)
  return output
}

function routeFromPoints(points) {
  let meters = 0
  for (let i = 1; i < points.length; i += 1) meters += haversineMeters(points[i - 1], points[i])
  const seconds = Math.max(60, Math.round(meters / 11))
  return { meters, seconds, points }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-client-id',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
}

function send(res, status, body) {
  res.writeHead(status, { ...cors, 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors)
    res.end()
    return
  }
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
  const osrm = url.pathname.match(/^\/route\/v1\/driving\/([^/]+)$/)
  if (osrm) {
    const points = osrm[1].split(';').map((pair) => {
      const [lng, lat] = pair.split(',').map(Number)
      return { lat, lng }
    })
    if (points.length < 2 || points.some((point) => !Number.isFinite(point.lat) || !Number.isFinite(point.lng))) {
      send(res, 400, { code: 'InvalidQuery' })
      return
    }
    const route = routeFromPoints(points)
    const geometry =
      url.searchParams.get('geometries') === 'geojson'
        ? { type: 'LineString', coordinates: points.map((point) => [point.lng, point.lat]) }
        : encodePolyline(points)
    send(res, 200, { code: 'Ok', routes: [{ distance: route.meters, duration: route.seconds, geometry }] })
    return
  }

  if (req.method === 'POST' && (url.pathname === '/route' || url.pathname === '/route/')) {
    const body = JSON.parse((await readBody(req)) || '{}')
    const locations = Array.isArray(body.locations) ? body.locations : []
    const points = locations.map((location) => ({
      lat: Number(location.lat),
      lng: Number(location.lon ?? location.lng),
    }))
    if (points.length < 2 || points.some((point) => !Number.isFinite(point.lat) || !Number.isFinite(point.lng))) {
      send(res, 400, { error: 'locations required' })
      return
    }
    const route = routeFromPoints(points)
    send(res, 200, {
      trip: {
        units: 'kilometers',
        summary: { length: route.meters / 1000, time: route.seconds },
        legs: [{ shape: encodePolyline(points) }],
      },
    })
    return
  }

  if (url.pathname === '/api' || url.pathname === '/api/') {
    const q = (url.searchParams.get('q') ?? '').toLowerCase()
    const features = []
    if (q.includes('balboa') || q.includes('lake murray') || q.length === 0) {
      features.push({
        type: 'Feature',
        properties: { osm_type: 'R', osm_id: 1, name: q.includes('lake') ? 'Lake Murray' : 'Balboa Park', city: 'San Diego', state: 'California' },
        geometry: { type: 'Point', coordinates: q.includes('lake') ? [-117.045, 32.786] : [-117.1538, 32.7312] },
      })
    } else if (q.includes('san carlos') || q.includes('el cajon')) {
      features.push({
        type: 'Feature',
        properties: {
          osm_type: 'W',
          osm_id: 2,
          housenumber: '6305',
          street: 'El Cajon Blvd',
          name: 'San Carlos',
          city: 'San Diego',
          state: 'California',
        },
        geometry: { type: 'Point', coordinates: [-117.032, 32.784] },
      })
    }
    send(res, 200, { type: 'FeatureCollection', features })
    return
  }

  if (url.pathname === '/reverse' || url.pathname === '/reverse/') {
    send(res, 200, {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { osm_type: 'W', osm_id: 3, name: 'India Street', street: 'India St', city: 'San Diego', state: 'California' },
          geometry: {
            type: 'Point',
            coordinates: [Number(url.searchParams.get('lon') ?? -117.1687), Number(url.searchParams.get('lat') ?? 32.7234)],
          },
        },
      ],
    })
    return
  }

  send(res, 404, { code: 'NoRoute' })
})

server.listen(port, '0.0.0.0', () => {
  console.log(`Routing stub listening on ${port}`)
})
