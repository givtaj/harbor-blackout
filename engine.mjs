import { randomInt, randomUUID } from 'node:crypto'
import { GameError } from './rules.mjs'
export { GameError }

const SYSTEMS = ['beacon', 'relay', 'lock']
const PLACES = ['depot', ...SYSTEMS, 'ferry']
const CALLS = { help: 'Need help', suspect: 'Suspicious activity', ready: 'Ready' }
const BOT_NAMES = ['Laia', 'Pau', 'Mina', 'Nico', 'Joana', 'Roc']
const MIN_PLAYERS = 3
const MAX_PLAYERS = 6
const ROUND_MS = 105_000
const WORK_MS = 2_000
const TRAVEL_MS = 3_000
const SHIELD_MS = 15_000
const TRACE_MS = 15_000
const PAIR_MS = 10_000
const SABOTAGE_MS = 20_000

function requireRule(condition, message) {
  if (!condition) throw new GameError(message)
}

function cleanName(value) {
  requireRule(typeof value === 'string', 'Enter a name.')
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ')
  requireRule([...name].length <= 16 && /^[\p{L}\p{M}\p{N} ._’'-]+$/u.test(name)
    && /[\p{L}\p{N}]/u.test(name), 'Use 1–16 characters with letters or numbers.')
  return name
}

function nameFree(room, name) {
  return !room.players.some(p => p.name.toLowerCase() === name.toLowerCase())
}

function emptyStations() {
  return Object.fromEntries(SYSTEMS.map(key => [key, {
    progress: 0, shieldUntil: 0, lastRepair: null
  }]))
}

function freshPlayer(id, name, bot) {
  return {
    id, name, bot, role: null, location: 'depot', cells: 0,
    busyUntil: 0, pingUntil: 0, sabotageUntil: 0, departed: {}, nextAt: 0
  }
}

// Inject the role draw only in server-side tests. All times are server milliseconds.
export function createRoom(code, chooseIndex = randomInt) {
  return {
    code, chooseIndex, players: [], hostId: null, phase: 'lobby',
    round: 0, endsAt: 0, winner: null, goal: MIN_PLAYERS,
    stations: emptyStations(), log: []
  }
}

export function addPlayer(room, name, now = Date.now()) {
  tick(room, now)
  return seat(room, cleanName(name), false)
}

function seat(room, name, bot) {
  requireRule(room.phase === 'lobby', 'Wait for the next round.')
  requireRule(room.players.length < MAX_PLAYERS, 'This room is full.')
  requireRule(nameFree(room, name), 'That name is already in use.')
  const id = randomUUID()
  room.players.push(freshPlayer(id, name, bot))
  if (!bot && !room.hostId) room.hostId = id
  return id
}

function player(room, id) {
  const match = room.players.find(p => p.id === id)
  requireRule(match, 'You are no longer in this room.')
  return match
}

export function removePlayer(room, id, now = Date.now()) {
  tick(room, now)
  const aloneWithBots = room.hostId === id && room.players.every(p => p.bot || p.id === id)
  requireRule(room.phase !== 'playing' || aloneWithBots, 'Wait until the round ends.')
  player(room, id)
  room.players = room.players.filter(p => p.id !== id)
  if (room.hostId === id) room.hostId = room.players.find(p => !p.bot)?.id ?? null
}

function record(room, at, kind, text) {
  room.log.push({ at, kind, text })
  if (room.log.length > 32) room.log.shift()
}

function start(room, now) {
  requireRule(room.players.length >= MIN_PLAYERS, 'Gather at least three players.')
  const adversary = room.chooseIndex(room.players.length)
  room.phase = 'playing'
  room.round++
  room.goal = room.players.length
  room.endsAt = now + ROUND_MS
  room.players.forEach((p, index) => {
    p.role = index === adversary ? 'saboteur' : 'crew'
    if (p.bot) p.nextAt = now + 1_500 + index * 700
  })
  record(room, now, 'info', 'Storm inbound. Restore all three systems.')
}

function finish(room, now, winner) {
  room.phase = 'over'
  room.winner = winner
  room.endsAt = now
  // Keep the result intact if someone leaves before peers poll the reveal.
  room.finalRoster = room.players.map(({ id, name, bot, location, role }) =>
    ({ id, name, bot, location, role }))
  record(room, now, 'info', winner === 'crew' ? 'Ferry launched.' : 'The storm closed the harbor.')
}

function allRestored(room) {
  return SYSTEMS.every(key => room.stations[key].progress === room.goal)
}

function atFerry(room, now) {
  return room.players.filter(p => p.location === 'ferry' && p.busyUntil <= now).length
}

// Work takes effect immediately, then locks the next action. Travel also delays launch.
function play(room, p, action, now) {
  const place = p.location
  if (action.type === 'ping') {
    requireRule(typeof action.ping === 'string' && Object.hasOwn(CALLS, action.ping), 'Unknown signal.')
    requireRule(p.pingUntil <= now, 'Wait to signal again.')
    p.pingUntil = now + 3_000
    record(room, now, 'ping', p.name + ' · ' + CALLS[action.ping] + ' at ' + place)
    return
  }

  requireRule(p.busyUntil <= now, 'Wait for your action to finish.')
  if (action.type === 'move') {
    requireRule(PLACES.includes(action.to), 'Choose a destination.')
    requireRule(place !== action.to, 'You are already here.')
    p.departed[place] = now
    p.location = action.to
    p.busyUntil = now + TRAVEL_MS
    return
  }
  if (action.type === 'launch') {
    requireRule(place === 'ferry', 'Go to the ferry to launch.')
    requireRule(allRestored(room), 'Restore all systems first.')
    requireRule(atFerry(room, now) >= 2, 'Two players must arrive at the ferry.')
    finish(room, now, 'crew')
    return
  }

  const station = room.stations[place]
  if (action.type === 'load') {
    requireRule(place === 'depot', 'Load cells at the depot.')
    requireRule(p.cells < 2, 'Your pack is full.')
    p.cells = 2
  } else if (action.type === 'repair') {
    requireRule(station, 'Move to a system to repair it.')
    requireRule(p.cells > 0, 'Load cells at the depot.')
    requireRule(station.progress < room.goal, 'This system is already restored.')
    p.cells--
    station.progress++
    record(room, now, 'repair', p.name + ' repaired ' + place + ' · ' + station.progress + '/' + room.goal)
    const previous = station.lastRepair
    if (previous && previous.id !== p.id && now - previous.at <= PAIR_MS) {
      station.shieldUntil = now + SHIELD_MS
      record(room, now, 'shield', 'Team repair · ' + place + ' shielded for 15s')
    }
    station.lastRepair = { id: p.id, at: now }
  } else if (action.type === 'sabotage') {
    requireRule(p.role === 'saboteur', 'Action unavailable.')
    requireRule(station, 'Choose a system to disrupt.')
    requireRule(p.sabotageUntil <= now, 'Sabotage is cooling down.')
    requireRule(p.cells > 0, 'Load cells at the depot.')
    requireRule(station.shieldUntil <= now, 'This system is shielded.')
    requireRule(station.progress > 0, 'No progress to disrupt.')
    p.sabotageUntil = now + SABOTAGE_MS
    p.cells--
    const damage = Math.min(2, station.progress)
    station.progress -= damage
    // Use visits, not actor identity. Observation and player signals still matter.
    const count = room.players.filter(other =>
      other.location === place || other.departed[place] >= now - TRACE_MS).length
    record(room, now, 'sabotage', 'Disruption · ' + place + ' −' + damage + ' · ' +
      count + (count === 1 ? ' visitor' : ' visitors') + ' in 15s')
  } else {
    throw new GameError('Unknown action.')
  }
  p.busyUntil = now + WORK_MS
}

function checkAction(action) {
  requireRule(action && typeof action === 'object' && !Array.isArray(action)
    && typeof action.type === 'string', 'Invalid action.')
  const extra = { move: 'to', ping: 'ping', dismiss: 'target' }[action.type]
  requireRule(Object.keys(action).every(key => key === 'type' || key === extra), 'Invalid action.')
}

export function command(room, playerId, action, now = Date.now()) {
  tick(room, now)
  const p = player(room, playerId)
  requireRule(!p.bot, 'Bot controls are automatic.')
  checkAction(action)
  if (['start', 'restart', 'bot', 'dismiss'].includes(action.type)) {
    requireRule(p.id === room.hostId, 'Only the host can do this.')
    if (action.type === 'restart') {
      requireRule(room.phase === 'over', 'Wait until the round ends.')
      room.players = room.players.map(({ id, name, bot }) => freshPlayer(id, name, bot))
      room.phase = 'lobby'
      delete room.finalRoster
      room.endsAt = 0
      room.winner = null
      room.log = []
      room.stations = emptyStations()
      return
    }
    requireRule(room.phase === 'lobby', 'Only available in the lobby.')
    if (action.type === 'start') start(room, now)
    if (action.type === 'bot') seat(room, BOT_NAMES.find(name => nameFree(room, name)), true)
    if (action.type === 'dismiss') {
      requireRule(action.target !== p.id, 'Use Leave to exit this room.')
      removePlayer(room, action.target, now)
    }
    return
  }
  requireRule(room.phase === 'playing', 'No active round.')
  play(room, p, action, now)
}

// Bots use the same commands and costs as humans. They can see positions and
// system status, never other players' roles, inventories or private timers.
function botAction(room, p, now) {
  const move = to => ({ type: 'move', to })
  const place = p.location
  const here = room.stations[place]
  if (p.role === 'crew' && allRestored(room)) {
    if (place !== 'ferry') return move('ferry')
    return atFerry(room, now) >= 2 ? { type: 'launch' } : null
  }
  if (!p.cells) return place === 'depot' ? { type: 'load' } : move('depot')

  if (p.role === 'saboteur') {
    if (here?.progress && here.shieldUntil <= now && p.sabotageUntil <= now) {
      return { type: 'sabotage' }
    }
    if (p.sabotageUntil > now + TRAVEL_MS) {
      if (p.cells === 1 && place !== 'depot') return move('depot')
      return p.cells === 1 ? { type: 'load' } : null
    }
    const targets = SYSTEMS.filter(key => room.stations[key].shieldUntil <= now + TRAVEL_MS)
    const best = targets.sort((a, b) => room.stations[b].progress - room.stations[a].progress)[0]
    if (best && best !== place) return move(best)
    if (here && !here.progress && !p.sabotageUntil) return { type: 'repair' }
    return null
  }

  if (here && here.progress < room.goal) return { type: 'repair' }
  const available = SYSTEMS.filter(key => room.stations[key].progress < room.goal)
  const visitors = key => room.players.filter(other => other.location === key).length
  return move(available.sort((a, b) => visitors(a) - visitors(b))[0])
}

export function tick(room, now = Date.now()) {
  // Process due decisions chronologically, independent of how often clients poll.
  while (room.phase === 'playing') {
    const next = room.players.filter(p => p.bot && p.nextAt <= now && p.nextAt < room.endsAt)
      .sort((a, b) => a.nextAt - b.nextAt)[0]
    if (!next) {
      if (now >= room.endsAt) finish(room, room.endsAt, 'saboteur')
      return
    }
    const at = next.nextAt
    next.nextAt += 4_200 + (room.goal - MIN_PLAYERS) * 950
    const action = botAction(room, next, at)
    if (action) play(room, next, action, at)
  }
}

export function view(room, playerId, now = Date.now()) {
  tick(room, now)
  const self = player(room, playerId)
  // Allowlist fields per seat. Keep role draws, bot scheduling, timers and
  // last repair IDs on the server.
  const me = {
    id: self.id, role: self.role, location: self.location, cells: self.cells,
    busyUntil: self.busyUntil, pingUntil: self.pingUntil
  }
  if (self.role === 'saboteur') me.sabotageUntil = self.sabotageUntil

  return {
    code: room.code, phase: room.phase, hostId: room.hostId, round: room.round,
    now, endsAt: room.endsAt, winner: room.winner, ferryReady: atFerry(room, now),
    players: room.phase === 'over' ? room.finalRoster.map(p => ({ ...p })) :
      room.players.map(({ id, name, bot, location }) => ({ id, name, bot, location })),
    me,
    stations: Object.fromEntries(SYSTEMS.map(key => {
      const { progress, shieldUntil } = room.stations[key]
      const goal = room.phase === 'lobby' ? Math.max(MIN_PLAYERS, room.players.length) : room.goal
      return [key, { progress, shieldUntil, goal }]
    })),
    log: room.log.map(({ at, text, kind }) => ({ at, text, kind }))
  }
}
