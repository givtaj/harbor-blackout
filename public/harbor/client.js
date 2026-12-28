import { makeScene } from './renderer.js'
import { deckhands } from './watch.js'
import { createSound } from '../crossing/sound.js'
import { clamp, ground, slide, stand } from './terrain.js'

const el=id=>document.getElementById(id)
const canvas=el('harbor'), menu=el('menu')
const sound=createSound()
const night=location.pathname==='/watch'||location.pathname==='/'
const guest=night && (!!location.hash || !['127.0.0.1','localhost'].includes(location.hostname))
const guestKey=code=>'harbor.watch.guest.'+code
const key=guest?guestKey(location.hash.slice(1).toUpperCase()):night?'harbor.watch.host':'harbor.3d.session'
// A plain HTTP Wi-Fi page still has getRandomValues, but randomUUID can
// be missing outside localhost. The credential never enters the invite.
function seatKey() {
  const b=crypto.getRandomValues(new Uint8Array(16))
  b[6]=(b[6]&15)|64
  b[8]=(b[8]&63)|128
  return Array.from(b,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('')
}
const previous=sessionStorage.getItem(key)
let token=previous||seatKey()
if (!guest) sessionStorage.setItem(key,token)
// A second invite in the same tab needs a different guest credential.
// Returning to the original link can still recover that original seat.
function selectInvite(code) {
  token=sessionStorage.getItem(guestKey(code))||seatKey()
  sessionStorage.setItem(guestKey(code),token)
}
const held=new Set(), pending=[], pointers=new Map()
const crew=deckhands(queue,clearInput)
const moveKeys=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ShiftLeft']
const down=(a,b)=>Number(held.has(a)||held.has(b))
let state,scene,audio=false,offline=false,sending=false,request,lastPoll=0,retryAt=0,received=0
let stick=null,prevFrame=0,firstMove=false,frozenAt=0,lastPaint=0
const party=night?(await import('./night.js')).nightUI(queue,clearInput,!previous,selectInvite):null
const api=night?'/api/watch':'/api/harbor'
const running=()=>state && (state.phase==='roam' || state.phase==='playing')
function movement() {
  let a=stick?.x || down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
  let b=stick?.z || down('KeyS','ArrowDown')-down('KeyW','ArrowUp')
  const k=Math.max(1,Math.hypot(a,b))
  const [x,z]=scene.camera.movement(a/k,b/k)
  return {type:'move',x:clamp(x,-1,1),z:clamp(z,-1,1),run:!!(down('ShiftLeft','ShiftRight')||stick?.run)}
}
function walking() {
  return stick || moveKeys.slice(0,8).some(code=>held.has(code))
}
function clearInput() {
  crew.reset()
  held.clear()
  stick=null
  pointers.clear()
  el('stick').hidden=true
}
function queue(input) {
  if (offline || !state) return
  const next=typeof input==='string' ? {type:input} : input
  if (next.type==='move' && pending.at(-1)?.type==='move') pending.pop()
  if (pending.length<10 || next.type==='pause') pending.push(next)
  poll()
}

const labels={signal:'Signal the trawler',install:'Relight the beacon',pickup:'Recover the lens',return:'Return to the crossing',
  prepare:'Ready the harbor',repair:'Reset the fuse',escort:'Guard the lens'}
function update(next) {
  const prev=state
  if (night && prev && prev.night.round!==next.night.round) {
    pending.length=0
    clearInput()
    scene.camera.home()
  }
  state=next
  received=performance.now()
  if (prev && next.event && (next.eventAt!==prev.eventAt || next.event!==prev.event)) sound.cue(next.event)
  if (next.speed>.12 && !firstMove) {
    firstMove=true
    el('keys').classList.add('used')
    el('touch').classList.add('used')
  }
  const paused=next.phase==='paused', won=next.phase==='won'
  const finished=won || next.phase==='lost'
  const exploring=next.phase==='roam' || (paused && ((!next.carrying && !next.losses) || next.restored))
  const seconds=Math.ceil(next.remaining/1000)
  const place=night && exploring && !next.restored?'Watch '+next.night.round+' · '+Math.min(2,next.jobs)+'/2 jobs':exploring?'Puerto Bruma':next.area
  const goal=exploring && next.objective!=='repair'?next.area:labels[next.objective] || 'Beacon lit'
  if (el('place').textContent!==place) el('place').textContent=place
  if (el('objective').textContent!==goal) el('objective').textContent=goal
  if (Math.ceil(prev?.remaining/1000)!==seconds) el('clock').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  el('storm').classList.toggle('urgent',seconds<=12)
  el('storm').hidden=night?next.restored:exploring
  document.querySelector('header').hidden=finished
  el('keys').hidden=finished
  el('touch').hidden=finished
  if (finished || paused) {
    clearInput()
    if (!menu.open) {
      menu.classList.toggle('result',finished)
      el('heading').textContent=paused?'Puerto Bruma':won?'Beacon lit':'Harbor closed'
      el('eyebrow').textContent=paused?'Paused':'The Crossing'
      el('description').hidden=paused
      el('description').textContent=won ?
        'You and Mara guided the trawler home with '+seconds+' seconds to spare.' :
        'The storm reached the harbor first. Stand still in Mara’s beam to signal, then head for the open door.'
      el('instructions').hidden=!paused
      el('resume').hidden=!paused && !won
      el('resume').textContent=won?'Keep exploring':'Resume'
      el('restart').textContent=paused?'Restart crossing':'Play again'
      menu.showModal()
    }
  } else if (menu.open) {
    menu.close()
    document.activeElement?.blur()
  }
  const action=next.nearby
  const crewHint=crew.update(next)
  if (party) party.update(next)
  else el('switchMode').hidden=!next.watchAvailable
  el('use').hidden=!action || action==='work' || action==='repair'
  el('use').disabled=next.stunned
  if (!el('use').hidden) el('use').querySelector('b').textContent=action==='install'?'Fit the lens':exploring && !night?'Take lens · Start '+el('clock').textContent+' rescue':'Take lens'
  el('call').hidden=next.objective==='repair' || !next.visible || (!next.carrying && !next.tracking && !next.partner?.carrying)
  el('call').disabled=next.stunned || next.tracking>0
  el('call').querySelector('b').textContent=next.tracking ?
    (next.objective==='signal' && next.focused?'Focusing '+Math.round(next.focused*100)+'%':'Mara on watch · '+Math.ceil(next.tracking/1000)+'s'):'Call Mara'
  el('actions').hidden=finished || (el('use').hidden && el('call').hidden && el('work').hidden && el('pass').hidden)
  const warning=next.phase==='playing' && next.exposed && next.timeToWave<2020 && !next.lit
  let hint=''
  if (next.event==='hit') hint=next.lens?'Wave! Pick up the lens or wait beside it for Inés.':'Wave! Stand still to brace.'
  else if (warning) hint='Wave incoming · Stand still to brace'
  else if (next.event==='occupied') hint='Your teammate is already on that job.'
  else if (next.event==='tooFar') hint='Move closer to pass the lens.'
  else if (next.event==='blocked') hint='That spot is out of reach.'
  else if (next.event==='closer') hint='Move closer to interact.'
  else if (action==='repair') hint=next.fixing?'Hold on until the power returns.':'Hold to reset the fuse. Two hands work faster.'
  else if (next.night?.notice) hint=next.night.notice
  else if (crewHint) hint=crewHint
  else if (next.objective==='repair' && !next.joined) hint='The beacon has no power. Follow the red marker.'
  else if (next.objective==='escort') hint=next.signaled?next.partner.name+' has the lens. Watch the fuse boxes.':'Call Mara while '+next.partner.name+' holds the lens still.'
  else if (next.objective==='return' || next.event==='outOfSight') hint='Mara needs to see you. Return to the crossing.'
  else if (next.objective==='signal') hint=next.tracking?'Mara · Hold still while I line up the light.':'Call Mara and stand still in her beam.'
  else if (next.event==='signal') hint='Mara · They saw us! Bring the lens inside.'
  else if (next.tracking && next.event==='call') hint=next.lit?'Mara · I’ve got you in the light.':'Mara · Bringing the beam around.'
  else if (next.objective==='install' && next.indoors && !action) hint='Fit the lens to the brass stand.'
  const line=el('feedback')
  if (line.textContent!==hint) line.textContent=hint
  line.hidden=finished || !hint
  line.classList.toggle('warn',warning || next.event==='hit' || next.objective==='repair')
}

// One sequenced command at a time. A retry sends the identical request.
// Idle watch polls just read the current seat. A host starting a replay
// while the other browser is polling must not submit an old-round action.
// Only direction, button states and navigation targets leave the browser.
async function poll() {
  const now=performance.now()
  if (!scene || sending || now<retryAt || party?.joining) return
  if (!request) {
    const interval=!running()?370:walking()||state?.destination?26:49
    if (state && !pending.length && ((!night && !running()) || now-lastPoll<interval || document.hidden)) return
    const input=pending.shift() ?? (walking()?movement():{type:crew.holding?'work':'sync'})
    if (!state) request=party?.first??{}
    else if (night && input.type==='sync') request={}
    else request={input,seq:state.seq+1,...(night?{round:state.night.round}:{})}
  }
  sending=true
  lastPoll=now
  try {
    const response=await fetch(api,{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify(request),signal:AbortSignal.timeout(3200)
    })
    if (!response.ok) {
      if (party && party.failed(response.status,(await response.json()).error)) {
        request=null
        offline=false
        if (party.joining) state=null
        return
      }
      if ([401,409].includes(response.status)) {
        request={}
        pending.length=0
      }
      throw Error('Run unavailable')
    }
    const next=await response.json()
    request=null
    offline=false
    party?.connected()
    update(next)
  } catch {
    clearInput()
    offline=true
    retryAt=performance.now()+700
    pending.length=0
    el('boot').hidden=false
    el('boot').textContent='Reconnecting to Puerto Bruma…'
  } finally {
    sending=false
    if (pending.length) poll()
  }
}

function target() {
  if (!state?.target) return null
  let [x,z]=state.target, y=ground(x,z)+.45, label='Walk to the crossing'
  if (state.objective==='install') {
    if (state.indoors) {
      ;[x,z]=stand
      y=ground(x,z)+1.55
    } else {
      x=7.39; z=.9; y=2.11
    }
    label='Walk inside and fit the lens'
  } else if (state.objective==='pickup') {
    y+=.58
    label=state.phase==='roam' && !night?'Take the lens and start the '+Math.ceil(state.remaining/1000)+'-second rescue':'Recover the lens'
  } else if (state.objective==='repair') {
    y+=1.36
    label='Go to the damaged fuse'
  }
  return {x,y,z,label}
}
function marker() {
  const node=el('marker'), goal=target()
  node.hidden=!goal || menu.open || party?.modal || !!state.joined || state.objective===state.nearby || !!state.destination && state.destination.every((v,i)=>v===state.target[i])
  if (node.hidden) return
  const [x,y]=scene.camera.project([goal.x,goal.y,goal.z])
  const px=clamp(x,30,innerWidth-30)
  let roof=innerHeight<480?78:110
  if (night && px<268) roof=Math.max(roof,el('mission').getBoundingClientRect().bottom+29)
  if (night && px>innerWidth-270 && state.partner) roof=Math.max(roof,el('companion').getBoundingClientRect().bottom+29)
  const py=clamp(y,roof,innerHeight-107)
  const edge=x!==px || y!==py
  node.classList.toggle('edge',edge)
  node.classList.toggle('cut',state.objective==='repair')
  if (edge) node.style.setProperty('--arrow',(Math.atan2(y-py,x-px)-Math.PI/4)+'rad')
  node.style.left=px+'px'; node.style.top=py+'px'
  node.setAttribute('aria-label',goal.label)
  node.title=goal.label
}
function draw(now) {
  const dt=Math.min(.09,(now-prevFrame)*.001)
  prevFrame=now
  poll()
  if (state && !offline) {
    if (held.has('KeyQ')||held.has('KeyR')) scene.camera.orbit((held.has('KeyR')?1:-1)*dt*1.72,0)
    // Extrapolate at most a single movement sample for smooth 60+ Hz display.
    // The next server view replaces it unconditionally.
    let visual=state
    if (state.speed && (walking()||state.destination||state.gripping) && running()) {
      const ms=clamp(now-received,0,39), d=ms*.00585*state.speed
      const [x,z]=slide([state.x,state.z],d*state.dx,d*state.dz)
      visual={...state,x,z,y:ground(x,z),stride:state.stride+d*Math.PI}
    }
    if (running() || state.phase==='waiting') frozenAt=0
    else if (!frozenAt) frozenAt=now
    // Keep the sea moving behind the invitation without running the
    // full 3D scene at display speed while waiting for a teammate.
    if ((!frozenAt || now-frozenAt<620) && (state.phase!=='waiting' || now-lastPaint>=80)) {
      lastPaint=now
      scene.paint({...visual,sampleAge:now-received},now)
      marker()
      crew.draw(scene)
      party?.draw(scene)
      el('needle').style.transform='rotate('+(-scene.camera.yaw)+'rad)'
    }
    el('boot').hidden=true
    sound.update({indoors:state.indoors,wave:state.wave,moving:state.speed,
      carrying:state.carrying,wood:state.wood,paused:state.phase==='paused'})
  }
  requestAnimationFrame(draw)
}

function toggleSound() {
  audio=sound.setEnabled(!audio)
  el('audio').setAttribute('aria-pressed',String(audio))
}
function pause() {
  clearInput()
  if (running()) queue('pause')
}
function go(x,y) {
  clearInput()
  const t=target()
  if (t && !state.joined && (!state.nearby || state.nearby!==state.objective)) {
    const [tx,ty]=scene.camera.project([t.x,t.y-(state.objective==='pickup'?.6:0),t.z])
    if (Math.hypot(x-tx,y-ty)<37) return queue('seek')
  }
  const p=scene.camera.hit(x,y)
  if (p) queue({type:'go',x:p[0],z:p[1]})
}

// A label can move out from under a finger mid-gesture. Capture on the
// world and resolve a tap on the original label only if it never became a
// drag or pinch. A click from the keyboard still activates the button.
const world=document.querySelector('main')
const worldButton=e=>e.target.closest('.mate,#worksite,#marker')
world.addEventListener('click',e=>{
  // Browsers can synthesize another click at the release coordinates.
  if (e.detail && worldButton(e)) e.stopPropagation()
},true)
world.oncontextmenu=e=>{if (e.target===canvas || worldButton(e)) e.preventDefault()}
world.addEventListener('wheel',e=>{
  if (!running() || (e.target!==canvas && !worldButton(e))) return
  e.preventDefault()
  scene.camera.zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.036:e.ctrlKey?.009:.0012),-.45,.45)))
},{passive:false})
function spread() {
  const [a,b]=pointers.values()
  return Math.hypot(a.x-b.x,a.y-b.y)
}
world.addEventListener('pointerdown',e=>{
  if (!running() || !scene.camera.eye) return
  const button=worldButton(e)
  if (e.target!==canvas && !button) return
  if (button) e.preventDefault()
  canvas.setPointerCapture(e.pointerId)
  const x=e.clientX,y=e.clientY
  const touch=e.pointerType==='touch'
  pointers.set(e.pointerId,{x,y,x0:x,y0:y,button,drag:e.button!==0,stick:!button && touch && x<innerWidth*.45 && y>innerHeight*.53})
  if (pointers.size>1) {
    for (const p of pointers.values()) { p.stick=false; p.drag=true }
    if (stick) { stick=null; el('stick').hidden=true; queue(movement()) }
  }
})
canvas.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId)
  if (!p || !running()) return
  const x=e.clientX,y=e.clientY, dx=x-p.x,dy=y-p.y
  const d=Math.hypot(x-p.x0,y-p.y0)
  if (!p.drag && d<6) return
  p.drag=true
  const dist=pointers.size===2?spread():0
  p.x=x; p.y=y
  if (dist>0) {
    scene.camera.zoom(dist/Math.max(1,spread()))
    return
  }
  if (p.stick) {
    const f=Math.min(1,d/43)
    stick={x:(x-p.x0)*f/(d||1),z:(y-p.y0)*f/(d||1),run:d>67}
    const pad=el('stick')
    pad.hidden=false
    pad.style.left=p.x0+'px'
    pad.style.top=p.y0+'px'
    pad.firstElementChild.style.transform='translate('+stick.x*39+'px,'+stick.z*39+'px)'
  } else scene.camera.orbit(-dx*.006,dy*.004)
})
function endPointer(e) {
  const p=pointers.get(e.pointerId)
  if (!p) return
  pointers.delete(e.pointerId)
  if (p.stick && stick) {
    stick=null
    el('stick').hidden=true
    queue(movement())
  }
  if (!p.drag && e.type==='pointerup' && running()) {
    if (p.button) p.button.click()
    else go(e.clientX,e.clientY)
  }
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=endPointer
el('marker').onclick=()=>{clearInput();queue('seek')}
el('use').onclick=()=>queue('use')
el('call').onclick=()=>queue('call')
el('audio').onclick=toggleSound
el('reset').onclick=()=>scene.camera.home()
el('pause').onclick=pause
el('resume').onclick=()=>queue('resume')
el('restart').onclick=()=>{scene.camera.home();queue('restart')}
menu.oncancel=e=>{e.preventDefault();if(state.phase==='paused')queue('resume')}
window.addEventListener('keydown',e=>{
  if (menu.open || party?.modal || !running() || e.ctrlKey || e.metaKey || e.altKey) return
  if (party && !e.repeat && ['KeyL','KeyX','KeyG'].includes(e.code)) {
    e.preventDefault()
    if (e.code==='KeyL') return party.openBook()
    if (e.code==='KeyX' && state.objective==='repair') {clearInput();queue('repair')}
    if (e.code==='KeyG') queue('pass')
    return
  }
  if (!moveKeys.includes(e.code) && !['Escape','KeyC','KeyE','KeyF','KeyQ','KeyR','Space','KeyM','Minus','Equal','NumpadAdd','NumpadSubtract'].includes(e.code)) return
  e.preventDefault()
  if (e.code==='Equal' || e.code==='NumpadAdd') return scene.camera.zoom(.89)
  if (e.code==='Minus' || e.code==='NumpadSubtract') return scene.camera.zoom(1.12)
  if (e.repeat) return
  if (e.code==='Escape') return pause()
  if (e.code==='KeyF') return scene.camera.home()
  if (e.code==='KeyM') return toggleSound()
  if (e.code==='KeyC') return crew.toggle()
  if (e.code==='Space') return queue('call')
  if (e.code==='KeyE') return state.joined || state.nearby==='work' || state.nearby==='repair'?crew.start():queue('use')
  if (moveKeys.includes(e.code)) crew.end()
  held.add(e.code)
  if (moveKeys.includes(e.code)) queue(movement())
})
window.addEventListener('keyup',e=>{
  if (e.code==='KeyE') crew.end()
  if (held.delete(e.code) && running() && moveKeys.includes(e.code)) queue(movement())
})
window.addEventListener('blur',()=>{
  const moving=walking()
  crew.end()
  clearInput()
  if (moving && running()) queue(movement())
})
window.addEventListener('resize',()=>{frozenAt=0})
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) return
  if (night && running() && state.partner?.online) {clearInput();queue('idle')}
  else if (state?.phase==='playing' || state?.joined || (night && running())) pause()
  else if (running() && (walking() || state.destination)) {clearInput();queue(movement())}
})
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  pause()
  el('boot').textContent='Restoring harbor graphics…'
  el('boot').hidden=false
})
canvas.addEventListener('webglcontextrestored',()=>location.reload())

try {
  scene=await makeScene(canvas)
  requestAnimationFrame(draw)
} catch (error) {
  console.error(error)
  if (el('arrival').open) el('arrival').close()
  el('boot').textContent=error.message.startsWith('WebGL') ? error.message : 'Couldn’t load the 3D harbor. Reload to try again.'
  el('boot').hidden=false
  if (guest) el('boot').append(' Try a browser with WebGL 2 enabled.')
  const link=document.createElement('a')
  link.href='/crossing'
  link.textContent='Play the painted edition'
  if (!guest) el('boot').append(link)
}
