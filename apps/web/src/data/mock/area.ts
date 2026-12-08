import type { LngLat } from '../../domain/geo'

/** Sample operator pickup area for central San Diego. Drop-offs are not limited. */
export const pickupAreaRing: LngLat[] = [
  { lng: -117.3, lat: 32.55 },
  { lng: -117.3, lat: 32.97 },
  { lng: -117.05, lat: 32.97 },
  { lng: -116.9, lat: 32.86 },
  { lng: -116.95, lat: 32.68 },
  { lng: -117.12, lat: 32.53 },
  { lng: -117.3, lat: 32.55 },
]

export const cameras = {
  city: { lng: -117.16, lat: 32.75, zoom: 11.4 },
  littleItaly: { lng: -117.1687, lat: 32.728, zoom: 13.8 },
  lakeMurray: { lng: -117.043, lat: 32.786, zoom: 13.35 },
}
