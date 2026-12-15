import { redact } from './redact.ts'
import { StepError } from './validators.ts'

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

export async function readJson(response: Response, known: readonly string[]): Promise<unknown> {
  const text = await response.text()
  if (!response.ok) {
    let message = `The service returned ${response.status}.`
    try {
      const body = asRecord(JSON.parse(text) as unknown)
      const detail = [body.message, body.msg, body.error_description, body.error].find((item) => typeof item === 'string')
      if (typeof detail === 'string' && detail.trim()) message = detail
    } catch {
      if (text.trim()) message = text.slice(0, 240)
    }
    throw new StepError(redact(message, known), 'upstream')
  }
  if (!text.trim()) return {}
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new StepError('The service returned a response that was not JSON.', 'upstream_json')
  }
}

export function bearer(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, Accept: 'application/json' }
}
