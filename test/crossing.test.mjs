import assert from 'node:assert/strict'
import test from 'node:test'
import { GameError } from '../engine.mjs'
import { createCrossing, crossingCommand, crossingView } from '../crossing/engine.mjs'

const pierEnd = [900, 137]
const door = [1543, 275]
const stand = [852, 450]
const exit = [828, 788]

function session() {
  let now = 100_000
  const game = createCrossing(now)
  function read(ms = 0) {
    now += ms
    return crossingView(game, now)
  }
  function send(input) {
    crossingCommand(game, typeof input === 'string' ? { type: input } : input, now)
    return read()
  }
  const go = ([x, y]) => send({ type: 'go', x, y })
  const move = (x, y, run = false) => send({ type: 'move', x, y, run })
  // Sample the journey as a client would. Do not assume a particular travel speed.
  function travel(point, observe) {
    let view = go(point)
    assert.ok(view.destination, 'No route to ' + point)
    const deadline = now + view.remaining
    while (view.destination && view.phase === 'playing' && now < deadline) {
      view = read(100)
      observe?.(view)
    }
    assert.equal(view.destination, null, 'Walk did not finish')
    assert.notEqual(view.phase, 'lost', 'Timed out on the way to ' + point)
    return view
  }
  return { read, send, go, move, travel }
}

test('waiting and pausing spend no round time and cancel any pending walk', () => {
  const { read, send, go, move } = session()
  const ready = read()
  assert.equal(ready.phase, 'ready')
  assert.equal(ready.remaining, 75_000)
  send('sync')
  move(0, 0)
  send('pause')
  read(90_000)
  send('resume')
  assert.deepEqual(read(90_000), ready)

  go(ready.lens)
  assert.ok(read(400).destination)
  const paused = send('pause')
  assert.equal(paused.phase, 'paused')
  assert.equal(paused.remaining, ready.remaining - 400)
  assert.equal(paused.destination, null)
  move(1, 0)
  send('call')
  assert.deepEqual(read(90_000), paused)
  send('resume')
  const active = read(100)
  assert.equal(active.phase, 'playing')
  assert.equal(active.remaining, paused.remaining - 100)
  assert.equal(active.x, paused.x)
})

test('the exact deadline ends play, and restart restores the full initial view', () => {
  const { read, send, go } = session()
  const ready = read()
  go(ready.lens)
  assert.equal(read(ready.remaining - 1).phase, 'playing')
  const lost = read(1)
  assert.equal(lost.phase, 'lost')
  assert.equal(lost.remaining, 0)
  assert.equal(lost.event, 'loss')
  go(door)
  send('resume')
  assert.deepEqual(read(10_000), lost)
  assert.deepEqual(send('restart'), ready)
})

test('water blocks clicks, movement slides along the sea wall, and stale keys expire', () => {
  const { read, move, go } = session()
  const origin = read()
  const blocked = go([10, 30])
  assert.equal(blocked.event, 'blocked')
  assert.equal(blocked.destination, null)
  assert.equal(read(500).x, origin.x)
  move(1, 0)
  const stopped = read(600)
  assert.ok(stopped.x > origin.x)
  assert.equal(stopped.speed, 0)
  assert.equal(read(500).x, stopped.x)

  // Run straight down into the sloped wall. It guides us left to the low corner.
  for (let i = 0; i < 15; i++) {
    move(0, 1, true)
    read(200)
  }
  const corner = read()
  assert.ok(corner.x < origin.x)
  assert.ok(corner.y > origin.y && corner.y < 890)
  assert.equal(corner.speed, 0)
})

for (const route of ['stone', 'wood']) {
  test('recover the lens, signal Mara and install it via the ' + route + ' route', () => {
    const { read, send, travel } = session()
    const ready = read()
    assert.equal(send('use').event, 'closer')
    const picked = travel(ready.lens)
    assert.equal(picked.carrying, true)
    assert.equal(picked.lens, null)
    assert.equal(picked.objective, 'signal')
    const call = send('call')
    assert.ok(call.tracking > 0)
    assert.equal(call.signaled, false)
    const waiting = read(100)
    assert.equal(send('call').tracking, waiting.tracking)
    let signal = waiting
    for (let ms = 0; ms < waiting.tracking && !signal.signaled; ms += 100) signal = read(100)
    assert.equal(signal.signaled, true)
    assert.equal(signal.lit, true)
    assert.equal(signal.objective, 'enter')

    if (route === 'wood') {
      const pier = travel(pierEnd)
      assert.equal(pier.wood, true)
      assert.equal(pier.exposed, false)
    }
    let crossedQuay = false
    const workshop = travel(door, v => {
      if (v.exposed && v.x > 500) crossedQuay = true
      if (route === 'stone') assert.equal(v.wood, false)
      // The pier must connect to the upper landing without backtracking.
      if (route === 'wood') assert.equal(v.exposed, false)
    })
    assert.equal(crossedQuay, route === 'stone')
    assert.equal(workshop.indoors, true)
    assert.equal(workshop.losses, 0)
    assert.equal(workshop.objective, 'install')
    const won = travel(stand)
    assert.equal(won.phase, 'won')
    assert.equal(won.event, 'win')
    assert.equal(won.carrying, false)
    assert.deepEqual(read(90_000), won)
    assert.deepEqual(send('restart'), ready)
  })
}

test('the keeper can track a moving carrier, but focusing the lens needs a stop', () => {
  const { read, send, travel, go, move } = session()
  travel(read().lens)
  send('call')
  go(door)
  const moving = read(3_000)
  assert.ok(moving.tracking && moving.lit && moving.speed > 0)
  assert.equal(moving.focused, 0)
  assert.equal(moving.signaled, false)
  move(0, 0)
  assert.equal(read(moving.tracking).signaled, true)
})

test('a dark crossing while moving drops the lens, which can be recovered after the stun', () => {
  const { read, send, travel, go } = session()
  const picked = travel(read().lens)
  read(picked.timeToWave - 200)
  go(door)
  const atRisk = read(180)
  assert.ok(atRisk.exposed && !atRisk.lit && atRisk.speed > 0)
  const hit = read(20)
  assert.equal(hit.event, 'hit')
  assert.equal(hit.losses, 1)
  assert.equal(hit.stunned, true)
  assert.deepEqual(hit.lens, [hit.x, hit.y])
  assert.equal(hit.destination, null)
  assert.equal(send('use').carrying, false)
  assert.equal(read(2_000).stunned, false)
  assert.equal(send('use').carrying, true)
})

test('bracing avoids a wave, but a lens without a signal cannot be installed', () => {
  const { read, send, travel } = session()
  const picked = travel(read().lens)
  const braced = read(picked.timeToWave)
  assert.ok(braced.exposed && !braced.lit && braced.speed === 0)
  assert.equal(braced.losses, 0)
  assert.equal(braced.carrying, true)
  assert.equal(travel(door).indoors, true)
  assert.equal(travel(stand).signaled, false)
  assert.equal(send('use').phase, 'playing')
  const outside = travel(exit)
  assert.equal(outside.indoors, false)
  assert.equal(outside.objective, 'signal')
})

test('malformed commands and invented client state are refused before play', () => {
  const { read, send } = session()
  const ready = read()
  for (const bad of [
    null, [], {}, { type: 'won' }, { type: 'use', carrying: true },
    { type: 'sync', now: 0 }, { type: 'call', signaled: true },
    { type: 'move', x: -2, y: 1, run: false }, { type: 'move', x: 0, y: 0, run: 1 },
    { type: 'move', x: 0, y: NaN, run: true }, { type: 'move', x: 1, y: 1 },
    { type: 'go', x: -1, y: 0 }, { type: 'go', x: 1, y: 942 },
    { type: 'go', x: 1673, y: 0 }, { type: 'go', x: '1', y: 0 }
  ]) assert.throws(() => send(bad), GameError)
  assert.deepEqual(read(), ready)
})
