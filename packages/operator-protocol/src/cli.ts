import { createProtocolHttpServer } from './http.js'
import { DEMO_KEYS, DEMO_OPERATORS, DEMO_RATES } from './demo.js'

const port = Number(process.env.PORT ?? 4180)
const server = createProtocolHttpServer({
  discovery: DEMO_OPERATORS.home,
  privateKeyPkcs8: DEMO_KEYS.home.privateKey,
  rates: DEMO_RATES.home,
  peers: [
    {
      operatorId: DEMO_OPERATORS.harbor.operatorId,
      name: DEMO_OPERATORS.harbor.name,
      region: DEMO_OPERATORS.harbor.region,
      discoveryUrl: 'https://harbor.example.com/v1/public/operator',
      appUrl: DEMO_OPERATORS.harbor.appUrl,
    },
    {
      operatorId: DEMO_OPERATORS.mesa.operatorId,
      name: DEMO_OPERATORS.mesa.name,
      region: DEMO_OPERATORS.mesa.region,
      discoveryUrl: 'https://mesa.example.com/v1/public/operator',
      appUrl: DEMO_OPERATORS.mesa.appUrl,
    },
  ],
})

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`Operator protocol listening on http://127.0.0.1:${port}\n`)
})
