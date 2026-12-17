import { networkInterfaces } from 'node:os'
import { preview } from 'vite'

// Serve the compiled game on one private interface. Never default to every
// network adapter or expose the source tree through a development server.
const lan = Object.values(networkInterfaces())
  .flat()
  .filter(
    (a) => a?.family === 'IPv4' && !a.internal && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(a.address),
  )
  .map((a) => a.address)
const host = process.argv[2] || lan[0]
if (!host || (host !== '127.0.0.1' && !lan.includes(host))) {
  console.error('Connect to a private Wi-Fi network and try again.')
  if (lan.length) console.error('Available addresses on this computer', lan.join(', '))
  process.exit(1)
}

const server = await preview({ preview: { host, port: 4173, strictPort: true } })
const local = host === '127.0.0.1'
console.log(
  local
    ? '\nThis computer only. Press Ctrl+C to stop.'
    : '\nOpen the Network URL on the same Wi-Fi. Press Ctrl+C to stop sharing.',
)
server.printUrls()
if (!local && lan.length > 1) {
  console.log('To use a different adapter, run npm run play:phone -- <address>.')
  console.log('Other private addresses', lan.filter((ip) => ip !== host).join(', '))
}
