/** A stand-in QR for the preview. It is not a scannable enrollment secret. */
export function demoQrSvg(secret: string): string {
  const size = 21
  const cells: boolean[] = []
  let hash = 2166136261
  for (const char of secret) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  for (let index = 0; index < size * size; index += 1) {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177)
    cells.push(((hash >>> 0) % 3) !== 0)
  }
  const paint = (x: number, y: number) => {
    cells[y * size + x] = true
  }
  const finder = (left: number, top: number) => {
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const edge = x === 0 || y === 0 || x === 6 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4)
        cells[(top + y) * size + left + x] = edge
      }
    }
  }
  finder(0, 0)
  finder(size - 7, 0)
  finder(0, size - 7)
  paint(10, 10)
  const rects = cells
    .map((on, index) => {
      if (!on) return ''
      const x = index % size
      const y = Math.floor(index / size)
      return `<rect x="${x}" y="${y}" width="1" height="1"/>`
    })
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/>${rects.replaceAll('<rect ', '<rect fill="#14181f" ')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const demoTotpSecret = 'DEMO-NOT-A-SECRET'
