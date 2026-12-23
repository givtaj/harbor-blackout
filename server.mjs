import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { createRoom, addPlayer, removePlayer, command, tick, view, GameError } from './engine.mjs'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const codePattern = /^[A-HJ-NP-Z2-9]{5}$/
const bearer = /^Bearer ([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/client.js', ['client.js', 'text/javascript']],
  ['/harbor.svg', ['harbor.svg', 'image/svg+xml']],
  ['/title.svg', ['title.svg', 'image/svg+xml']],
  ['/chart.svg', ['chart.svg', 'image/svg+xml']],
  ['/mark.svg', ['mark.svg', 'image/svg+xml']]
])

function ensure(condition, message = 'Invalid request.', status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}

async function parseBody(req) {
  ensure(req.headers['content-type']?.split(';')[0] === 'application/json', 'JSON required.', 415)
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    ensure(length <= 1024, 'Request too large.', 413)
    chunks.push(chunk)
  }
  let body
  try { body = JSON.parse(Buffer.concat(chunks).toString()) } catch { ensure(false) }
  ensure(body && typeof body === 'object' && !Array.isArray(body))
  return body
}

function shape(value, ...keys) {
  ensure(keys.length === Object.keys(value).length && keys.every(k => Object.hasOwn(value, k)))
}

function registry() {
  const rooms = new Map()
  // The bearer is a browser-generated Web Crypto UUID. A retry of the same
  // create/join after a lost response must never allocate a second seat.
  const sessions = new Map()
  function sweep(now) {
    for (const [code, entry] of rooms) {
      if (now - entry.seen > 30 * 60_000 || entry.room.players.every(p => p.bot)) rooms.delete(code)
    }
    for (const [token, seat] of sessions) {
      const room = seat.entry.room
      if (!rooms.has(room.code) || !room.players.some(p => p.id === seat.id)) sessions.delete(token)
    }
  }

  function handle(url, token, body, now) {
    sweep(now)
    let seat = sessions.get(token)
    if (url === '/api/create' || url === '/api/join') {
      const join = url === '/api/join'
      shape(body, 'name', ...(join ? ['code'] : []))
      ensure(typeof body.name === 'string')
      if (join) ensure(typeof body.code === 'string' && codePattern.test(body.code), 'Check your five-character room code.')
      if (!seat) {
        let entry
        if (join) {
          entry = rooms.get(body.code)
          ensure(entry, 'No room with that code. Check it and try again.', 404)
        } else {
          ensure(rooms.size < 64, 'Room limit reached. Try again later.', 429)
          let code
          do { code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('') }
          while (rooms.has(code))
          entry = { room: createRoom(code), seen: now }
        }
        const id = addPlayer(entry.room, body.name, now)
        seat = { id, entry, seq: 0, reset: now + 1000, hits: 0 }
        rooms.set(entry.room.code, entry)
        sessions.set(token, seat)
      }
    }
    ensure(seat, 'Your seat expired or was removed. Join a room to play.', 401)
    const { entry, id } = seat
    const { room } = entry
    if (now >= seat.reset) {
      seat.reset = now + 1000
      seat.hits = 0
    }
    ensure(++seat.hits <= 32, 'Slow down for a second.', 429)
    entry.seen = now
    if (url === '/api/action') {
      shape(body, 'seq', 'action')
      ensure(Number.isSafeInteger(body.seq) && body.seq > 0)
      ensure(body.action && typeof body.action === 'object' && !Array.isArray(body.action))
      ensure(body.seq <= seat.seq + 1, 'Refresh the room before acting.', 409)
      if (body.seq === seat.seq + 1) {
        command(room, id, body.action, now)
        seat.seq = body.seq
        sweep(now)
      }
    } else if (url === '/api/leave') {
      shape(body)
      removePlayer(room, id, now)
      sweep(now)
      return { left: true }
    } else if (url === '/api/state') {
      shape(body)
    }
    // Never serialize the room or broadcast another seat's private view.
    return { ...view(room, id, now), seq: seat.seq }
  }

  return { handle, advance(now) {
    sweep(now)
    for (const { room } of rooms.values()) if (room.phase === 'playing') tick(room, now)
  } }
}

const endpoints = new Set(['/api/create', '/api/join', '/api/leave', '/api/action', '/api/state'])
export function gameServer(clock = Date.now) {
  const games = registry()
  const timer = setInterval(() => games.advance(clock()), 200).unref()
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'")
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    try {
      const { host, origin } = req.headers
      const port = req.socket.localPort
      ensure(host === '127.0.0.1:' + port || host === 'localhost:' + port, 'Local connections only.', 403)
      ensure(origin === undefined || origin === 'http://' + host, 'Cross-origin request refused.', 403)
      if (req.method === 'GET' && files.has(req.url)) {
        const [file, type] = files.get(req.url)
        const content = await readFile(new URL('./public/' + file, import.meta.url))
        res.setHeader('Content-Type', type + '; charset=utf-8')
        return res.end(content)
      }
      ensure(endpoints.has(req.url), 'Not found.', 404)
      ensure(req.method === 'POST', 'Use POST.', 405)
      const token = bearer.exec(req.headers.authorization)?.[1]
      ensure(token, 'Missing session.', 401)
      const body = await parseBody(req)
      res.end(JSON.stringify(games.handle(req.url, token, body, clock())))
    } catch (error) {
      const status = error instanceof GameError ? 400 : error.status || 500
      res.statusCode = status
      res.end(JSON.stringify({ error: status === 500 ? 'Room service unavailable.' : error.message }))
    }
  })
  server.on('close', () => clearInterval(timer))
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4177)
  const server = gameServer()
  server.listen(port, '127.0.0.1', () => console.log('Harbor Blackout  http://127.0.0.1:' + server.address().port))
}
