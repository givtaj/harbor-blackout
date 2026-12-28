import { distance, panels, panelSpot, works } from '../public/harbor/terrain.js'

// Only the simulation knows the draw, the armed fuse and each next visit.
// A visit, including the time spent at the box, looks the same for everyone.
const firstCheck=[8800,9300,9600]
const traces=[
  {mark:'Brass filings',pair:[0,1]},
  {mark:'Blue chalk',pair:[1,2]},
  {mark:'Tarred cord',pair:[2,0]}
]
export const watchDuration=120000
export const repairTime=2400
export function nightWatch(draw,round=1) {
  return {
    draw,round,traitor:null,firstTrace:null,armed:null,fault:null,cuts:0,
    nextCut:8500,progress:0,log:[],barred:null,votes:[null,null],
    checks:firstCheck.map(at=>({at,box:null,last:null})),notice:'',until:0
  }
}
export function drawRoles(n) {
  n.traitor=n.draw(works.length)
  n.firstTrace=n.draw(2)
}
export function news(g,value,ms=3800) {
  g.night.notice=value
  g.night.until=g.time+ms
}
function record(g,item) {
  g.night.log.push({at:Math.floor(g.time/1000),...item})
}

export function duty(g,i) {
  const c=g.night.checks[i]
  if (g.time<c.at || g.restored || g.night.barred===i) return null
  const bot=g.crew[i]
  if (c.box===null) {
    // All three check both circuits. The nearest one is first.
    const target=c.last===null ? Number(distance(bot.pos,panelSpot(1))<distance(bot.pos,panelSpot(0))) : 1-c.last
    if (g.night.checks.some(b=>b.box===target)) return null
    c.box=target
  }
  return {point:panelSpot(c.box),face:-panels[c.box].side,box:c.box}
}

// A local guard can stop a cut. The bot uses its own assignment and the
// people standing right by its hands. No teammate's intentions are exposed.
export function finishCheck(g,i) {
  const n=g.night, c=n.checks[i], box=c.box
  c.last=box
  c.box=null
  c.at=g.time+9200+i*930
  if (i!==n.traitor || i===n.barred || n.fault!==null || n.armed || g.time<n.nextCut) return
  const guarded=g.runners.some(p=>p.online && distance(p.pos,panelSpot(box))<1.85)
  if (!guarded) n.armed={box,at:g.time+3200}
}
export function tripFuse(g) {
  const n=g.night
  if (!n.armed || g.time<n.armed.at || g.restored) return false
  n.fault=n.armed.box
  n.armed=null
  n.cuts++
  n.progress=0
  g.tracking=0
  g.focus=0
  g.remaining=Math.max(0,g.remaining-8000)
  record(g,{type:'cut',box:n.fault})
  news(g,'Power cut at '+panels[n.fault].name+' · Lost 8 seconds')
  return true
}
export function mend(g,ms,workers) {
  const n=g.night
  if (!workers || n.fault===null) return false
  n.progress+=ms*workers
  if (n.progress<repairTime) return false
  // Each material belongs to two tool kits. Alternating the trace makes
  // two independent repairs enough to deduce the culprit.
  const trace=traces[(n.traitor+((n.firstTrace+n.cuts-1)%2)*2)%3]
  const suspects=trace.pair.map(i=>works[i].mate)
  record(g,{type:'repair',box:n.fault,mark:trace.mark,suspects})
  news(g,'Power restored · '+trace.mark+' points to '+suspects.join(' or ')+'.',5400)
  n.fault=null
  n.progress=0
  n.nextCut=g.time+10000
  return true
}
export function vote(g,id,job) {
  const n=g.night
  if (n.barred!==null || !n.log.some(e=>e.type==='repair')) return
  const index=works.findIndex(w=>w.id===job)
  if (index<0) return
  n.votes[id]=n.votes[id]===index?null:index
  if (g.runners.every((p,i)=>!p.online || n.votes[i]===index)) {
    n.barred=index
    n.checks[index].box=null
    if (n.traitor===index) n.armed=null
    record(g,{type:'barred',name:works[index].mate})
    news(g,works[index].mate+' lost access to both panels.')
  }
}
export function nightView(g) {
  const n=g.night
  const final=g.phase==='won' || g.phase==='lost' || g.restored
  return {
    round:n.round,cuts:n.cuts,log:n.log.map(entry=>({...entry,...(entry.suspects?{suspects:[...entry.suspects]}:{})})),
    votes:n.votes.map(i=>works[i]?.id??null),barred:works[n.barred]?.id??null,
    fault:n.fault,progress:n.progress/repairTime,notice:n.until>g.time?n.notice:'',
    ...(final ? {reveal:works[n.traitor].mate} : {})
  }
}
