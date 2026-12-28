import { makeScene } from './scene.js'
import { createSound } from './sound.js'

const el = id => document.getElementById(id)
const canvas = el('harbor')
const menu = el('menu')
const sound = createSound()
const key = 'crossing.session'
const token = sessionStorage.getItem(key) || crypto.randomUUID()
sessionStorage.setItem(key,token)
const held = new Set()
const pending = []
let scene, state, sentAt=0, sending=false, offline=false, request, retryAt=0, audio=false
const actions = { pickup:'Take lens',enter:'Enter boathouse',exit:'Step outside',install:'Fit the lens' }
const objectives = {
  pickup:'Recover the lens',signal:'Signal the trawler',enter:'Reach the boathouse',
  install:'Relight the beacon', exit:'Return to the quay'
}
const moveKeys = ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ShiftLeft']
const down = (a,b) => Number(held.has(a)||held.has(b))
function movement() {
  return {
    type:'move', x:down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),
    y:down('KeyS','ArrowDown')-down('KeyW','ArrowUp'),run:!!down('ShiftLeft','ShiftRight')
  }
}
function queue(input) {
  if (!state || offline) return
  const next=typeof input==='string' ? {type:input} : input
  if (next.type==='move' && pending.at(-1)?.type==='move') pending.pop()
  if (pending.length<8 || next.type==='pause') pending.push(next)
  tick()
}

function update(next) {
  const prev = state
  state=next
  if (next.event && prev && (prev.eventAt!==next.eventAt || prev.event!==next.event)) sound.cue(next.event)
  el('place').textContent=next.indoors ? 'The boathouse' : 'Puerto Bruma'
  const seconds=Math.ceil(next.remaining/1000)
  el('clock').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  el('storm').classList.toggle('urgent',seconds<=12)
  const label=next.phase==='won' ? 'Beacon lit' : objectives[next.objective]
  if(el('objective').textContent!==label) el('objective').textContent=label
  const paused=next.phase==='paused'
  const finished=['won','lost'].includes(next.phase)
  document.querySelector('header').hidden=finished
  el('keys').hidden=finished
  el('touch').hidden=finished
  if (paused || finished) {
    held.clear()
    if (!menu.open) {
      menu.classList.toggle('result',finished)
      el('heading').textContent=paused?'The Crossing':next.phase==='won'?'Beacon lit':'Harbor closed'
      el('eyebrow').textContent=paused?'Paused':'Puerto Bruma'
      el('description').hidden=paused
      el('description').textContent=next.phase==='won' ?
        'You and Mara guided the trawler home with '+seconds+' seconds to spare.' :
        'The storm reached the harbor first. Call Mara, then stand still while she lines up the beam.'
      el('instructions').hidden=!paused
      el('resume').hidden=!paused
      el('restart').textContent=paused?'Restart crossing':'Play again'
      menu.showModal()
    }
  } else if (menu.open) {
    menu.close()
    document.activeElement?.blur()
  }
  const action=next.nearby
  el('use').hidden=!action
  el('use').disabled=next.stunned
  if(action) el('use').querySelector('b').textContent=actions[action]
  el('call').hidden=next.indoors || (!next.carrying && !next.tracking && next.phase==='ready')
  el('call').disabled=next.tracking>0 || next.stunned
  el('call').querySelector('b').textContent=next.tracking ?
    (next.objective==='signal' && next.focused ? 'Focusing '+Math.round(next.focused*100)+'%' :
    'Mara on watch · '+Math.ceil(next.tracking/1000)+'s') : 'Call Mara'
  el('actions').hidden=finished || (el('use').hidden && el('call').hidden)
  const warning=next.exposed && next.timeToWave < 2050 && next.phase==='playing'
  let line=''
  if (next.event==='hit') line='A wave caught you! Stop to brace next time.'
  else if (warning && !next.lit) line='Wave incoming · Stand still or stay in the beam'
  else if (next.event==='blocked') line='That spot is out of reach.'
  else if (next.event==='closer') line='Move closer to interact.'
  else if (next.objective==='signal') {
    line=next.tracking ? 'Mara · Hold still while I line up the light.' : 'Call Mara and stand still in her beam.'
  } else if (next.event==='signal') line='Mara · They saw us! Bring the lens inside.'
  else if (next.tracking && next.event==='call') line=next.lit ? 'Mara · I’ve got you in the light.' : 'Mara · Bringing the beam around.'
  else if (next.event==='door' && next.indoors && next.objective==='exit') line='Signal the trawler outside first.'
  else if (next.indoors && !next.nearby && next.objective==='install') line='Fit the lens to the brass stand.'
  const feedback=el('feedback')
  if (feedback.textContent!==line) feedback.textContent=line
  feedback.hidden=finished || !line
  feedback.classList.toggle('warn',(warning && !next.lit) || next.event==='hit')
}

// One request in flight. If a response goes missing, retry that same sequence
// before sending any further input. Never transmit a character pose or a clock.
async function tick() {
  const now=performance.now()
  if (sending || now<retryAt || !scene) return
  if (!request) {
    if (state && !pending.length && (state.phase!=='playing' || now-sentAt<29)) return
    const input=pending.shift() ?? (held.size ? movement() : {type:'sync'})
    request= state ? {input,seq:state.seq+1} : {}
  }
  sending=true
  sentAt=now
  try {
    const res=await fetch('/api/crossing',{
      method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify(request),signal:AbortSignal.timeout(3200)
    })
    if (!res.ok) {
      if ([401,409].includes(res.status)) request={}
      throw new Error('Crossing unavailable')
    }
    const next=await res.json()
    offline=false
    request=null
    update(next)
    el('boot').hidden=true
  } catch {
    retryAt=performance.now()+700
    offline=true
    held.clear()
    pending.length=0
    el('boot').hidden=false
    el('boot').textContent='Reconnecting to the harbor…'
  } finally {
    sending=false
    // Animation frames can stop as soon as the tab goes into the background.
    if (pending.length && document.hidden) tick()
  }
}

function target() {
  if (state.objective==='pickup') return {point:state.lens,dy:-139,name:'Walk to the lens'}
  if (state.objective==='enter') return {point:[1543,275],dy:-111,name:'Walk into the boathouse'}
  if (state.objective==='install') return {point:[852,450],dy:-282,name:'Walk to the beacon'}
  if (state.objective==='exit') return {point:[828,788],dy:22,name:'Walk to the exit'}
}
function marker() {
  const node=el('marker')
  const aim=target()
  node.hidden=!aim || !!state.nearby && state.nearby===state.objective || menu.open
  if (node.hidden) return
  const [x,y]=scene.toScreen(aim.point[0],aim.point[1]+aim.dy)
  const px=Math.max(29,Math.min(innerWidth-29,x))
  const py=Math.max(innerHeight<490 ? 73 : 109,Math.min(innerHeight-99,y))
  node.classList.toggle('edge',px!==x || py!==y)
  node.style.setProperty('--arrow',(Math.atan2(y-py,x-px)-Math.PI/4)+'rad')
  node.style.left=px+'px'
  node.style.top=py+'px'
  if (node.getAttribute('aria-label')!==aim.name) node.setAttribute('aria-label',aim.name)
}

function draw(now) {
  tick()
  if (state) {
    scene.paint(state,now)
    marker()
    sound.update({indoors:state.indoors,wave:state.wave,moving:state.speed,
      carrying:state.carrying,wood:state.wood,paused:state.phase==='paused' || offline})
  }
  requestAnimationFrame(draw)
}

function go([x,y]) {
  held.clear()
  queue({type:'go',x,y})
}
function pause() {
  held.clear()
  queue('pause')
}
function toggleSound() {
  audio=sound.setEnabled(!audio)
  el('audio').setAttribute('aria-pressed',String(audio))
}

canvas.addEventListener('pointerdown',event=>{
  if (event.button!==0 || !state || menu.open) return
  const [x,y]=scene.toScene(event.clientX,event.clientY)
  // Taps aim at the visible object as well as at its ground contact.
  if (state.lens && Math.abs(state.lens[0]-x)<78 && y<state.lens[1] && y>state.lens[1]-145) return go(state.lens)
  if (state.indoors && state.signaled && x>756 && x<946 && y>164 && y<403) return go([852,450])
  if (!state.indoors && x>1476 && x<1635 && y>57 && y<297) return go([1543,275])
  if (!state.indoors && x>1290 && x<1476 && y>106 && y<277) return queue('call')
  if (state.destination && Math.abs(state.x-x)<48 && y<state.y+16 && y>state.y-190) {
    return queue({type:'move',x:0,y:0,run:false})
  }
  go([x,y])
})
el('marker').onclick=()=>{ const aim=target(); if (aim) go(aim.point) }
el('use').onclick=()=>queue('use')
el('call').onclick=()=>queue('call')
el('audio').onclick=toggleSound
el('pause').onclick=pause
el('resume').onclick=()=>queue('resume')
el('restart').onclick=()=>queue('restart')
menu.oncancel=e=>{ e.preventDefault(); if (state.phase==='paused') queue('resume') }
window.addEventListener('keydown',e=>{
  if (menu.open || !state || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code==='Space' && e.target.matches('button:focus-visible')) return
  if (!moveKeys.includes(e.code) && !['Space','KeyE','KeyM','Escape'].includes(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  if (e.code==='Escape') return pause()
  if (e.code==='KeyM') return toggleSound()
  if (e.code==='KeyE') return queue('use')
  if (e.code==='Space') return queue('call')
  held.add(e.code)
  queue(movement())
})
window.addEventListener('keyup',e=>{
  if (held.delete(e.code) && !menu.open) queue(movement())
})
window.addEventListener('blur',()=>{
  if (held.size) { held.clear(); queue(movement()) }
})
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && state?.phase==='playing') pause()
})
try {
  scene=await makeScene(canvas)
  requestAnimationFrame(draw)
} catch {
  el('boot').textContent='Couldn’t load the harbor. Reload to try again.'
}
