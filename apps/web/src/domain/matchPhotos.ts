/** Stand-in images for the demo. A real trip uses the driver's uploaded photo and vehicle photo. */

function hue(seed: string): number {
  let n = 0
  for (const char of seed) n = (n * 33 + char.charCodeAt(0)) % 360
  return n
}

function xml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    if (char === '&') return '&amp;'
    if (char === '<') return '&lt;'
    if (char === '>') return '&gt;'
    if (char === '"') return '&quot;'
    return '&apos;'
  })
}

function svgUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export function driverPhotoUrl(firstName: string): string {
  const tone = hue(firstName)
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192"><rect width="192" height="192" fill="hsl(${tone} 38% 38%)"/><circle cx="96" cy="78" r="36" fill="hsl(${tone} 32% 78%)"/><ellipse cx="96" cy="178" rx="62" ry="50" fill="hsl(${tone} 28% 68%)"/></svg>`,
  )
}

export function vehiclePhotoUrl(input: { make: string; model: string; plate: string }): string {
  const tone = hue(`${input.make} ${input.model}`)
  const plate = xml(input.plate)
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="hsl(${tone} 24% 88%)"/><rect x="28" y="78" width="264" height="52" rx="16" fill="hsl(${tone} 42% 42%)"/><path d="M78 78 L108 42 H210 L244 78 Z" fill="hsl(${tone} 36% 56%)"/><circle cx="92" cy="132" r="18" fill="#1c2128"/><circle cx="228" cy="132" r="18" fill="#1c2128"/><rect x="124" y="96" width="92" height="28" rx="4" fill="#f4f1e4" stroke="#1c2128"/><text x="170" y="116" text-anchor="middle" font-family="ui-sans-serif,sans-serif" font-size="14" font-weight="700" fill="#1c2128">${plate}</text></svg>`,
  )
}

export function matchPhotoUrls(input: { firstName: string; make: string; model: string; plate: string }): {
  driverPhotoUrl: string
  vehiclePhotoUrl: string
} {
  return {
    driverPhotoUrl: driverPhotoUrl(input.firstName),
    vehiclePhotoUrl: vehiclePhotoUrl(input),
  }
}

/** Honest placeholder when a live trip has no uploaded photo. */
export function photoPlaceholderUrl(label: string): string {
  const text = xml(label || 'Photo unavailable')
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#e6e2d8"/><text x="160" y="96" text-anchor="middle" font-family="ui-sans-serif,sans-serif" font-size="16" fill="#3d4450">${text}</text></svg>`,
  )
}
