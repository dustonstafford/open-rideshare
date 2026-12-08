/** Destination links. Opening one does not call a routing API or return a time. */
export function googleMapsNavigate(latitude: number, longitude: number): string {
  const point = `${latitude.toFixed(5)}%2C${longitude.toFixed(5)}`
  return `https://www.google.com/maps/dir/?api=1&destination=${point}&travelmode=driving&dir_action=navigate`
}

export function appleMapsNavigate(latitude: number, longitude: number): string {
  const point = `${latitude.toFixed(5)}%2C${longitude.toFixed(5)}`
  return `https://maps.apple.com/directions?destination=${point}&mode=driving`
}
