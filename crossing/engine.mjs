import { GameError } from '../engine.mjs'

// Feet are projected into the painted scene. A step into the distance is
// foreshortened. The stairs are the only connection through the sea wall.
const quay = [
  [87,882],[155,807],[53,754],[95,675],[240,661],[452,579],[613,519],[733,428],
  [925,376],[1055,346],[1170,377],[1183,422],[1236,427],[1242,389],[1400,415],
  [1460,424],[1286,495],[1255,501],[1249,528],[823,705],[771,755],[582,880]
]
const stairs = [[1348,425],[1426,322],[1502,279],[1542,307],[1488,422],[1424,444]]
const landing = [
  [910,175],[995,146],[1050,164],[1052,202],[1158,225],[1270,238],
  [1308,251],[1295,289],[1388,299],[1413,287],[1473,298],[1505,239],
  [1607,243],[1602,306],[1521,316],[1472,313],[1400,323],[1177,265],[990,214]
]
const pier = [
  [61,740],[86,613],[146,490],[193,437],[321,356],[470,282],
  [551,221],[719,165],[914,101],[970,117],[928,151],[934,190],
  [880,161],[654,230],[538,312],[356,400],[272,462],[229,560],[195,714]
]
const cabin = [
  [118,815],[148,551],[303,475],[457,423],[550,376],[762,376],[796,411],
  [909,411],[942,376],[1168,376],[1250,404],[1290,473],[1389,549],[1490,596],[1541,815]
]
const coast = [quay, stairs, landing, pier]
const inside = [cabin]
const lensStart = [292,798]
const door = [1543,275]
const stand = [852,450]
const exit = [828,788]
const duration = 75_000
const period = 9_000
const crest = 7_000
const distance = (a,b) => Math.hypot(a[0]-b[0], (a[1]-b[1]) * 1.65)
const towards = (a,b,f) => [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f]
const near = (a,b,r) => distance(a,b) < r

function contains(poly,[x,y]) {
  let yes = false
  for (let i=0, j=poly.length-1; i<poly.length; j=i++) {
    const [xa,ya] = poly[i], [xb,yb] = poly[j]
    if ((ya > y) !== (yb > y) && x < (xb-xa)*(y-ya)/(yb-ya)+xa) yes = !yes
  }
  return yes
}
const allowed = (area,p) => area.some(poly => contains(poly,p))

// Project a click or a stride onto the closest stretch of walkable ground.
// Nudging into the polygon avoids ambiguous exactly-on-an-edge positions.
function closest(area,p) {
  if (allowed(area,p)) return p
  let best, cost = Infinity
  for (const poly of area) {
    for (let i=0; i<poly.length; i++) {
      const a = poly[i], b = poly[(i+1)%poly.length]
      const x = b[0]-a[0], y = b[1]-a[1]
      const t = ((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y)
      const foot = towards(a,b,Math.max(0,Math.min(1,t)))
      const d = Math.hypot(foot[0]-p[0],foot[1]-p[1])
      if (d >= cost) continue
      for (const [dx,dy] of [[-y,x],[x,y],[-x,-y],[y,-x]]) {
        const q = [foot[0]+dx*.001,foot[1]+dy*.001]
        if (allowed(area,q)) { best = q; cost = d; break }
      }
    }
  }
  return best
}

// Short, unobstructed legs between bends make the same two routes available
// to point-and-click, touch and keyboard movement.
const corners = [
  [173,701],[202,535],[244,451],[337,383],[502,300],[594,231],[739,176],
  [898,139],[922,174],[1014,197],[1160,240],[1271,262],[1285,278],[1292,292],[1367,307],
  [1429,306],[1509,304],[1440,386],[1411,423],[1273,451],[1138,438],
  [978,440],[711,552],[516,680],[283,733],[380,805]
]
function clear(area,a,b) {
  const count = Math.ceil(distance(a,b)/5)
  for (let i=1;i<count;i++) if (!allowed(area,towards(a,b,i/count))) return false
  return true
}
function links(area,nodes) {
  return nodes.map(a => nodes.map(b => clear(area,a,b) ? distance(a,b) : Infinity))
}
const outsideLinks = links(coast,corners)
function route(area,from,to) {
  if (clear(area,from,to)) return [to]
  const points = area === coast ? corners : [[450,523],[860,510],[1200,523]]
  const graph = area === coast ? outsideLinks : links(inside,points)
  const costs = points.map(a => clear(area,from,a) ? distance(from,a) : Infinity)
  const previous = points.map(() => -1), visited = new Set()
  let end = -1, best = Infinity
  while (visited.size < points.length) {
    let i = -1
    for (let j=0;j<points.length;j++) {
      if (!visited.has(j) && costs[j] < best && (i < 0 || costs[j] < costs[i])) i=j
    }
    if (i<0) break
    visited.add(i)
    const total = costs[i]+distance(points[i],to)
    if (total < best && clear(area,points[i],to)) { best=total; end=i }
    for (let j=0;j<points.length;j++) {
      if (costs[i]+graph[i][j] < costs[j]) {
        costs[j] = costs[i]+graph[i][j]
        previous[j] = i
      }
    }
  }
  if (end < 0) return []
  const path = [to]
  for (let i=end;i>=0;i=previous[i]) path.unshift(points[i])
  return path
}

export function createCrossing(now) {
  return {
    phase:'ready', elapsed:0, last:now, pos:[761,645], facing:[.898,-.44],
    indoors:false, carrying:false, signaled:false, lens:[...lensStart],
    aim:[888,594], tracking:0, focus:0, stride:0, speed:0,
    dir:[0,0], run:false, until:0, path:[], intent:null, stun:0,
    event:'', eventAt:-Infinity, losses:0
  }
}

function stop(g) {
  g.dir = [0,0]
  g.path = []
  g.intent = null
  g.speed = 0
}

function notify(g,event) {
  g.event = event
  g.eventAt = g.elapsed
}

function exposed(g) {
  return !g.indoors && contains(quay,g.pos) && !contains(pier,g.pos)
    && g.pos[1] > 475 && g.pos[0] < 1050
}
function objective(g) {
  if (g.indoors) return g.carrying && g.signaled ? 'install' : 'exit'
  if (!g.carrying) return 'pickup'
  return g.signaled ? 'enter' : 'signal'
}

function nearby(g) {
  if (g.indoors) {
    if (g.carrying && g.signaled && near(g.pos,stand,196)) return 'install'
    if (near(g.pos,exit,175)) return 'exit'
  } else {
    if (!g.carrying && near(g.pos,g.lens,140) &&
        (contains(quay,g.pos) || contains(pier,g.lens) === contains(pier,g.pos))) return 'pickup'
    if (near(g.pos,door,117) && contains(landing,g.pos)) return 'enter'
  }
  return null
}

function interact(g) {
  const action = nearby(g)
  if (!action) { notify(g,'closer'); return }
  stop(g)
  if (action === 'pickup') {
    g.carrying = true
    g.facing = [.898,-.44]
    notify(g,'pickup')
  } else if (action === 'enter' || action === 'exit') {
    g.indoors = action === 'enter'
    g.pos = g.indoors ? [825,739] : [1511,284]
    g.facing = g.indoors ? [0,-1] : [-.62,.78]
    g.tracking = g.focus = 0
    notify(g,'door')
  } else if (action === 'install') {
    g.phase = 'won'
    g.carrying = false
    g.facing = [Math.sign(stand[0]-g.pos[0])*.78,-.63]
    notify(g,'win')
  }
}

function walk(g,ms) {
  g.speed = 0
  if (g.elapsed < g.stun) return
  const area = g.indoors ? inside : coast
  const dest = g.path[0]
  const [x,y] = g.pos
  let [dx,dy] = dest ? [dest[0]-x,dest[1]-y] : g.dir
  const magnitude = Math.hypot(dx,dy*1.65)
  if (!dest && (!magnitude || g.elapsed > g.until)) return
  const factor = g.indoors ? 1.16 : .49 + y/1160
  const velocity = g.carrying ? 203 : g.run ? 445 : 286
  const step = velocity*factor*ms/1000
  let p
  if (dest && magnitude <= step) {
    p=dest
    g.path.shift()
  } else {
    p=closest(area,[x+dx*step/magnitude,y+dy*step/magnitude])
  }
  const advance = distance(g.pos,p)
  if (advance > .05) {
    g.pos = p
    const len = Math.hypot(p[0]-x,p[1]-y)
    g.facing = [(p[0]-x)/len,(p[1]-y)/len]
    g.speed = Math.min(1,advance/(factor*ms*.445))
    g.stride += advance/(factor*235)*Math.PI*2
  }
  if (dest && !g.path.length && g.intent) {
    if (g.intent === nearby(g)) interact(g)
    g.intent = null
  }
}

// Mara has one searchlight. A whistle interrupts her sweep. Even when she
// tracks a visible carrier she must slew across the quay at a finite speed.
function keeper(g,ms) {
  const t = g.elapsed/1000
  const tracking = g.elapsed < g.tracking
  let target = [786+478*Math.sin(t*.92+.2),567-149*Math.sin(t*.92+.2)]
  if (tracking) target = g.pos
  else if (g.signaled && g.carrying) {
    // After six seconds she switches back to scouting the way ahead.
    // A slow carrier must whistle again or stop to ride out the next crest.
    target = [Math.min(1330,g.pos[0]+295), Math.max(360,g.pos[1]-109)]
  }
  const d = distance(g.aim,target)
  g.aim = towards(g.aim,target,Math.min(1,ms*(tracking ? .8 : .46)/Math.max(d,.001)))
  if (!g.signaled && g.carrying && !g.indoors && tracking && near(g.aim,g.pos,149) && g.speed < .06) {
    g.focus += ms
    if (g.focus >= 1400) {
      g.signaled = true
      notify(g,'signal')
    }
  } else g.focus = 0
}

function advance(g,now) {
  let left = Math.max(0,now-g.last)
  g.last = Math.max(g.last,now)
  while (left>0 && g.phase==='playing') {
    const ms = Math.min(16,left,duration-g.elapsed)
    const before = g.elapsed % period
    g.elapsed += ms
    left -= ms
    if (g.elapsed >= duration) {
      g.phase = 'lost'
      stop(g)
      notify(g,'loss')
      break
    }
    walk(g,ms)
    if (g.indoors) continue
    keeper(g,ms)
    if (before < crest && before+ms >= crest && exposed(g) && g.speed > .06 && !near(g.aim,g.pos,168)) {
      if (g.carrying) { g.lens=[...g.pos]; g.carrying=false }
      g.losses++
      g.stun = g.elapsed+850
      stop(g)
      notify(g,'hit')
    }
  }
}

function validate(input) {
  const valid = input && typeof input === 'object' && !Array.isArray(input)
  const type = input?.type
  const fields = type === 'move' ? ['type','x','y','run'] : type === 'go' ? ['type','x','y'] : ['type']
  if (!valid || !['move','go','sync','use','call','pause','resume','restart'].includes(type)
      || fields.length !== Object.keys(input).length || !fields.every(f=>Object.hasOwn(input,f))
      || (type==='move' && (![input.x,input.y].every(n=>Number.isFinite(n) && Math.abs(n)<=1)
        || typeof input.run!=='boolean'))
      || (type==='go' && !(Number.isFinite(input.x) && input.x>=0 && input.x<=1672
        && Number.isFinite(input.y) && input.y>=0 && input.y<=941))) {
    throw new GameError('Invalid crossing input.')
  }
}

export function crossingCommand(g,input,now) {
  validate(input)
  advance(g,now)
  const type = input.type
  if (type==='restart') { Object.assign(g,createCrossing(now)); return }
  if (type==='resume') {
    if (g.phase==='paused') g.phase = g.elapsed ? 'playing' : 'ready'
    return
  }
  if (g.phase!=='playing' && g.phase!=='ready') return
  if (type==='pause') { stop(g); g.phase='paused'; return }
  if (type==='sync' || g.elapsed < g.stun) return
  if (type==='move' && !(input.x || input.y)) { stop(g); return }
  if (g.phase==='ready') g.phase='playing'
  if (type==='move') {
    g.path = []
    g.intent = null
    g.dir = [input.x,input.y]
    g.run = input.run
    // Do not keep walking if a tab disappears with keys down.
    g.until = g.elapsed+360
  } else if (type==='go') {
    stop(g)
    const area = g.indoors ? inside : coast
    let dest = [input.x,input.y]
    const targets = g.indoors ? [['install',stand,212],['exit',exit,140]] :
      [['pickup',g.lens,129],['enter',door,112]]
    for (const [action,point,r] of targets) {
      if ((action==='pickup' && g.carrying) || (action==='install' && !g.signaled)) continue
      if (near(dest,point,r)) {
        g.intent=action
        dest=action==='install' ? [983,461] : point
        break
      }
    }
    const p = closest(area,dest)
    if (!near(p,dest,115)) { notify(g,'blocked'); return }
    g.path = route(area,g.pos,p)
    if (!g.path.length) notify(g,'blocked')
    g.run = false
  } else if (type==='use') {
    interact(g)
  } else if (type==='call' && !g.indoors && g.elapsed >= g.tracking) {
    g.tracking = g.elapsed+6000
    notify(g,'call')
  }
}

export function crossingView(g,now) {
  advance(g,now)
  const phase = g.elapsed % period
  const swell = (phase-crest)/1850
  const timeToWave = (crest-phase+period)%period
  return {
    phase:g.phase, remaining:duration-g.elapsed, indoors:g.indoors,
    carrying:g.carrying, signaled:g.signaled, x:g.pos[0], y:g.pos[1],
    dx:g.facing[0], dy:g.facing[1], speed:g.speed, stride:g.stride,
    lens:g.carrying || g.phase==='won' ? null : [...g.lens],
    beam:[...g.aim], tracking:Math.max(0,g.tracking-g.elapsed),
    focused:Math.min(1,g.focus/1400), lit:!g.indoors && near(g.aim,g.pos,168),
    exposed:exposed(g), wood:!g.indoors && contains(pier,g.pos),
    wave:Math.abs(swell)<1 ? (Math.cos(swell*Math.PI)+1)/2 : 0,
    timeToWave, stunned:g.elapsed<g.stun, losses:g.losses,
    objective:objective(g), nearby:nearby(g),
    destination:g.path.length ? [...g.path.at(-1)] : null,
    event:g.elapsed-g.eventAt<2000 ? g.event : '', eventAt:g.event ? g.eventAt : null
  }
}
