import { metersToMilliMiles, quoteFare, quoteReturn } from '@open-rideshare/engine'
import { describe, expect, it } from 'vitest'
import type { Router } from '../data/types'
import { roundHalfAway, toRouteLeg, type RouteLeg } from './contract'
import { clearMapsCache } from './cache'
import { emptyMapsEnv } from './env'
import { osrmFixture, peliasFixture, photonFixture, valhallaFixture } from './fixtures'
import { placesFromPelias } from './geocoders/pelias'
import { placesFromPhoton } from './geocoders/photon'
import { decodePolyline } from './polyline'
import { osrmRouter, routeLegFromOsrm } from './routers/osrm'
import { routeLegFromValhalla, valhallaRouter } from './routers/valhalla'
import { fillMeasuredFare, quoteReturnDrive, quoteTrip } from './trip'
import type { Transport } from './http'

const from = { lng: -117.1611, lat: 32.7157 }
const to = { lng: -117.1446, lat: 32.7343 }

function routerReturning(leg: RouteLeg): Router {
  return { route: () => Promise.resolve(leg) }
}

const rates = {
  perMileMicrocents: 100_000_000,
  perMinuteMicrocents: 30_000_000,
  minimumFareCents: null,
}

describe('route contract', () => {
  it('rounds distance and duration half away from zero, then prices seconds', () => {
    expect(roundHalfAway(1.5, 'meters')).toBe(2)
    expect(roundHalfAway(2.5, 'meters')).toBe(3)
    expect(roundHalfAway(600.5, 'seconds')).toBe(601)
    const leg = toRouteLeg({ meters: 100, seconds: 90, polyline: [from, to] })
    expect(leg.minutes).toBe(2)
    const priced = quoteFare({
      driver: { perMileMicrocents: 0, perMinuteMicrocents: 30_000_000, minimumFareCents: null },
      trip: {
        occupiedMilliMiles: leg.milliMiles,
        occupiedSeconds: leg.seconds,
        pickupMilliMiles: 0,
        pickupSeconds: 0,
        returnExtraMilliMiles: 0,
        returnExtraSeconds: 0,
        stopWaitSeconds: 0,
        pickupWaitSeconds: 0,
      },
      returnChargesPerMinute: false,
      operatorLines: [],
      demandPremiumPpm: 0,
      card: null,
    })
    expect(priced.totalCents).toBe(45)
  })

  it('decodes the recorded polyline', () => {
    const points = decodePolyline('gzxk}@vg}m~Eoic@gf_@')
    expect(points).toHaveLength(2)
    expect(points[0]?.lat).toBeCloseTo(32.7157, 5)
    expect(points[0]?.lng).toBeCloseTo(-117.1611, 5)
    expect(points[1]?.lat).toBeCloseTo(32.7343, 5)
    expect(points[1]?.lng).toBeCloseTo(-117.1446, 5)
  })

  it('normalizes every router fixture to the same leg and the same fare', async () => {
    const valhalla = routeLegFromValhalla(valhallaFixture)
    const osrm = routeLegFromOsrm(osrmFixture)
    expect(valhalla).toEqual(osrm)
    expect(valhalla.meters).toBe(5000)
    expect(valhalla.seconds).toBe(600)
    expect(valhalla.minutes).toBe(10)
    expect(valhalla.milliMiles).toBe(metersToMilliMiles(5000))
    expect(routeLegFromValhalla({
      trip: { units: 'miles', summary: { time: 60, length: 1 }, legs: [{ shape: valhallaFixture.trip.legs[0]?.shape }] },
    }).meters).toBe(1609)

    const quoteOf = (leg: RouteLeg) =>
      quoteFare({
        driver: rates,
        trip: {
          occupiedMilliMiles: leg.milliMiles,
          occupiedSeconds: leg.seconds,
          pickupMilliMiles: 0,
          pickupSeconds: 0,
          returnExtraMilliMiles: 0,
          returnExtraSeconds: 0,
          stopWaitSeconds: 0,
          pickupWaitSeconds: 0,
        },
        returnChargesPerMinute: false,
        operatorLines: [],
        demandPremiumPpm: 0,
        card: null,
      })
    const valhallaFare = quoteOf(valhalla)
    const osrmFare = quoteOf(osrm)
    expect(valhallaFare.totalCents).toBe(osrmFare.totalCents)
    expect(valhallaFare.totalCents).toBeGreaterThan(0)

    const held = (leg: RouteLeg) =>
      quoteReturn({
        bookingDistanceMilliMiles: 0,
        dropoffDistanceMilliMiles: leg.milliMiles,
        perMileMicrocents: rates.perMileMicrocents,
        perMinuteMicrocents: rates.perMinuteMicrocents,
        extraSeconds: leg.seconds,
        chargePerMinute: true,
      })
    expect(held(valhalla).heldCents).toBe(held(osrm).heldCents)
    expect(held(valhalla).heldCents).toBeGreaterThan(0)

    const input = {
      driverAt: from,
      pickup: from,
      dropoff: to,
      returnTarget: null,
      returnContour: null,
      driver: rates,
      returnChargesPerMinute: true,
    }
    const quotedValhalla = await quoteTrip(routerReturning(valhalla), input)
    const quotedOsrm = await quoteTrip(routerReturning(osrm), input)
    expect(quotedValhalla.quote.totalCents).toBe(quotedOsrm.quote.totalCents)
    expect(quotedValhalla.occupied).toEqual(osrm)
    expect(quotedValhalla.quote.totalCents).toBeGreaterThan(0)

    const trace = [
      { ...from, tSeconds: 0 },
      { ...to, tSeconds: 400 },
    ]
    const filledValhalla = await fillMeasuredFare(routerReturning(valhalla), {
      points: trace,
      planned: valhalla,
      detours: [1],
    })
    const filledOsrm = await fillMeasuredFare(routerReturning(osrm), {
      points: trace,
      planned: osrm,
      detours: [1],
    })
    expect(filledValhalla).toEqual(filledOsrm)
    expect(filledValhalla.segments[0]).toMatchObject({ kind: 'route_filled', meters: 5000, seconds: 600 })

    const returned = await quoteReturnDrive(routerReturning(valhalla), {
      driver: from,
      target: to,
      dropoff: to,
      contour: from,
      perMileMicrocents: rates.perMileMicrocents,
      perMinuteMicrocents: rates.perMinuteMicrocents,
      chargePerMinute: true,
    })
    const returnedOsrm = await quoteReturnDrive(routerReturning(osrm), {
      driver: from,
      target: to,
      dropoff: to,
      contour: from,
      perMileMicrocents: rates.perMileMicrocents,
      perMinuteMicrocents: rates.perMinuteMicrocents,
      chargePerMinute: true,
    })
    expect(returned.quote.heldCents).toBe(returnedOsrm.quote.heldCents)
  })

  it('normalizes photon and pelias fixtures to the same place', () => {
    const photon = placesFromPhoton(photonFixture)[0]
    const pelias = placesFromPelias(peliasFixture)[0]
    expect(photon?.name).toBe('Balboa Park')
    expect(pelias?.name).toBe(photon?.name)
    expect(photon?.subtitle).toBe('San Diego, California')
    expect(pelias?.subtitle).toBe(photon?.subtitle)
    expect(pelias?.lng).toBe(photon?.lng)
    expect(pelias?.lat).toBe(photon?.lat)
  })

  it('runs each adapter against its fixture and does not send a server key', async () => {
    clearMapsCache()
    const calls: { url: string; body: string }[] = []
    const fetchImpl: typeof fetch = async (_input, init) => {
      calls.push({ url: String(_input), body: typeof init?.body === 'string' ? init.body : '' })
      const url = String(_input)
      const payload = url.includes('5000') ? osrmFixture : url.includes('2322') ? photonFixture : valhallaFixture
      return new Response(JSON.stringify(url.includes('pelias') ? peliasFixture : payload), { status: 200 })
    }
    const direct = (baseUrl: string): Transport => ({
      mode: 'direct',
      baseUrl,
      proxyUrl: '',
      anonKey: '',
      fetchImpl,
    })
    calls.length = 0
    const valhallaLeg = await valhallaRouter(direct('http://valhalla.test')).route(from, to)
    expect(calls[0]?.url).toBe('http://valhalla.test/route')
    expect(calls[0]?.body).toContain('"shape_format":"polyline6"')
    expect(calls[0]?.body).not.toMatch(/api_key|authorization/i)
    expect(valhallaLeg.meters).toBe(5000)

    const osrmLeg = await osrmRouter(direct('http://osrm.test:5000')).route(from, to)
    expect(calls[1]?.url).toContain('/route/v1/driving/')
    expect(calls[1]?.url).toContain('geometries=polyline6')
    expect(osrmLeg).toEqual(valhallaLeg)

    const { photonGeocoder } = await import('./geocoders/photon')
    const { peliasGeocoder } = await import('./geocoders/pelias')
    const photonPlaces = await photonGeocoder(direct('http://photon.test:2322')).search('Balboa')
    expect(calls[2]?.url).toContain('/api?')
    expect(photonPlaces[0]?.name).toBe('Balboa Park')

    const proxyCalls: string[] = []
    const proxyFetch: typeof fetch = async (_url, init) => {
      proxyCalls.push(typeof init?.body === 'string' ? init.body : '')
      return new Response(JSON.stringify(peliasFixture), { status: 200 })
    }
    const places = await peliasGeocoder({
      mode: 'proxy',
      baseUrl: '',
      proxyUrl: 'http://proxy.test/maps-proxy',
      anonKey: 'public-anon',
      fetchImpl: proxyFetch,
    }).search('Balboa')
    expect(places[0]?.name).toBe('Balboa Park')
    const forwarded = JSON.parse(proxyCalls[0] ?? '{}') as { provider?: string; query?: Record<string, string> }
    expect(forwarded.provider).toBe('pelias')
    expect(forwarded.query).not.toHaveProperty('api_key')
    expect(JSON.stringify(forwarded)).not.toContain('PELIAS')
    expect(emptyMapsEnv().demo).toBe(false)
  })
})
