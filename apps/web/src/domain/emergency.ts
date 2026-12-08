export interface EmergencyDetails {
  driverName: string
  car: string
  plate: string
  pickupLabel: string
  dropoffLabel: string
  latitude: number
  longitude: number
  phoneSharing: boolean
}

export function emergencyText(details: EmergencyDetails): string {
  const where = `${details.latitude.toFixed(5)}, ${details.longitude.toFixed(5)}`
  const location = details.phoneSharing
    ? `Rider phone location: ${where}`
    : `Car location: ${where}. Rider phone location stopped at pickup.`
  return [
    'Emergency alert',
    location,
    `Driver: ${details.driverName}`,
    `Car: ${details.car}`,
    `Plate: ${details.plate}`,
    `Route: ${details.pickupLabel} to ${details.dropoffLabel}`,
  ].join('\n')
}

export function smsHref(phone: string, body: string): string {
  const digits = phone.replace(/[^\d+]/g, '')
  return `sms:${digits}?body=${encodeURIComponent(body)}`
}
