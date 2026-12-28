import { createServer } from 'node:http'
import { randomInt, randomBytes } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { isIP, isIPv4 } from 'node:net'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'
import info from './package.json' with { type: 'json' }
import { createRoom, addPlayer, removePlayer, command, tick, view, GameError } from './engine.mjs'
import * as voyage from './ferry/engine.mjs'

// The private player package boots straight into the ferry. Older prototypes
// remain accessible from the developer checkout only. Share the asset list
// with the packager so it cannot silently ship the source tree or test output.
const player=info.ferryOnly===true
const desktop=player&&process.argv.includes('--desktop')
const {createCrossing,crossingCommand,crossingView}=player?{}:await import('./crossing/engine.mjs')
const {createHarbor,createNightHarbor,harborCommand,harborView,boardHarbor,connection,unseatGuest}=
  player?{}:await import('./harbor/engine.mjs')
export const ferryAssets=[
  'mark.svg','crossing/runner.js','crossing/sound.js','harbor/materials.png',
  ...['camera','gear','geometry','invite','models','renderer','shaders','terrain','world'].map(f=>'harbor/'+f+'.js'),
  'ferry/index.html','ferry/style.css','ferry/boarding.html','ferry/boarding.js',
  ...['client','chart','scenery','display','controls'].map(f=>'ferry/'+f+'.js')
]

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
  ['/mark.svg', ['mark.svg', 'image/svg+xml']],
  ['/harbor', ['harbor/index.html', 'text/html']],
  ['/harbor/', ['harbor/index.html', 'text/html']],
  ['/watch', ['harbor/index.html', 'text/html']],
  ['/ferry', ['ferry/index.html', 'text/html']],
  ['/ferry/', ['ferry/index.html', 'text/html']],
  ['/ferry/style.css', ['ferry/style.css', 'text/css']],
  ['/ferry/boarding.html', ['ferry/boarding.html','text/html']],
  ['/ferry/boarding.js', ['ferry/boarding.js','text/javascript']],
  ...['client','chart','scenery','display','controls'].map(name =>
    ['/ferry/' + name + '.js', ['ferry/' + name + '.js', 'text/javascript']]),
  ['/harbor/style.css', ['harbor/style.css', 'text/css']],
  ['/harbor/materials.png', ['harbor/materials.png', 'image/png']],
  ...['client','terrain','geometry','world','models','gear','watch','night','invite','renderer','shaders','camera'].map(name =>
    ['/harbor/' + name + '.js', ['harbor/' + name + '.js', 'text/javascript']]),
  ['/crossing', ['crossing/index.html', 'text/html']],
  ['/crossing/', ['crossing/index.html', 'text/html']],
  ['/crossing/style.css', ['crossing/style.css', 'text/css']],
  ...['client','scene','weather','runner','sound'].map(name =>
    ['/crossing/' + name + '.js', ['crossing/' + name + '.js', 'text/javascript']]),
  ...['quay','workshop'].map(name =>
    ['/crossing/' + name + '.png', ['crossing/' + name + '.png', 'image/png']])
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

// Each practice run has one browser seat. Movement is simulated up to the
// server's current time on demand, even if a browser stops sending updates.
function practiceRegistry(create,act,snapshot) {
  const runs = new Map()
  function sweep(now) {
    for (const [token,run] of runs) if (now-run.seen>30*60_000) runs.delete(token)
  }
  function handle(token,body,now) {
    sweep(now)
    const open = Object.keys(body).length === 0
    let run = runs.get(token)
    if (!run && open) {
      ensure(runs.size < 64, 'Too many sessions. Try again later.', 429)
      run = { game:create(now), seq:0, seen:now, hits:0, reset:now+1000 }
      runs.set(token,run)
    }
    ensure(run, 'Run expired. Reload to play again.', 401)
    if (now >= run.reset) { run.reset = now+1000; run.hits = 0 }
    ensure(++run.hits <= 72, 'Slow down for a second.', 429)
    if (!open) {
      shape(body,'seq','input')
      ensure(Number.isSafeInteger(body.seq) && body.seq > 0)
      ensure(body.seq <= run.seq+1, 'Refresh the crossing before acting.', 409)
      if (body.seq === run.seq+1) {
        act(run.game,body.input,now)
        run.seq = body.seq
      }
    }
    run.seen = now
    return { ...snapshot(run.game,now), seq:run.seq }
  }
  return { handle, sweep }
}

// The local host owns the room. A link admits a *new* guest in the
// lobby. Each browser needs its own credential to resume an occupied seat.
function watchRegistry(draw,mode={create:createNightHarbor,board:boardHarbor,connection,unseatGuest,act:harborCommand,view:harborView},internet=false) {
  const rooms=new Map(), seats=new Map(), misses=new Map()
  const capacity=mode.capacity??2
  const ferry=!!mode.capacity
  const codeFormat=internet?/^[A-Za-z0-9_-]{24}$/:/^[A-HJ-NP-Z2-9]{7}$/
  const runner=(g,id)=>g.runners.find(p=>p.id===id)
  function invitation() {
    let code
    do {code=internet?randomBytes(18).toString('base64url'):Array.from({length:7},()=>alphabet[randomInt(alphabet.length)]).join('')}
    while (rooms.has(code))
    return code
  }
  function rotate(room) {
    const next=invitation()
    rooms.delete(room.code)
    room.code=next
    rooms.set(next,room)
  }
  function sit(room,token,id,now) {
    const seat={room,token,id,joinedWith:room.code,seq:0,hits:0,reset:performance.now()+1000,seen:now}
    room.seats.set(id,seat)
    seats.set(token,seat)
    return seat
  }
  function sweep(now) {
    for (const [ip,m] of misses) if (now>=m.reset) misses.delete(ip)
    for (const [code,r] of rooms) {
      if (now-r.seen>30*60_000) {
        rooms.delete(code)
        for (const s of r.seats.values()) seats.delete(s.token)
        continue
      }
      const expired=[...r.seats.values()].filter(s=>now-s.seen>8000 && runner(r.game,s.id).online)
      for (const s of expired.sort((a,b)=>a.seen-b.seen)) mode.connection(r.game,s.id,false,s.seen+8000)
    }
  }
  const available=room=>!!room&&room.seats.size<capacity&&(!ferry||room.game.phase==='waiting')
  function invited(code,ip,now) {
    const tally=misses.get(ip)??{count:0,reset:now+60000}
    ensure(tally.count<12,'Too many attempts. Try again in a minute.',429)
    ensure(typeof code==='string'&&codeFormat.test(code),internet?'Use the full link from the host.':'Check the seven-character code.')
    const room=rooms.get(code)
    if(!available(room)){
      tally.count++
      if(misses.size<2048)misses.set(ip,tally)
      ensure(false,ferry?'Invite unavailable. The crew may be full or already at sea.':'This invite has expired or both places are taken.',404)
    }
    return room
  }
  function nameOf(raw,game,id) {
    ensure(typeof raw==='string')
    const used=[...(mode.names??['Inés','Nico','Luz','Mara']),...(mode.radioNames??[]),
      ...game.runners.filter(p=>p.id!==id).map(p=>p.name)]
    const unique=name=>!used.some(n=>n.localeCompare(name,'en',{sensitivity:'base'})===0)
    const name=raw===''&&id===null?(mode.guestNames??['Violet','Pilot']).find(unique):raw.trim().normalize('NFC')
    ensure(/^[\p{L}\p{N}][\p{L}\p{N} .'-]{0,12}$/u.test(name),'Use 1–13 letters or numbers.')
    ensure(unique(name),'Choose a different crew name.')
    return name
  }
  function handle(token,body,now,{remote,ip,inviteBase,linkStatus}) {
    sweep(now)
    let seat=seats.get(token)
    const open=Object.keys(body).length===0
    if (Object.hasOwn(body,'join')) {
      shape(body,'join','name')
      if (!seat) {
        const room=invited(body.join,ip,now)
        const name=nameOf(body.name,room.game,null)
        const id=mode.board(room.game,name,now)??1
        seat=sit(room,token,id,now)
      }
      ensure(seat.id!==0 && seat.joinedWith===body.join,'Already in a different crew.',409)
    } else if (open && !seat && !remote) {
      ensure(rooms.size<32,'Watch limit reached. Try again later.',429)
      const room={code:invitation(),seats:new Map(),game:mode.create(now,draw),seen:now}
      rooms.set(room.code,room)
      seat=sit(room,token,0,now)
    }
    ensure(seat && (!remote || seat.id!==0),'Join with a current invite.',401)
    const {room,id}=seat, g=room.game
    // A real-time rate limit stays independent of the test clock.
    const stamp=performance.now()
    if (stamp>=seat.reset) {seat.hits=0;seat.reset=stamp+1000}
    ensure(++seat.hits<=72,'Slow down for a second.',429)
    if (!runner(g,id).online) mode.connection(g,id,true,now)
    if (!open && !Object.hasOwn(body,'join')) {
      shape(body,'seq','round','input')
      const {seq,input}=body
      ensure(Number.isSafeInteger(seq) && seq>0)
      ensure(seq<=seat.seq+1,'Refresh to reconnect.',409)
      if (seq===seat.seq+1) {
        ensure(body.round===(g.round??g.night.round),'The next watch has started.',409)
        ensure(input && typeof input==='object' && !Array.isArray(input))
        if (input.type==='name') {
          shape(input,'type','name')
          ensure(g.phase==='waiting','Change your name before starting.')
          runner(g,id).name=nameOf(input.name,g,id)
        } else if (input.type==='invite'||(ferry&&input.type==='remove')) {
          ensure(id===0&&(!ferry||g.phase==='waiting'),'Only the host can manage lobby invites.')
          let target
          if(input.type==='remove'){
            shape(input,'type','guest','name')
            target=room.seats.get(input.guest)
            ensure(target&&target.id!==0&&runner(g,target.id).name===input.name,'Check the current crew list.')
          }else{
            shape(input,'type')
            if(!ferry){
              ensure(!runner(g,1)?.online,'Only the host can replace an unused invite.')
              target=room.seats.get(1)
            }
          }
          if(target){
            mode.unseatGuest(g,now,target.id)
            seats.delete(target.token)
            room.seats.delete(target.id)
          }
          rotate(room)
        } else {
          mode.act(g,input,now,id)
          if(ferry&&input.type==='start')rotate(room)
        }
        seat.seq=seq
      }
    }
    room.seen=seat.seen=now
    const result={...mode.view(g,now,id),seq:seat.seq}
    if(id===0&&linkStatus)result.linkStatus=linkStatus
    else if(id===0&&available(room))result.invite={code:room.code,base:inviteBase}
    return result
  }
  return {handle,sweep,admit(code,ip,now){sweep(now);invited(code,ip,now)}}
}

function registry(draw,internet=false) {
  const ferry=watchRegistry(draw,{...voyage,create:voyage.createFerry,
    board:voyage.boardFerry,act:voyage.ferryCommand,view:voyage.ferryView},internet)
  if(player||internet)return {
    admit:ferry.admit,
    handle:(url,...args)=>{ensure(url==='/api/ferry','Not found.',404);return ferry.handle(...args)},
    advance:ferry.sweep
  }
  const watch=watchRegistry(draw)
  const crossing = practiceRegistry(createCrossing,crossingCommand,crossingView)
  const harbor = practiceRegistry(createHarbor,harborCommand,harborView)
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

  function handle(url, token, body, now, access) {
    if (url === '/api/watch') return watch.handle(token,body,now,access)
    if (url === '/api/ferry') return ferry.handle(token,body,now,access)
    if (url === '/api/crossing') return crossing.handle(token,body,now)
    if (url === '/api/harbor') return {...harbor.handle(token,body,now),watchAvailable:true}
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
    crossing.sweep(now)
    harbor.sweep(now)
    watch.sweep(now)
    ferry.sweep(now)
    for (const { room } of rooms.values()) if (room.phase === 'playing') tick(room, now)
  } }
}

const endpoints = new Set(['/api/create', '/api/join', '/api/leave', '/api/action', '/api/state', '/api/crossing', '/api/harbor', '/api/watch', '/api/ferry'])
const privateAddress=ip=>isIPv4(ip) && (/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/).test(ip)
function wifiChoices(wanted,interfaces) {
  return Object.entries(interfaces)
    .filter(([name])=>wanted || /^(en|eth|wl|wi-fi|ethernet)/i.test(name))
    .flatMap(([,items])=>items).filter(i=>!i.internal && privateAddress(i.address) &&
      isIPv4(i.netmask) && (!wanted || i.address===wanted))
}
export function wifiInterface(wanted,interfaces=networkInterfaces()) {
  const choices=wifiChoices(wanted,interfaces)
  if (choices.length!==1) throw Error('Set HARBOR_WIFI to your current private Wi-Fi IPv4 address.')
  const {address,netmask}=choices[0]
  return {address,netmask}
}
export function onSubnet(ip,{address,netmask}) {
  if (!privateAddress(ip) || !privateAddress(address) || !isIPv4(netmask)) return false
  const local=address.split('.'), mask=netmask.split('.')
  return ip.split('.').every((octet,i)=>(octet&mask[i])===(local[i]&mask[i]))
}
const guestFiles=new Set(['/watch','/mark.svg','/harbor.svg','/crossing/style.css','/crossing/runner.js','/crossing/sound.js'])
function serve(clock,games,{lan,remote=false,web}={}) {
  const tunnel=web&&remote
  // A cookie unlocks static art on this host only. It never authorizes a
  // player, names a room or grants an administrative action.
  const ticket=tunnel?'__Host-ferry='+randomBytes(24).toString('base64url'):null
  const timer=remote?null:setInterval(()=>games.advance(clock()),200).unref()
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (req, res) => {
    res.setHeader('Cache-Control', tunnel?'private, no-store':'no-store')
    if(tunnel){
      res.setHeader('CDN-Cache-Control','no-store')
      res.setHeader('X-Robots-Tag','noindex, nofollow')
      res.setHeader('Vary','Cookie')
    }
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'")
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    if (!remote||tunnel) res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    try {
      const { host, origin } = req.headers
      const port = req.socket.localPort
      let ip=req.socket.remoteAddress
      if(tunnel){
        ensure(ip==='127.0.0.1'&&web.origin&&web.origin==='https://'+host&&req.headers['x-forwarded-proto']==='https',
          'Use the secure invitation.',403)
        if(req.method==='POST')ensure(origin===web.origin,'A matching origin is required.',403)
        ip=req.headers['cf-connecting-ip']
        ensure(isIP(ip),'Unknown guest address.',403)
      }else if (remote) {
        ensure(host===lan.address+':'+port && onSubnet(ip,lan),'Local network only.',403)
        if (req.method==='POST') ensure(origin==='http://'+host,'A matching origin is required.',403)
      } else {
        ensure(host === '127.0.0.1:' + port || host === 'localhost:' + port, 'Local connections only.', 403)
      }
      ensure(origin === undefined || origin === (tunnel?web.origin:'http://' + host), 'Cross-origin request refused.', 403)
      let path=req.url==='/'?(tunnel?'/ferry/boarding.html':player||web?'/ferry':remote?'/watch':'/'):req.url
      if(tunnel&&path==='/api/boarding'){
        ensure(req.method==='POST','Use POST.',405)
        const body=await parseBody(req)
        shape(body,'join')
        games.admit(body.join,ip,clock())
        res.setHeader('Set-Cookie',ticket+'; Path=/; Secure; HttpOnly; SameSite=Strict')
        return res.end('{"ok":true}')
      }
      if(player||web)ensure(path==='/api/ferry'||ferryAssets.includes(files.get(path)?.[0]),'Not found.',404)
      if(tunnel&&!req.headers.cookie?.split(/;\s*/).includes(ticket)){
        if(path==='/ferry')path='/ferry/boarding.html'
        ensure(path==='/ferry/boarding.html'||path==='/ferry/boarding.js','Open the full invitation.',403)
      }
      if (remote&&!tunnel) ensure(path==='/api/watch' || path==='/api/ferry' || path==='/ferry' || path.startsWith('/ferry/') ||
        guestFiles.has(path) || (path.startsWith('/harbor/') && path!=='/harbor/'),'Not found.',404)
      if (req.method === 'GET' && files.has(path)) {
        const [file, type] = files.get(path)
        let content = await readFile(new URL('./public/' + file, import.meta.url))
        if((player||web)&&file==='ferry/index.html')content=content.toString().replace('data-release=""',
          'data-release="'+info.version+'" data-desktop="'+(desktop&&!remote)+'" data-internet="'+!!web+'"')
        res.setHeader('Content-Type', type + '; charset=utf-8')
        return res.end(content)
      }
      ensure(endpoints.has(req.url), 'Not found.', 404)
      ensure(req.method === 'POST', 'Use POST.', 405)
      const token = bearer.exec(req.headers.authorization)?.[1]
      ensure(token, 'Missing session.', 401)
      const body = await parseBody(req)
      const base=lan?'http://'+lan.address+':'+port:'http://'+host
      const inviteBase=web?web.origin+'/':base+(path==='/api/ferry'?'/ferry':lan?'/':'/watch')
      res.end(JSON.stringify(games.handle(req.url,token,body,clock(),{remote,ip,inviteBase,
        linkStatus:web&&!web.origin?'Preparing your private link.':web?.status})))
    } catch (error) {
      const status = error instanceof GameError ? 400 : error.status || 500
      res.statusCode = status
      res.end(JSON.stringify({ error: status === 500 ? 'Room service unavailable.' : error.message }))
    }
  })
  server.on('close', () => clearInterval(timer))
  return server
}

export function gameServer(clock=Date.now,draw=randomInt) {
  return serve(clock,registry(draw))
}
export function wifiServers(lan,clock=Date.now,draw=randomInt) {
  if (!onSubnet(lan.address,lan)) throw Error('Expected a private Wi-Fi address.')
  const games=registry(draw)
  return {host:serve(clock,games,{lan}),guest:serve(clock,games,{lan,remote:true})}
}

// The public relay never points at the host port. This second listener
// rejects all requests until the helper reports its exact HTTPS hostname.
export function internetServers(clock=Date.now,draw=randomInt){
  const games=registry(draw,true),web={origin:null}
  const host=serve(clock,games,{web}),guest=serve(clock,games,{web,remote:true})
  function activate(origin){
    ensure(!web.origin&&/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(origin),'Unexpected tunnel address.')
    web.origin=origin
  }
  return {host,guest,activate,status(message){web.status=message}}
}

async function start() {
  if(desktop&&process.argv.includes('--wifi')&&!process.env.HARBOR_WIFI) {
    const addresses=wifiChoices(null,networkInterfaces()).map(i=>i.address)
    if(addresses.length!==1) {
      console.log(JSON.stringify({addresses}))
      return
    }
  }
  const internet=process.argv.includes('--internet')
  if(internet&&process.argv.includes('--wifi'))throw Error('Choose one hosting mode.')
  const lan=process.argv.includes('--wifi')?wifiInterface(process.env.HARBOR_WIFI):null
  const {host,guest,activate,status}=internet?internetServers():lan?wifiServers(lan):{host:gameServer()}
  const requested=Number(process.env.PORT??(internet?4199:lan?4188:4177))
  const listen=async(server,port,ip)=>{
    server.listen(port,ip)
    await once(server,'listening')
  }
  let port,tunnel
  function shut(){
    host.close();guest?.close()
    host.closeAllConnections();guest?.closeAllConnections()
    tunnel?.stop()
    if(desktop)process.stdin.pause()
  }
  // Arm before contacting the relay so closing the launcher also cancels startup.
  if(desktop) {
    process.stdin.once('end',()=>{if(internet&&!tunnel)process.exit(0);shut()})
    process.stdin.resume()
  }
  try {
    if(internet){
      await listen(guest,0,'127.0.0.1')
      const {connectTunnel}=await import('./ferry/tunnel.mjs')
      status('Preparing your private link. Cloudflare may take a few minutes. Keep this window open.')
      const health=(up,stage)=>{
        if(stage==='connecting')status('Waiting for Cloudflare. This Mac needs outbound access on port 7844. We’ll retry until you stop hosting.')
        else if(stage==='publishing')status('Cloudflare has connected. Waiting for the new address to work before you invite friends.')
        else status(up?'':'The private link is reconnecting. Keep this tab open. Your room is saved here.')
      }
      tunnel=await connectTunnel(guest.address().port,activate,desktop,shut,{health})
      tunnel.ready.then(ok=>{if(ok)status('')})
    }
    try {await listen(host,requested,'127.0.0.1')}
    catch(error) {
      if(!player||error.code!=='EADDRINUSE'||process.env.PORT!=null)throw error
      await listen(host,0,'127.0.0.1')
    }
    port=host.address().port
    if(lan)await listen(guest,port,lan.address)
  }catch(error) {
    shut()
    if(error.code==='EADDRINUSE')throw Error('Port '+(port??requested)+' is busy. Close the other host or choose a free PORT.')
    throw error
  }
  const url='http://127.0.0.1:'+port
  const base=lan?'http://'+lan.address+':'+port:null
  if(desktop) {
    console.log(JSON.stringify({url,guest:base,internet:!!tunnel}))
  }else if(internet){
    console.log('The Last Ferry v'+info.version+'  '+url)
    console.log('Copy the private link once it appears in the lobby. Press Control-C here to close all rooms and the temporary tunnel.')
  }else if(player) {
    console.log('The Last Ferry v'+info.version+'  '+url)
    console.log(lan?'Guest  '+base+'/ferry    Join with the lobby QR or room code.':'Local play on this computer only.')
    console.log('Leave this window open while playing. Press Control-C here to stop the game.')
  }else if(lan) {
    console.log('The Last Ferry  '+url+'/ferry    Guest  '+base+'/ferry')
    console.log('Night watch     '+url+'/watch    Guest  '+base+'/')
    console.log('Join before starting. Use the QR code or the guest address and room code from the matching lobby.')
  }else console.log('Harbor Blackout  '+url)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  start().catch(error=>{
    if(desktop)console.log(JSON.stringify({error:error.message}))
    else console.error(error.message)
    process.exitCode=1
  })
