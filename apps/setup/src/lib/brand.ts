import { StepError } from './validators.ts'

const MAX_LOGO = 1_500_000

export function decodeLogo(filename: string, dataBase64: string): { filename: string; bytes: Buffer } {
  const bytes = Buffer.from(dataBase64, 'base64')
  if (bytes.length === 0 || bytes.length > MAX_LOGO) throw new StepError('The logo must be a non-empty file under 1.5 MB.', 'logo_size')
  const lower = filename.toLowerCase()
  if (lower.endsWith('.svg') || bytes.subarray(0, 80).toString('utf8').includes('<svg')) {
    const text = bytes.toString('utf8')
    if (/<script|javascript:|on\w+=|<foreignObject/i.test(text)) {
      throw new StepError('That SVG includes a script. Export a plain logo and try again.', 'logo_svg')
    }
    if (!text.includes('<svg')) throw new StepError('That file is not an SVG logo.', 'logo_svg')
    return { filename: 'logo.svg', bytes }
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { filename: 'logo.png', bytes }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { filename: 'logo.jpg', bytes }
  throw new StepError('Upload an SVG, PNG, or JPEG logo.', 'logo_type')
}
