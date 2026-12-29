import type { Place } from '../types'

export const samplePlaces: Place[] = [
  { id: 'little-italy', name: 'Little Italy', subtitle: 'India St, San Diego', lng: -117.1687, lat: 32.7234 },
  { id: 'balboa', name: 'Balboa Park', subtitle: 'San Diego', lng: -117.1538, lat: 32.7312 },
  { id: 'airport', name: 'San Diego International Airport', subtitle: 'Airport, San Diego', lng: -117.1931, lat: 32.7338 },
  { id: 'midway', name: 'USS Midway', subtitle: 'Navy Pier, San Diego', lng: -117.175, lat: 32.7137 },
  { id: 'petco', name: 'Petco Park', subtitle: 'East Village, San Diego', lng: -117.157, lat: 32.7076 },
  { id: 'seaport', name: 'Seaport Village', subtitle: 'San Diego', lng: -117.171, lat: 32.709 },
  { id: 'hillcrest', name: 'Hillcrest', subtitle: 'San Diego', lng: -117.166, lat: 32.747 },
  { id: 'north-park', name: 'North Park', subtitle: 'University Ave, San Diego', lng: -117.129, lat: 32.748 },
  { id: 'old-town', name: 'Old Town', subtitle: 'San Diego', lng: -117.197, lat: 32.754 },
  { id: 'la-jolla', name: 'La Jolla Cove', subtitle: 'La Jolla', lng: -117.273, lat: 32.851 },
  { id: 'pacific-beach', name: 'Pacific Beach', subtitle: 'Mission Blvd', lng: -117.253, lat: 32.797 },
  { id: 'ocean-beach', name: 'Ocean Beach Pier', subtitle: 'Ocean Beach', lng: -117.256, lat: 32.748 },
  { id: 'coronado', name: 'Coronado Ferry Landing', subtitle: 'Coronado', lng: -117.168, lat: 32.698 },
  { id: 'sdsu', name: 'San Diego State University', subtitle: 'College Area', lng: -117.071, lat: 32.775 },
  { id: 'lake-murray', name: 'Lake Murray', subtitle: 'Navajo, San Diego', lng: -117.045, lat: 32.786 },
  { id: 'grossmont', name: 'Grossmont College', subtitle: 'El Cajon', lng: -117.004, lat: 32.814 },
  { id: 'alpine', name: 'Alpine', subtitle: 'Outside the pickup area', lng: -116.766, lat: 32.835 },
]

/** Sample San Diego pickup for the public demo. Never labeled as the rider's location. */
export const samplePickupPlace: Place = {
  id: 'sample-san-diego',
  name: 'Sample San Diego pickup',
  subtitle: 'India St, San Diego',
  lng: -117.1687,
  lat: 32.7234,
}

/** @deprecated Use samplePickupPlace. Kept so older tests still have a San Diego point. */
export const currentLocationPlace: Place = samplePickupPlace
