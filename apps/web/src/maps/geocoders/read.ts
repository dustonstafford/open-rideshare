export interface GeoFeature {
  lng: number
  lat: number
  properties: Record<string, unknown>
}

export function readFeatures(body: unknown, provider: string): GeoFeature[] {
  if (!body || typeof body !== 'object' || !('features' in body) || !Array.isArray(body.features)) {
    throw new Error(`${provider} returned an unreadable response.`)
  }
  return body.features.map((feature) => {
    if (!feature || typeof feature !== 'object') throw new Error(`${provider} returned an unreadable place.`)
    const geometry = 'geometry' in feature ? feature.geometry : undefined
    const coordinates =
      geometry && typeof geometry === 'object' && 'coordinates' in geometry ? geometry.coordinates : undefined
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
      throw new Error(`${provider} returned a place without coordinates.`)
    }
    const lng = coordinates[0]
    const lat = coordinates[1]
    if (typeof lng !== 'number' || typeof lat !== 'number' || !Number.isFinite(lng) || !Number.isFinite(lat)) {
      throw new Error(`${provider} returned a coordinate that is not a number.`)
    }
    const properties = 'properties' in feature ? feature.properties : undefined
    return {
      lng,
      lat,
      properties: properties && typeof properties === 'object' ? (properties as Record<string, unknown>) : {},
    }
  })
}

export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function subtitle(parts: string[]): string {
  return parts.filter((part) => part.length > 0).join(', ')
}
