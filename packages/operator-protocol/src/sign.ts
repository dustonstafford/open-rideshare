import { canonicalJson, unsignedPayload } from './canonical.js'
import { ProtocolError } from './errors.js'

export interface SignedMessage {
  signature: string
}

function bytesToBase64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let text = ''
  for (const byte of view) text += String.fromCharCode(byte)
  return btoa(text)
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  try {
    const text = atob(value)
    const bytes = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i)
    return bytes
  } catch {
    throw new ProtocolError('BAD_SIGNATURE', 'The signature is not valid base64')
  }
}

async function importPrivateKey(pkcs8Base64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('pkcs8', base64ToBytes(pkcs8Base64), { name: 'Ed25519' }, false, ['sign'])
}

async function importPublicKey(spkiBase64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('spki', base64ToBytes(spkiBase64), { name: 'Ed25519' }, false, ['verify'])
}

export async function signPayload(payload: unknown, privateKeyPkcs8: string): Promise<string> {
  const key = await importPrivateKey(privateKeyPkcs8)
  const data = new TextEncoder().encode(canonicalJson(payload))
  const signature = await crypto.subtle.sign({ name: 'Ed25519' }, key, data)
  return bytesToBase64(signature)
}

export async function verifyPayload(payload: unknown, signature: string, publicKeySpki: string): Promise<boolean> {
  try {
    const key = await importPublicKey(publicKeySpki)
    const data = new TextEncoder().encode(canonicalJson(payload))
    return crypto.subtle.verify({ name: 'Ed25519' }, key, base64ToBytes(signature), data)
  } catch {
    return false
  }
}

export async function signDocument<T extends Record<string, unknown>>(
  document: T,
  privateKeyPkcs8: string,
): Promise<T & SignedMessage> {
  const signature = await signPayload(document, privateKeyPkcs8)
  return { ...document, signature }
}

export async function verifyDocument<T extends SignedMessage>(
  document: T,
  publicKeySpki: string,
): Promise<boolean> {
  if (typeof document.signature !== 'string' || document.signature.length === 0) return false
  return verifyPayload(unsignedPayload(document), document.signature, publicKeySpki)
}
