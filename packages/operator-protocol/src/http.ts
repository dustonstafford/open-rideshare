import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { OperatorProtocolServer, type OperatorServerConfig } from './server.js'

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

export function createProtocolHttpServer(config: OperatorServerConfig) {
  const protocol = new OperatorProtocolServer(config)
  return createServer(async (request: IncomingMessage, response: ServerResponse) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    let body: unknown
    if (request.method === 'POST') {
      const raw = await readBody(request)
      try {
        body = raw ? JSON.parse(raw) : {}
      } catch {
        response.writeHead(400, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ error: 'BAD_INPUT', message: 'The request body must be JSON' }))
        return
      }
    }
    const result = await protocol.handle({
      method: request.method ?? 'GET',
      path: url.pathname,
      query: url.search,
      body,
      ip: request.socket.remoteAddress ?? 'anonymous',
    })
    response.writeHead(result.status, result.headers)
    response.end(result.body == null ? '' : JSON.stringify(result.body))
  })
}
