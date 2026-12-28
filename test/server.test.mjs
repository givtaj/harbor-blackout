import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request } from 'node:http'
import { gameServer } from '../server.mjs'

async function service(t) {
  let now = 1_000_000
  const server = gameServer(() => now).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = 'http://127.0.0.1:' + server.address().port

  async function post(path, token, body, expected = 200, headers = {}) {
    const response = await fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: {
        origin, 'content-type': 'application/json',
        ...(token && { authorization: 'Bearer ' + token }), ...headers
      },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    })
    const data = await response.json()
    assert.equal(response.status, expected, path + ' · ' + (data.error ?? response.status))
    assert.equal(response.headers.get('cache-control'), 'no-store')
    if (expected !== 200) assert.deepEqual(Object.keys(data), ['error'])
    return data
  }

  function client() {
    const token = randomUUID()
    let seq = 0
    const send = async (path, body = {}, status) => {
      const result = await post(path, token, body, status)
      if (result.seq !== undefined) seq = result.seq
      return result
    }
    return {
      token, send,
      state: () => send('state'),
      act: (type, options = {}, status) => send('action', {
        seq: seq + 1, action: { type, ...options }
      }, status)
    }
  }

  return { origin, post, client, advance: ms => { now += ms } }
}

async function lobby(t) {
  const api = await service(t)
  const users = [api.client(), api.client(), api.client()]
  const { code } = await users[0].send('create', { name: 'Lua' })
  await users[1].send('join', { code, name: 'Noa' })
  await users[2].send('join', { code, name: 'Jan' })
  return { ...api, users, code }
}

test('retries keep a single seat and apply each sequence once, including simultaneous actions', async t => {
  const { client } = await service(t)
  const host = client()
  const guest = client()
  const [a, b] = await Promise.all([host.send('create', { name: 'Lua' }), host.send('create', { name: 'Lua' })])
  assert.deepEqual(a, b)
  const join = { code: a.code, name: 'Noa' }
  assert.deepEqual(await guest.send('join', join), await guest.send('join', join))
  assert.equal((await host.state()).players.length, 2)
  await guest.act('start', {}, 400)
  await host.act('start', {}, 400)
  await host.send('action', { seq: 2, action: { type: 'bot' } }, 409)
  const addBot = { seq: 1, action: { type: 'bot' } }
  const both = await Promise.all([host.send('action', addBot), host.send('action', addBot)])
  assert.deepEqual(both[0], both[1])
  assert.equal(both[0].players.length, 3)
  await host.act('start')
  const stale = await host.send('action', addBot)
  assert.equal(stale.seq, 2)
  assert.equal(stale.phase, 'playing')
  assert.equal(stale.players.length, 3)
})

test('three seats see only their own roles and cooldowns, then reveal at the storm and reset', async t => {
  const { users, code, client, post, advance } = await lobby(t)
  const host = users[0]
  await host.act('start')
  await host.send('leave', {}, 400)
  await client().send('join', { name: 'Late', code }, 400)
  const views = await Promise.all(users.map(user => user.state()))
  assert.equal(new Set(views.map(v => v.me.id)).size, 3)
  assert.equal(views.filter(v => v.me.role === 'saboteur').length, 1)
  for (const state of views) {
    for (const p of state.players) {
      assert.deepEqual(Object.keys(p).sort(), ['bot', 'id', 'location', 'name'])
    }
    for (const user of users) assert.ok(!JSON.stringify(state).includes(user.token))
    assert.equal('sabotageUntil' in state.me, state.me.role === 'saboteur')
  }

  const saboteur = users[views.findIndex(v => v.me.role === 'saboteur')]
  const crew = users.find(user => user !== saboteur)
  const publicId = (await saboteur.state()).me.id
  await post('state', publicId, {}, 401)
  await crew.act('load', { playerId: publicId }, 400)
  await crew.act('load')
  await saboteur.act('load')
  advance(2_000)
  await crew.act('move', { to: 'relay' })
  await saboteur.act('move', { to: 'relay' })
  await crew.act('ping', { ping: 'help' })
  await crew.act('ping', { ping: 'suspect' }, 400)
  assert.equal((await saboteur.state()).log.at(-1).kind, 'ping')
  advance(3_000)
  await crew.act('sabotage', {}, 400)
  await crew.act('repair')
  assert.equal((await saboteur.state()).stations.relay.progress, 1)
  const after = await saboteur.act('sabotage')
  assert.equal(after.me.sabotageUntil, after.now + 20_000)
  const refreshed = await post('state', crew.token, {})
  assert.equal(refreshed.stations.relay.progress, 0)
  assert.equal(refreshed.log.at(-1).kind, 'sabotage')
  assert.ok(!JSON.stringify(refreshed).includes('sabotageUntil'))
  assert.ok(refreshed.players.every(p => !('role' in p)))
  advance(100_000)
  const over = await crew.state()
  assert.equal(over.winner, 'saboteur')
  assert.equal(over.players.find(p => p.role === 'saboteur').id, publicId)
  await users[1].act('restart', {}, 400)
  const reset = await host.act('restart')
  assert.equal(reset.phase, 'lobby')
  assert.equal(reset.me.role, null)
  assert.equal(reset.log.length, 0)
  assert.equal((await host.act('start')).round, 2)
})

test('shared repairs and ferry arrival allow a synchronized crew finish', async t => {
  const { users, advance } = await lobby(t)
  const sites = ['beacon', 'relay', 'lock']
  const all = (type, params) => Promise.all(users.map((u, i) => u.act(type, params?.(sites[i]))))
  await users[0].act('start')
  for (let trip = 0; trip < 2; trip++) {
    await all('load')
    advance(2_000)
    await all('move', to => ({ to }))
    advance(3_000)
    await all('repair')
    advance(2_000)
    if (trip === 0) {
      await all('repair')
      advance(2_000)
      await all('move', () => ({ to: 'depot' }))
      advance(3_000)
    }
  }
  await users[0].act('move', { to: 'ferry' })
  advance(1_000)
  await users[1].act('move', { to: 'ferry' })
  advance(2_000)
  await users[0].act('launch', {}, 400)
  advance(1_000)
  await users[0].act('launch')
  for (const u of users) assert.equal((await u.state()).winner, 'crew')
})

test('independent rooms isolate seats, migrate hosts and invalidate removed or expired sessions', async t => {
  const { users: [host, next, guest], code, client, advance } = await lobby(t)
  const other = client()
  const isolated = await other.send('create', { name: 'Lua' })
  assert.notEqual(isolated.code, code)
  assert.equal(isolated.players.length, 1)
  await host.act('dismiss', { target: isolated.me.id }, 400)
  await host.act('dismiss', { target: (await guest.state()).me.id })
  await guest.send('state', {}, 401)
  await host.send('leave')
  await host.send('state', {}, 401)
  const alone = await next.state()
  assert.equal(alone.hostId, alone.me.id)
  await next.act('bot')
  await next.send('leave')
  await guest.send('join', { code, name: 'Jan' }, 404)
  assert.equal((await other.state()).players.length, 1)
  advance(30 * 60_000 + 1)
  await other.send('state', {}, 401)
  await guest.send('join', { code: isolated.code, name: 'Jan' }, 404)
})

test('HTTP rejects wrong method, origin, host, credentials, malformed bodies and invalid fields', async t => {
  const { post, origin } = await service(t)
  const token = randomUUID()
  const get = await fetch(origin + '/api/state')
  assert.equal(get.status, 405)
  await get.text()
  // Fetch supplies Host automatically. The HTTP client lets us test that header in isolation.
  const badHost = request(origin + '/api/state', { headers: { host: 'different.invalid' } })
  badHost.end()
  const [response] = await once(badHost, 'response')
  response.resume()
  assert.equal(response.statusCode, 403)
  await post('state', token, {}, 403, { origin: 'https://different.invalid' })
  await post('state', null, {}, 401)
  await post('state', 'invalid', {}, 401)
  await post('state', token, {}, 401)
  await post('create', token, {}, 415, { 'content-type': 'text/plain' })
  await post('create', token, { name: 'a'.repeat(1_024) }, 413)
  for (const body of ['{', [], null, {}, { name: '<img>' }, { name: 'Ada', role: 'crew' }]) {
    await post('create', token, body, 400)
  }
  await post('create', token, { name: 'Ada' })
  await post('state', token, { playerId: 'other' }, 400)
  for (const body of [{ seq: 0, action: {} }, { seq: 1, action: [] }, { seq: 1, action: { type: 'bot', count: 6 } }]) {
    await post('action', token, body, 400)
  }
  assert.equal((await post('state', token, {})).seq, 0)
})

test('request limits apply to one session and reset with the server clock', async t => {
  const { client, advance } = await service(t)
  const a = client()
  const b = client()
  const { code } = await a.send('create', { name: 'Lua' })
  await b.send('join', { name: 'Jan', code })
  for (let i = 0; i < 31; i++) await a.state()
  await a.send('state', {}, 429)
  assert.equal((await b.state()).code, code)
  advance(1_000)
  assert.equal((await a.state()).code, code)
})

test('crossing sessions stay separate from each other and multiplayer rooms, including on refresh', async t => {
  const { post, client, advance } = await service(t)
  const a = client(), b = client()
  const room = await a.send('create', { name: 'Rosa' })
  const ready = await a.send('crossing')
  assert.equal(ready.phase, 'ready')
  assert.equal(ready.seq, 0)
  assert.deepEqual(await b.send('crossing'), ready)
  await b.send('state', {}, 401)

  const [x, y] = ready.lens
  await a.send('crossing', { seq: 1, input: { type: 'go', x, y } })
  advance(3_000)
  const refreshed = await post('crossing', a.token, {})
  assert.equal(refreshed.seq, 1)
  assert.equal(refreshed.carrying, true)
  assert.equal(refreshed.remaining, ready.remaining - 3_000)
  assert.deepEqual(await b.send('crossing'), ready)
  assert.deepEqual(await a.state(), { ...room, now: room.now + 3_000 })
  for (const view of [ready, refreshed]) {
    assert.deepEqual(Object.keys(view).sort(), [
      'phase', 'remaining', 'indoors', 'carrying', 'signaled', 'x', 'y', 'dx', 'dy',
      'speed', 'stride', 'lens', 'beam', 'tracking', 'focused', 'lit', 'exposed',
      'wood', 'wave', 'timeToWave', 'stunned', 'losses', 'objective', 'nearby',
      'destination', 'event', 'eventAt', 'seq'
    ].sort())
    for (const secret of [a.token, b.token, room.code, room.me.id]) {
      assert.ok(!JSON.stringify(view).includes(secret))
    }
  }
  advance(30 * 60_000 + 1)
  await a.send('crossing', { seq: 2, input: { type: 'sync' } }, 401)
  assert.deepEqual(await a.send('crossing'), ready)
})

test('crossing moves on server time and delayed retries cannot revive a released key', async t => {
  const { client, advance } = await service(t)
  const player = client()
  const ready = await player.send('crossing')
  const left = { seq: 1, input: { type: 'move', x: -1, y: 0, run: false } }
  const move = () => player.send('crossing', left)
  const [first, retry] = await Promise.all([move(), move()])
  assert.deepEqual(first, retry)
  assert.equal(first.seq, 1)
  assert.equal(first.x, ready.x)
  advance(160)
  const moving = await player.send('crossing')
  assert.ok(moving.x < ready.x)
  assert.equal(moving.y, ready.y)
  assert.equal(moving.remaining, ready.remaining - 160)
  await player.send('crossing', { seq: 3, input: { type: 'restart' } }, 409)
  const stop = await player.send('crossing', { seq: 2, input: { ...left.input, x: 0 } })
  assert.equal(stop.seq, 2)
  assert.deepEqual(await move(), stop)
  advance(160)
  const refreshed = await player.send('crossing')
  assert.equal(refreshed.x, moving.x)
  assert.equal(refreshed.speed, 0)
  assert.equal(refreshed.remaining, ready.remaining - 320)
})

test('crossing rejects malformed or spoofed commands without consuming a sequence number', async t => {
  const { post, client } = await service(t)
  const player = client()
  const command = { seq: 1, input: { type: 'call' } }
  await post('crossing', null, {}, 401)
  await player.send('crossing', command, 401)
  const ready = await player.send('crossing')
  for (const body of [
    { seq: 1 }, { ...command, seq: 0 }, { ...command, seq: 1.5 },
    { ...command, token: randomUUID() }, { ...command, now: 0 },
    { seq: 1, input: [] }, { seq: 1, input: null },
    { seq: 1, input: { type: 'win' } },
    { seq: 1, input: { type: 'use', playerId: 'keeper' } },
    { seq: 1, input: { type: 'sync', phase: 'won' } },
    { seq: 1, input: { type: 'call', signaled: true } },
    { seq: 1, input: { type: 'go', x: -1, y: 200 } },
    { seq: 1, input: { type: 'move', x: 8, y: 0, run: false } },
    { seq: 1, input: { type: 'move', x: 1, y: 0, run: 'false' } }
  ]) await player.send('crossing', body, 400)
  assert.deepEqual(await player.send('crossing'), ready)
  assert.equal((await player.send('crossing', command)).seq, 1)
})

test('3D exploration is private to the tab, sequenced on the server and isolated from the painted game', async t => {
  const {post,client,advance,origin}=await service(t)
  const a=client(), b=client()
  const room=await a.send('create',{name:'Rosa'})
  const start=await a.send('harbor')
  assert.deepEqual(await b.send('harbor'),start)
  assert.equal((await a.send('crossing')).phase,'ready')
  const seek={seq:1,input:{type:'seek'}}
  await post('harbor',null,{},401)
  await post('harbor',randomUUID(),seek,401)
  await a.send('harbor',{...seek,token:b.token},400)
  await a.send('harbor',{...seek,input:{type:'go',x:10,z:0,y:8}},400)
  await a.send('harbor',{...seek,input:{type:'use',signaled:true}},400)
  await a.send('harbor',{...seek,seq:4},409)
  const [one,retry]=await Promise.all([a.send('harbor',seek),a.send('harbor',seek)])
  assert.deepEqual(one,retry)
  assert.equal(one.seq,1)
  assert.equal(one.carrying,false)
  advance(2000)
  const refresh=await a.send('harbor')
  assert.equal(refresh.phase,'playing')
  assert.equal(refresh.carrying,true)
  assert.deepEqual(await a.send('harbor',seek),refresh)
  const other=await b.send('harbor')
  assert.equal(other.phase,'roam')
  assert.equal(other.x,start.x)
  assert.equal((await a.send('crossing')).phase,'ready')
  assert.equal((await a.state()).code,room.code)
  for(const name of ['last','time','until','path','dir','intent','seqToken','room','beforePause','waveStart']) {
    assert.ok(!Object.hasOwn(refresh,name))
  }
  for(const secret of [a.token,b.token,room.code,room.me.id]) assert.ok(!JSON.stringify(refresh).includes(secret))
  for (const asset of ['/harbor','/harbor/','/harbor/renderer.js','/harbor/terrain.js','/harbor/materials.png',
    '/harbor/watch.js','/harbor/gear.js']) {
    const response=await fetch(origin+asset)
    assert.equal(response.status,200)
    assert.match(response.headers.get('content-security-policy'),/default-src 'self'/)
    await response.body.cancel()
  }
  assert.equal((await fetch(origin+'/harbor/engine.mjs')).status,404)
  advance(30*60000+1)
  await a.send('harbor',{seq:2,input:{type:'sync'}},401)
  assert.deepEqual(await a.send('harbor'),start)
})

test('crew calls and repairs are private, sequenced and timed by the 3D service',async t=>{
  const {client,advance,origin}=await service(t)
  const a=client(), b=client()
  await Promise.all([a.send('harbor'),b.send('harbor')])
  const request=(seq,input)=>a.send('harbor',{seq,input})
  const job={type:'join',job:'gate'}
  for (const input of [{type:'join'},{...job,bot:'Inés'},{...job,job:'inland'},
    {type:'work',progress:1},{type:'work',time:4500},{type:'release',seq:7},{type:'complete'}]) {
    await a.send('harbor',{seq:1,input},400)
  }
  const joined=await request(1,job)
  assert.equal(joined.joined,'gate')
  assert.equal(joined.crew.length,3)
  assert.deepEqual(await request(1,{type:'leave'}),joined)
  advance(6000)
  const prepared=await request(2,{type:'work'})
  assert.ok(prepared.gripping && prepared.inPosition)
  assert.equal(prepared.crew[0].progress,0)
  advance(250)
  const working=await request(3,{type:'work'})
  assert.ok(working.crew[0].progress>0 && working.crew[0].progress<.1)
  advance(5000)
  const refresh=await a.send('harbor')
  assert.equal(refresh.gripping,false)
  assert.ok(refresh.crew[0].progress<.25)
  assert.deepEqual(await request(3,{type:'work'}),refresh)
  const other=await b.send('harbor')
  assert.equal(other.joined,null)
  assert.equal(other.crew[0].progress,0)
  for (const mate of refresh.crew) {
    assert.deepEqual(Object.keys(mate).sort(),[
      'activity','cargo','dx','dz','job','name','prepared','progress','speed','stride','x','y','z'
    ])
  }
  assert.equal((await fetch(origin+'/harbor/crew.mjs')).status,404)
})
