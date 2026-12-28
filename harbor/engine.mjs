import { randomInt } from 'node:crypto'
import { GameError } from '../engine.mjs'
import { giveWay, route, stepWalker } from './navigation.mjs'
import { createCrew, crewView, stepCrew, progress, towStep } from './crew.mjs'
import { watchDuration, nightWatch, drawRoles, duty, finishCheck, tripFuse, mend, vote, news, nightView } from './night.mjs'
import { distance, ground, start, lensStart, stand, inside, region, flooded, workSpot, works, panels, panelSpot } from '../public/harbor/terrain.js'

const duration=75000, period=9000, crest=7000
const approach=[stand[0]-1,stand[1]]
const signalPoint=[-2,.45]
const active=g=>g.phase==='roam' || g.phase==='playing'
const cycle=g=>(g.time-(g.waveStart??0))%period
const complete=(g,i)=>progress(g.crew[i],i)===1
const prepared=g=>works.filter((_,i)=>complete(g,i)).length
const power=g=>g.night?.fault==null
const needWork=g=>g.night && !g.restored && g.phase!=='playing' && prepared(g)<2
const spot=(g,i,side=-1)=>workSpot(works[i],side,progress(g.crew[i],i))
const other=(g,p)=>g.runners[1-p.id]
const onDeck=g=>g.runners.filter(p=>p.online)
const carrying=(g,p)=>g.owner===p.id

function runner(id,name) {
  return {
    id,name,online:true,pos:id===0?[...start]:[.75,.58],facing:[1,0],
    dir:[0,0],run:false,until:0,path:[],intent:null,speed:0,stride:0,stun:0,
    event:'',eventAt:-Infinity,losses:0,joined:null,gripUntil:0,fixing:false,rethink:0
  }
}
export function createHarbor(now) {
  return {
    phase:'roam',last:now,time:0,remaining:duration,runners:[runner(0,'Gold')],
    owner:null,lens:[...lensStart],tracking:0,aim:[.7,.1],focus:0,signaled:false,
    restored:false,crew:createCrew()
  }
}
export function createNightHarbor(now,draw=randomInt,round=1) {
  return {...createHarbor(now),phase:'waiting',remaining:watchDuration,night:nightWatch(draw,round)}
}
function stop(p) {
  p.dir=[0,0]
  p.path=[]
  p.intent=null
  p.speed=0
}
function notify(g,event,p) {
  for (const actor of p?[p]:g.runners) {
    actor.event=event
    actor.eventAt=g.time
  }
}
function suggested(g,p) {
  if (g.phase!=='roam') return null
  if (p.joined!==null) return p.joined
  let best=null, nearest=Infinity
  for (const i of works.keys()) {
    if (complete(g,i) || other(g,p)?.joined===i) continue
    const d=distance(p.pos,spot(g,i))
    if (d<nearest) { best=i; nearest=d }
  }
  return best
}
function release(g,p) {
  p.gripUntil=0
  p.fixing=false
  const b=g.crew[p.joined]
  if (b && (b.activity==='turn' || b.activity==='haul')) {
    b.activity='ready'
    b.speed=p.speed=0
  }
}
function leave(g,p) {
  release(g,p)
  p.joined=null
}
function join(g,p,i) {
  if (g.phase!=='roam' || complete(g,i) || p.joined===i) return
  if (other(g,p)?.joined===i) return notify(g,'occupied',p)
  const at=spot(g,i), partner=spot(g,i,1)
  const path=route(p.pos,at,distance(p.pos,partner)>.7?partner:undefined)
  if (!path.length) return notify(g,'blocked',p)
  stop(p)
  leave(g,p)
  // A called worker leaves the panel free for another inspection.
  if (g.night) g.night.checks[i].box=null
  p.joined=i
  p.rethink=0
  p.path=path
  p.run=true
  notify(g,'join',p)
}
function inPosition(g,p) {
  return p.joined!==null && !p.path.length && distance(p.pos,spot(g,p.joined))<.01
}
function visible(p) {
  const [x,z]=p.pos
  return x<=4.64 && x>=-9.25 && z>=-6.7 && z<=3
}
function lit(g,p) {
  return power(g) && visible(p) && distance(p.pos,g.aim)<1.32
}
function nearBox(g,p) {
  return !power(g) && distance(p.pos,panelSpot(g.night.fault))<1.12
}
function objective(g,p) {
  if (g.restored) return 'explore'
  if (!power(g)) return 'repair'
  if (needWork(g)) return 'prepare'
  if (g.owner===null) return 'pickup'
  if (!carrying(g,p)) return 'escort'
  if (g.signaled) return 'install'
  return visible(p)?'signal':'return'
}
function target(g,p) {
  switch (objective(g,p)) {
    case 'repair': return panelSpot(g.night.fault,p.id===0?-.38:.38)
    case 'pickup': return g.lens
    case 'return': return signalPoint
    case 'install': return approach
    default: return null
  }
}
function nearby(g,p) {
  if (nearBox(g,p)) return 'repair'
  if (power(g) && !g.restored && g.owner===null && !needWork(g) && distance(p.pos,g.lens)<1.27 &&
      Math.abs(ground(...p.pos)-ground(...g.lens))<.32) return 'pickup'
  if (power(g) && carrying(g,p) && g.signaled && inside(...p.pos) && distance(p.pos,stand)<1.65) return 'install'
  const i=suggested(g,p)
  if (i!==null && distance(p.pos,spot(g,i))<1.38) return 'work'
  return null
}
function finish(g,won) {
  for (const p of g.runners) {leave(g,p);stop(p)}
  g.phase=won?'won':'lost'
  g.restored=won
  if (won) g.owner=null
  notify(g,won?'win':'loss')
}
function interact(g,p) {
  const action=nearby(g,p)
  if (!action) return notify(g,'closer',p)
  if (action==='work') return join(g,p,suggested(g,p))
  if (action==='repair') return
  leave(g,p)
  stop(p)
  p.facing=[1,0]
  if (action==='pickup') {
    if (g.phase==='roam') {
      // The practice clock starts on lift. A night watch already has a
      // deadline, but breakers only threaten the crew during the carry.
      g.phase='playing'
      g.waveStart=g.time
      for (const q of g.runners) {
        if (q.joined!==null || q.intent==='pickup') {leave(g,q);stop(q)}
      }
    }
    g.owner=p.id
    g.focus=0
    notify(g,'pickup')
  } else finish(g,true)
}
function drop(g,p) {
  g.lens=[...p.pos]
  g.owner=null
  g.tracking=0
  g.focus=0
}
function canPass(g,p) {
  const q=other(g,p)
  return g.phase==='playing' && carrying(g,p) && !!q?.online && distance(p.pos,q.pos)<1.95 &&
    Math.abs(ground(...p.pos)-ground(...q.pos))<.33 && inside(...p.pos)===inside(...q.pos) &&
    g.time>=q.stun && !q.fixing
}
function walk(g,p,ms) {
  p.speed=0
  if (g.time<p.stun || (!p.path.length && (g.time>p.until || (!p.dir[0] && !p.dir[1])))) return
  if (p.intent==='meet') {
    const q=other(g,p)
    if (!q?.online || (distance(q.pos,p.pos)<1.17 && inside(...p.pos)===inside(...q.pos))) return stop(p)
    if (distance(p.path.at(-1),q.pos)>1.05) {
      p.path=route(p.pos,[...q.pos])
      if (!p.path.length) return stop(p)
    }
  }
  const wasInside=inside(...p.pos)
  let pace=Infinity
  if (p.joined!==null && p.path.length) {
    // Fall in behind a laden partner on the narrow approach.
    const b=g.crew[p.joined], gap=distance(p.pos,b.pos)
    if (b.cargo && b.speed>0 && gap<1.6) {
      const ahead=(b.pos[0]-p.pos[0])*b.facing[0]+(b.pos[1]-p.pos[1])*b.facing[1]
      if (ahead>gap*.85) pace=Math.max(.4,2.45+(gap-1.08)*3)
    }
    if (pace===Infinity) giveWay(p,g.crew.map(b=>b.pos),ms)
    else p.rethink=0
  }
  const result=stepWalker(p,ms,carrying(g,p),p.run,p.dir,pace)
  if (wasInside!==inside(...p.pos)) notify(g,'door',p)
  if (result==='blocked') {
    leave(g,p)
    stop(p)
    notify(g,'blocked',p)
  }
  if (inPosition(g,p)) p.facing=works[p.joined].id==='flag' ? [1,0] : [0,-1]
  if (!p.path.length && p.intent) {
    if (p.intent==='repair' && nearBox(g,p)) p.facing=[0,-panels[g.night.fault].side]
    else if (nearby(g,p)===p.intent) interact(g,p)
    p.intent=null
  }
}

function sweep(time) {
  const phase=time*.00064+.22
  return [-1.12+3.46*Math.sin(phase),.32+1.23*Math.sin(phase*1.62)]
}
function keeper(g,ms) {
  const p=g.runners[g.owner??g.callTo??0]
  const tracking=power(g) && g.time<g.tracking && visible(p)
  let aim=sweep(g.time)
  if (tracking) aim=p.pos
  else if (g.signaled && carrying(g,p) && visible(p)) aim=[Math.min(3.9,p.pos[0]+2.7),p.pos[1]*.72]
  const k=Math.min(1,(tracking ? .009 : .0046)*ms/Math.max(.0001,distance(g.aim,aim)))
  g.aim[0]+=(aim[0]-g.aim[0])*k
  g.aim[1]+=(aim[1]-g.aim[1])*k
  if (!g.signaled && tracking && carrying(g,p) && lit(g,p) && p.speed<.015) {
    g.focus+=ms
    if (g.focus>=1400) { g.signaled=true; notify(g,'signal') }
  } else g.focus=0
}

function watch(g,ms) {
  const storm=g.phase==='playing', night=g.night
  const toWave=(crest-cycle(g)+period)%period
  const players=onDeck(g), operators=[]
  const lens=g.owner===null && storm?g.lens:null
  const escort=g.runners[g.owner] ?? (lens ? players.find(p=>distance(p.pos,lens)<1.27) : null) ?? players[0] ?? g.runners[0]
  let workers=0
  for (const p of players) {
    if (p.fixing) {
      if (p.gripUntil<g.time || !nearBox(g,p)) release(g,p)
      else workers++
    }
    if (p.joined!==null) operators[p.joined]={turning:inPosition(g,p) && g.time<=p.gripUntil}
  }
  const recovered=stepCrew(g.crew,ms,{
    operators,storm,breaker:storm && !complete(g,0) && (toWave<620 || toWave>period-320),
    runner:escort.pos,runners:players.map(p=>p.pos),lens,
    inspection:night?i=>duty(g,i):null,checked:night?i=>finishCheck(g,i):null
  })
  if (recovered && escort.online && g.time>=escort.stun && nearby(g,escort)==='pickup' && escort.speed<.015) {
    interact(g,escort)
    notify(g,'helped')
  }
  for (const p of players) {
    const i=p.joined
    if (i===null) continue
    if (g.crew[i].activity==='haul') towStep(p,-1,progress(g.crew[i],i),ms)
    if (complete(g,i)) {
      leave(g,p)
      if (i===2 && !g.restored) g.remaining+=20000
      notify(g,works[i].id)
    }
  }
  if (!night || g.restored) return
  if (mend(g,ms,workers)) {
    for (const p of players) {
      if (p.fixing) release(g,p)
      if (p.intent==='repair') stop(p)
    }
    notify(g,'restored')
  }
  if (tripFuse(g)) {
    for (const p of players) {
      if (p.intent==='pickup' || p.intent==='install') stop(p)
    }
    notify(g,'cut')
  }
}
function advance(g,now) {
  let left=Math.max(0,now-g.last)
  g.last=Math.max(g.last,now)
  while (left>0 && active(g)) {
    const timed=g.phase==='playing' || (g.night && !g.restored)
    if (!timed && left>45000 && g.runners.every(p=>!p.path.length && g.time>p.until && g.time>p.gripUntil) && g.time>g.tracking) {
      g.time+=left-45000
      left=45000
    }
    const ms=Math.min(16,left,timed?g.remaining:Infinity)
    const before=cycle(g)
    g.time+=ms
    left-=ms
    if (timed) {
      g.remaining-=ms
      if (g.remaining<=0) {finish(g,false);break}
    }
    const storm=g.phase==='playing'
    for (const p of g.runners) if (p.online && active(g)) walk(g,p,ms)
    if (!active(g)) break
    watch(g,ms)
    if (g.remaining<=0) {finish(g,false);break}
    keeper(g,ms)
    if (storm && !complete(g,0) && before<crest && before+ms>=crest) {
      for (const p of g.runners) if (p.online && flooded(...p.pos) && p.speed>.015 && !lit(g,p)) {
        if (carrying(g,p)) drop(g,p)
        p.losses++
        p.stun=g.time+850
        stop(p)
        notify(g,'hit',p)
      }
    }
  }
}

function validate(input,night) {
  const type=input?.type
  const keys=type==='move'?['type','x','z','run']:type==='go'?['type','x','z']:
    type==='join' || type==='vote'?['type','job']:['type']
  const known=['move','go','seek','use','call','join','work','release','leave','pause','resume','restart','sync']
  if (night) known.push('start','pass','vote','repair','idle','meet')
  if (!input || typeof input!=='object' || Array.isArray(input) || !known.includes(type) ||
      Object.keys(input).length!==keys.length || keys.some(k=>!Object.hasOwn(input,k)) ||
      (keys.includes('job') && !works.some(w=>w.id===input.job)) ||
      (keys.includes('x') && [input.x,input.z].some(n=>!Number.isFinite(n) || Math.abs(n)>(type==='go'?23:1))) ||
      (type==='move' && typeof input.run!=='boolean')) throw new GameError('Invalid harbor input.')
}

export function boardHarbor(g,name,now) {
  if (!g.night || g.runners[1]) throw new GameError('Both places are taken.')
  advance(g,now)
  g.runners.push(runner(1,name))
  g.night.votes.fill(null)
  news(g,name+' joined the watch.')
}
export function connection(g,id,online,now) {
  advance(g,now)
  const p=g.runners[id]
  if (!p || p.online===online) return
  p.online=online
  g.night.votes[id]=null
  if (!online) {
    leave(g,p)
    stop(p)
    if (carrying(g,p)) drop(g,p)
    if (g.callTo===id) g.callTo=0
  }
  news(g,p.name+(online?' rejoined.':' disconnected.'))
}
export function unseatGuest(g,now) {
  connection(g,1,false,now)
  g.runners.length=1
  g.night.votes.fill(null)
}
function restart(g,now) {
  const next=g.night?createNightHarbor(now,g.night.draw,g.night.round+1):createHarbor(now)
  next.runners=g.runners.map(p=>({...runner(p.id,p.name),online:p.online}))
  Object.assign(g,next,{waveStart:undefined,callTo:0,beforePause:undefined})
}

export function harborCommand(g,input,now,id=0) {
  validate(input,!!g.night)
  const p=g.runners[id], type=input.type
  if (!p?.online) throw new GameError('Seat unavailable.')
  if (id!==0 && ['restart','start'].includes(type)) throw new GameError('Only the host can start the watch.')
  advance(g,now)
  if (type==='restart') return restart(g,now)
  if (type==='start' && g.phase==='waiting') {
    drawRoles(g.night)
    g.phase='roam'
    news(g,'One deckhand is a traitor. Finish two jobs and light the beacon.',5500)
    return
  }
  if (type==='resume') {
    if (g.phase==='paused') g.phase=g.beforePause
    else if (g.phase==='won' && id===0) g.phase='roam'
    return
  }
  if (!active(g)) return
  if (type==='pause') {
    for (const q of g.runners) {release(g,q); if (q.joined===null) stop(q)}
    g.beforePause=g.phase
    g.phase='paused'
    return
  }
  if (type==='idle') {leave(g,p);stop(p);return}
  if (type==='sync' || g.time<p.stun) return
  if (type==='vote' && !g.restored) return vote(g,id,input.job)
  if (type==='join') return join(g,p,works.findIndex(w=>w.id===input.job))
  if (type==='release') return release(g,p)
  if (type==='leave') {
    if (p.joined!==null || p.fixing) { stop(p);leave(g,p) }
    return
  }
  if (type==='pass') {
    if (!canPass(g,p)) return notify(g,'tooFar',p)
    const q=other(g,p)
    stop(q)
    g.owner=q.id
    g.focus=0
    news(g,q.name+' has the lens.')
    notify(g,'passed')
    return
  }
  if (type==='work') {
    if (nearBox(g,p)) {
      if (!p.fixing) {leave(g,p);stop(p)}
      p.fixing=true
      p.facing=[0,-panels[g.night.fault].side]
      p.gripUntil=g.time+380
    } else if (nearby(g,p)==='work') {
      if (p.joined===null) join(g,p,suggested(g,p))
      if (p.joined!==null) p.gripUntil=g.time+380
    }
    return
  }
  if (type==='move') {
    if (p.joined!==null && !input.x && !input.z) return
    leave(g,p)
    if (!input.x && !input.z) {stop(p);return}
    p.path=[]
    p.intent=null
    p.dir=[input.x,input.z]
    p.run=input.run
    p.until=g.time+330
  } else if (['go','seek','repair','meet'].includes(type)) {
    const q=other(g,p)
    if (type==='repair' && power(g)) return
    if (type==='meet' && !q?.online) return
    const dest=type==='go'?[input.x,input.z]:type==='meet'?[...q.pos]:target(g,p)
    if (!dest) return
    leave(g,p)
    stop(p)
    p.path=route(p.pos,dest)
    if (!p.path.length) {notify(g,'blocked',p);return}
    p.intent=type==='seek'||type==='repair'?objective(g,p):type==='meet'?'meet':null
    p.run=type==='meet'||p.intent==='repair'
  } else if (type==='use') interact(g,p)
  else if (type==='call' && g.time>=g.tracking && power(g)) {
    // Either human can whistle for the carrier, even from the far quay.
    const who=g.runners[g.owner??id]
    if (!visible(who)) return notify(g,'outOfSight',p)
    g.callTo=who.id
    g.tracking=g.time+(complete(g,1)?10000:6000)
    notify(g,'call')
  }
}

function pose(g,p) {
  const [x,z]=p.pos
  return {x,z,y:ground(x,z),dx:p.facing[0],dz:p.facing[1],speed:p.speed,stride:p.stride,
    carrying:carrying(g,p),stunned:p.stun>g.time}
}
function partnerView(g,p) {
  const q=other(g,p)
  if (!q) return null
  if (!q.online) return {name:q.name,online:false}
  return {...pose(g,q),name:q.name,online:true,area:region(...q.pos)[0],
    job:works[q.joined]?.id??null,inPosition:inPosition(g,q),fixing:q.fixing}
}
export function harborView(g,now,id=0) {
  advance(g,now)
  const p=g.runners[id]
  const [x,z]=p.pos
  const [area,kind]=region(x,z)
  const swell=(cycle(g)-crest)/1850
  const to=target(g,p)
  return {
    ...pose(g,p),area,indoors:inside(x,z),wood:kind==='wood',phase:g.phase,remaining:g.remaining,
    signaled:g.signaled,restored:g.restored,lens:g.owner!==null || g.restored?null:[...g.lens],
    objective:objective(g,p),nearby:nearby(g,p),target:to && [...to],
    destination:p.path.length?[...p.path.at(-1)]:null,
    beam:[...g.aim],tracking:Math.max(0,g.tracking-g.time),focused:Math.min(1,g.focus/1400),
    crew:crewView(g.crew),joined:works[p.joined]?.id??null,suggestion:works[suggested(g,p)]?.id??null,
    inPosition:inPosition(g,p),gripping:p.gripUntil>g.time,
    lit:lit(g,p),visible:visible(g.runners[g.owner??id]),exposed:!complete(g,0) && flooded(x,z),losses:p.losses,
    wave:!complete(g,0) && Math.abs(swell)<1?(Math.cos(swell*Math.PI)+1)/2:0,
    timeToWave:(crest-cycle(g)+period)%period,
    event:g.time-p.eventAt<2200?p.event:'',eventAt:p.event?p.eventAt:null,
    ...(g.night?{night:nightView(g),name:p.name,host:id===0,partner:partnerView(g,p),
      canPass:canPass(g,p),fixing:p.fixing,jobs:prepared(g)}:{})
  }
}
