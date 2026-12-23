import test from 'node:test'
import assert from 'node:assert/strict'
import { addPlayer, command, createRoom, GameError, removePlayer, tick, view } from '../engine.mjs'

const names = ['Ada', 'Pilar', 'Mara', 'Ona', 'Jordi', 'Ángel']

function setup(count = 3, spyIndex = 2) {
  const room = createRoom('TIDE', () => spyIndex)
  const ids = names.slice(0, count).map(name => addPlayer(room, name, 0))
  function act(i, at, type, params) {
    command(room, ids[i], { type, ...params }, at)
  }
  function read(i, now) {
    return view(room, ids[i], now)
  }
  return { room, ids, act, read }
}

function playing(count) {
  const game = setup(count)
  game.act(0, 0, 'start')
  return game
}

test('lobby accepts normalized Unicode, blocks duplicate, unsafe or invisible names', () => {
  const room = createRoom('PORT')
  const id = addPlayer(room, '  A\u0301ngel    七  ', 0)
  assert.equal(view(room, id, 0).players[0].name, 'Ángel 七')
  for (const name of ['ángel 七', '<img>', '   ', null, 'a\u202Eb', 'a\nb', {}, 'a'.repeat(17)]) {
    assert.throws(() => addPlayer(room, name, 0), GameError)
  }
})

test('host manages 3–6 seats, can dismiss bots, and migrates to another human', () => {
  const { room, ids, act, read } = setup(2)
  assert.throws(() => act(0, 0, 'start'), /three/)
  assert.throws(() => act(1, 0, 'bot'), /host/)
  act(0, 0, 'bot')
  const bot = room.players[2].id
  assert.throws(() => command(room, bot, { type: 'start' }, 0), /automatic/)
  assert.throws(() => act(1, 0, 'dismiss', { target: bot }), /host/)
  assert.throws(() => act(0, 0, 'dismiss', { target: ids[0] }), GameError)
  act(0, 0, 'dismiss', { target: bot })
  assert.throws(() => view(room, bot, 0), GameError)
  for (let i = 0; i < 4; i++) act(0, 0, 'bot')
  assert.throws(() => addPlayer(room, 'Extra', 0), /full/)
  assert.throws(() => act(0, 0, 'bot'), /full/)
  removePlayer(room, ids[0], 0)
  assert.equal(read(1, 0).hostId, ids[1])
  addPlayer(room, 'Newcomer', 0)
  act(1, 0, 'start')
  assert.equal(read(1, 0).stations.relay.goal, 6)
  assert.throws(() => removePlayer(room, ids[1], 0), GameError)
  assert.throws(() => addPlayer(room, 'Extra', 0), GameError)
})

test('only the caller sees their own role, inventory and private cooldowns', () => {
  const { room, ids, act, read } = setup(6)
  assert.equal(read(0, 0).me.role, null)
  for (const type of ['start', 'restart']) assert.throws(() => act(1, 0, type), /host/)
  act(0, 0, 'start')
  const views = ids.map((_, i) => read(i, 0))
  assert.equal(views.filter(state => state.me.role === 'saboteur').length, 1)
  for (const [i, state] of views.entries()) {
    assert.equal(state.me.role, i === 2 ? 'saboteur' : 'crew')
    assert.equal('sabotageUntil' in state.me, i === 2)
    assert.equal(state.stations.lock.goal, 6)
    for (const p of state.players) {
      assert.deepEqual(Object.keys(p).sort(), ['bot', 'id', 'location', 'name'])
    }
    assert.deepEqual(Object.keys(state.stations.lock).sort(), ['goal', 'progress', 'shieldUntil'])
  }
  assert.throws(() => command(room, 'stranger', { type: 'load' }, 0), GameError)
  assert.throws(() => act(0, 0, 'load', { playerId: ids[1] }), GameError)
  assert.throws(() => act(0, 0, 'dismiss', { target: ids[1] }), GameError)
  assert.throws(() => act(0, 0, 'restart'), GameError)
})

test('travel and work enforce exact cooldowns, range, stock and safe signals', () => {
  const { act, read } = playing()
  for (const to of ['depot', 'unknown', '__proto__', ['beacon']]) {
    assert.throws(() => act(0, 0, 'move', { to }), GameError)
  }
  assert.throws(() => act(0, 0, 'repair'), GameError)
  assert.throws(() => act(1, 0, 'ping', { ping: 'toString' }), GameError)
  act(0, 0, 'load')
  act(1, 0, 'move', { to: 'relay' })
  assert.throws(() => act(0, 1_999, 'move', { to: 'relay' }), GameError)
  assert.throws(() => act(0, 2_000, 'load'), /full/)
  act(0, 2_000, 'move', { to: 'relay' })
  act(0, 2_000, 'ping', { ping: 'help' })
  assert.throws(() => act(1, 3_000, 'repair'), /cells/)
  assert.throws(() => act(1, 3_000, 'load'), /depot/)
  assert.throws(() => act(0, 4_999, 'repair'), GameError)
  assert.throws(() => act(0, 4_999, 'ping', { ping: 'suspect' }), GameError)
  act(0, 5_000, 'ping', { ping: 'ready' })
  act(0, 5_000, 'repair')
  assert.throws(() => act(0, 5_000, 'repair'), GameError)
  assert.equal(read(0, 5_000).me.cells, 1)
  assert.equal(read(1, 5_000).stations.relay.progress, 1)
  assert.equal(read(1, 5_000).log.filter(e => e.kind === 'ping').length, 2)
})

function atBeacon() {
  const game = playing()
  for (let i = 0; i < 3; i++) game.act(i, 0, 'load')
  for (let i = 0; i < 3; i++) game.act(i, 2_000, 'move', { to: 'beacon' })
  return game
}

test('team repairs shield for 15s, same-person or late repairs do not', () => {
  const { act, read } = atBeacon()
  act(0, 5_000, 'repair')
  act(0, 7_000, 'repair')
  assert.equal(read(1, 7_000).stations.beacon.shieldUntil, 0)
  act(1, 17_000, 'repair')
  assert.equal(read(1, 17_000).stations.beacon.shieldUntil, 32_000)
  assert.throws(() => act(1, 19_000, 'repair'), /restored/)
  assert.throws(() => act(2, 31_999, 'sabotage'), /shielded/)
  assert.equal(read(2, 31_999).me.cells, 2)
  act(2, 32_000, 'sabotage')
  assert.equal(read(0, 32_000).stations.beacon.progress, 1)

  const late = atBeacon()
  late.act(0, 5_000, 'repair')
  late.act(1, 15_001, 'repair')
  assert.equal(late.read(0, 15_001).stations.beacon.shieldUntil, 0)
})

test('sabotage consumes stock, obeys 20s cooldown, counts recent visits and omits identity', () => {
  const { act, read } = atBeacon()
  assert.throws(() => act(2, 5_000, 'sabotage'), /progress/)
  act(0, 5_000, 'repair')
  act(1, 5_000, 'move', { to: 'lock' })
  assert.throws(() => act(0, 7_000, 'sabotage'), /unavailable/)
  act(2, 7_000, 'sabotage')
  const v = read(0, 7_000)
  assert.equal(v.stations.beacon.progress, 0)
  assert.equal(read(2, 7_000).me.cells, 1)
  assert.equal(read(2, 7_000).me.sabotageUntil, 27_000)
  assert.equal(v.log.at(-1).kind, 'sabotage')
  assert.match(v.log.at(-1).text, /3 visitors/)
  assert.doesNotMatch(JSON.stringify(v.log.at(-1)), /Mara/)
  act(0, 9_000, 'repair')
  assert.throws(() => act(2, 26_999, 'sabotage'), /cooling/)
  act(2, 27_000, 'sabotage')
  assert.match(read(0, 27_000).log.at(-1).text, /2 visitors/)
  assert.throws(() => act(2, 47_000, 'sabotage'), /cells/)
})

// A bluffing saboteur can also legitimately help repairs.
function restored() {
  const game = playing()
  const stations = ['beacon', 'relay', 'lock']
  const all = (now, type, params) => stations.forEach((to, i) => game.act(i, now, type, params?.(to)))
  all(0, 'load')
  all(2_000, 'move', to => ({ to }))
  all(5_000, 'repair')
  all(7_000, 'repair')
  all(9_000, 'move', () => ({ to: 'depot' }))
  all(12_000, 'load')
  all(14_000, 'move', to => ({ to }))
  all(17_000, 'repair')
  return game
}

test('launch requires all systems and two arrived players, then reveals roles and resets cleanly', () => {
  const early = playing()
  early.act(0, 0, 'move', { to: 'ferry' })
  early.act(1, 0, 'move', { to: 'ferry' })
  assert.throws(() => early.act(0, 3_000, 'launch'), /Restore/)

  const { act, read } = restored()
  assert.throws(() => act(0, 19_000, 'launch'), /ferry/)
  act(0, 19_000, 'move', { to: 'ferry' })
  act(1, 20_000, 'move', { to: 'ferry' })
  assert.equal(read(0, 22_999).ferryReady, 1)
  assert.throws(() => act(0, 22_999, 'launch'), /Two/)
  act(0, 23_000, 'launch')
  const result = read(0, 23_000)
  assert.equal(result.phase, 'over')
  assert.equal(result.winner, 'crew')
  assert.equal(result.players[2].role, 'saboteur')
  assert.throws(() => act(0, 23_000, 'launch'), GameError)
  assert.throws(() => act(2, 23_000, 'restart'), GameError)
  act(0, 23_000, 'restart')
  const lobby = read(2, 23_000)
  assert.equal(lobby.phase, 'lobby')
  assert.equal(lobby.me.role, null)
  assert.equal(lobby.me.cells, 0)
  assert.equal(lobby.me.location, 'depot')
  assert.equal(lobby.log.length, 0)
  assert.equal(lobby.stations.lock.progress, 0)
  assert.equal(lobby.players[2].role, undefined)
  act(0, 24_000, 'start')
  assert.equal(read(1, 24_000).round, 2)
  assert.equal(read(1, 24_000).endsAt, 129_000)
})

test('storm wins an exact deadline tie even when all prerequisites are met', () => {
  const { act, read } = restored()
  act(0, 19_000, 'move', { to: 'ferry' })
  act(1, 19_000, 'move', { to: 'ferry' })
  assert.equal(read(1, 104_999).phase, 'playing')
  assert.throws(() => act(1, 105_000, 'launch'), GameError)
  assert.equal(read(0, 200_000).winner, 'saboteur')
})

test('practice bots follow the same clock regardless of polling frequency', () => {
  for (let size = 3; size <= 6; size++) {
    for (let spy = 0; spy < size; spy++) {
      const idle = setup(1, spy)
      const polling = setup(1, spy)
      for (const game of [idle, polling]) {
        for (let i = 1; i < size; i++) game.act(0, 0, 'bot')
        game.act(0, 0, 'start')
      }
      for (let now = 0; now < 105_000; now += 1_234) tick(polling.room, now)
      const a = idle.read(0, 105_000)
      const b = polling.read(0, 105_000)
      assert.deepEqual(a.log, b.log)
      assert.equal(a.endsAt, b.endsAt)
      assert.equal(a.winner, b.winner)
      assert.equal(a.winner, spy === 0 ? 'crew' : 'saboteur')
      if (spy !== 0) assert.ok(a.log.some(e => e.kind === 'sabotage'))
    }
  }
})

test('one active human can beat two bots as either crew or saboteur using only the private view', () => {
  for (const spy of [0, 1, 2]) {
    const { read, act } = setup(1, spy)
    act(0, 0, 'bot')
    act(0, 0, 'bot')
    act(0, 0, 'start')
    for (let t = 1_500; t < 105_000; t += 3_000) {
      const { phase, stations, me, ferryReady } = read(0, t)
      if (phase === 'over') break
      const systems = Object.keys(stations)
      const here = stations[me.location]
      const move = to => act(0, t, 'move', { to })
      const restock = () => me.location === 'depot' ? act(0, t, 'load') : move('depot')
      if (me.role === 'crew') {
        const open = systems.find(key => stations[key].progress < stations[key].goal)
        if (!open) {
          if (me.location !== 'ferry') move('ferry')
          else if (ferryReady >= 2) act(0, t, 'launch')
        } else if (!me.cells) restock()
        else if (here && here.progress < here.goal) act(0, t, 'repair')
        else move(open)
      } else if (!me.cells || (me.cells === 1 && me.sabotageUntil > t + 3_000)) {
        restock()
      } else if (here?.progress && here.shieldUntil <= t && me.sabotageUntil <= t) {
        act(0, t, 'sabotage')
      } else {
        const target = systems.filter(key => stations[key].shieldUntil <= t + 3_000)
          .sort((a, b) => stations[b].progress - stations[a].progress)[0]
        if (target && target !== me.location) move(target)
      }
    }
    const result = read(0, 105_000)
    assert.equal(result.winner, result.me.role)
  }
})

test('a saboteur leaving after timeout cannot erase their role from the reveal', () => {
  const { room, ids, read, act } = playing()
  tick(room, 105_000)
  removePlayer(room, ids[2], 105_001)
  assert.equal(read(0, 105_002).players.find(p => p.role === 'saboteur').id, ids[2])
  act(0, 105_003, 'restart')
  const lobby = read(0, 105_004)
  assert.equal(lobby.players.length, 2)
  assert.ok(lobby.players.every(p => !('role' in p)))
})

test('practice host may exit early when all other players are bots', () => {
  const { room, ids, act } = setup(1)
  act(0, 0, 'bot')
  act(0, 0, 'bot')
  act(0, 0, 'start')
  removePlayer(room, ids[0], 500)
  assert.equal(room.hostId, null)
})
