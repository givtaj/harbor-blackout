import {makeScene} from '../harbor/renderer.js'
import {paintCode} from '../harbor/invite.js'
import {createSound} from '../crossing/sound.js'
import {region,ground} from '../harbor/terrain.js'
import {floor,step,bridges,capacity,paint} from './chart.js'
import {scenery} from './scenery.js'
import {controls} from './controls.js'
import {draw,icon,text,node,outcome,openChart,showSwap} from './display.js'

const el=id=>document.getElementById(id)
const solo=document.body.hasAttribute('data-solo')
const version=document.body.dataset.release
const local=['127.0.0.1','localhost'].includes(location.hostname)
const internet=document.body.dataset.internet==='true'
let invitation=solo?'':internet?(sessionStorage.getItem('bruma.boarding')||''):location.hash.slice(1).toUpperCase()
const guest=!solo&&(Boolean(invitation)||!local)
const activeKey='bruma.ferry.active'
const seat=code=>'bruma.ferry.'+(code?'guest.'+code:'host')
function identity(key) {
  let token=sessionStorage.getItem(key)
  if(!token) {
    // LAN HTTP supports cryptographic random bytes but not always randomUUID.
    const bytes=crypto.getRandomValues(new Uint8Array(16))
    bytes[6]=bytes[6]&15|64;bytes[8]=bytes[8]&63|128
    token=Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('')
    sessionStorage.setItem(key,token)
  }
  return token
}
const previous=guest&&internet?(!invitation&&sessionStorage.getItem(activeKey)):invitation&&sessionStorage.getItem(seat(invitation))
let token=solo?null:guest?previous:identity(seat())
let state,scene,received=0,lastPaint=0,lastPoll=0,next=0,busy=false,connecting=false,noticeTimer,link=''
let soundOn=false
let unavailable=false
const sound=createSound(),heard=new Set()
const pending=[]
const canvas=el('waterfront')
const join=el('join')
const control=controls({scene:()=>scene,state:()=>state,send,menu})
for(const i of document.querySelectorAll('i[data-icon]'))icon(i.dataset.icon,i)
function toast(msg,ms=3800) {
  clearTimeout(noticeTimer)
  text('network',msg);el('network').hidden=!msg
  if(msg&&ms)noticeTimer=setTimeout(()=>{el('network').hidden=true},ms)
}
function menu(id) {
  if(id==='journal'&&!state?.verdict)return
  if((id==='actions'||id==='chart')&&(state?.phase!=='playing'||state.out))return
  if(id)control.clear()
  for(const name of ['actions','help','chart','journal','exchange'])el(name).hidden=id!==name
  el('overlay').hidden=!id
  if(id==='chart')openChart(state)
  if(id==='exchange')showSwap(state)
  if(id)el(id).scrollTop=0
}
el('findNotes').onclick=()=>el('notebook').scrollIntoView({block:'start'})
for(const button of document.querySelectorAll('[data-close]'))button.onclick=()=>menu(null)
el('guide').onclick=()=>menu('help')
el('back').onclick=()=>menu(null)
el('overlay').onclick=e=>{if(e.target===e.currentTarget)menu(null)}
el('sound').onclick=()=>{
  const enable=!soundOn
  soundOn=sound.setEnabled(enable)
  el('sound').setAttribute('aria-pressed',String(soundOn))
  icon(soundOn?'sound':'mute',el('sound').querySelector('i'))
  if(soundOn)sound.cue('call')
  else if(enable)toast('Audio is unavailable in this browser.')
}
function send(input) {
  if(!state)return
  if(input.type==='move'&&pending.at(-1)?.type==='move')pending.pop()
  if(pending.length>=12)return
  pending.push(input)
  request()
}
el('start').onclick=()=>{el('name').blur();send({type:'start'})}
el('again').onclick=()=>send({type:'reset'})
el('reset').onclick=()=>{
  if(el('reset').dataset.confirm==='yes') {
    menu(null);send({type:'reset'});el('reset').dataset.confirm=''
  }else{
    el('reset').dataset.confirm='yes'
    text('reset',solo?'Confirm end of run':'Confirm end for everyone')
    setTimeout(()=>{text('reset','Abandon run and return to lobby');el('reset').dataset.confirm=''},4000)
  }
}
el('spectate').onclick=()=>send({type:'spectate'})
let change,rosterKey=''
function manage(person){
  change=person?{type:'remove',guest:person.id,name:person.name}:{type:'invite'}
  text('question',person?'Remove '+person.name+' and replace the invite?':'Replace the invite? Anyone waiting to join will need the new one.')
  text('confirmChange',person?'Remove':'Replace')
  el('management').hidden=false
  el('management').scrollIntoView({block:'nearest'})
}
el('renew').onclick=()=>manage()
el('cancelChange').onclick=()=>{change=null;el('management').hidden=true}
el('confirmChange').onclick=()=>{
  if(change)send(change)
  el('cancelChange').click()
}
el('replace').onclick=()=>{
  const p=state.teammates.find(m=>!m.online)
  if(p)send({type:'remove',guest:p.id,name:p.name})
}
el('name').onchange=e=>{
  const name=e.target.value.trim()
  if(name&&name!==state.name)send({type:'name',name})
  else e.target.value=state.name
}
el('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(link);toast('Invite copied',1600)}
  catch{
    const manual=el('manualLink')
    manual.hidden=false;manual.value=link;manual.select()
    toast('Select and copy the invite below.',2800)
  }
}
function joinScreen(expired=false) {
  if(expired&&internet) {
    sessionStorage.removeItem(activeKey)
    sessionStorage.removeItem('bruma.boarding')
    sessionStorage.removeItem(seat('pending'))
    invitation=''
  }
  token=null;state=null;connecting=false;retry=null;pending.length=0
  menu(null)
  document.body.classList.add('landing');document.body.classList.remove('ended')
  el('play').hidden=true;el('outcome').hidden=true;el('labels').replaceChildren()
  join.elements.code.value=internet?'':invitation
  join.elements.code.disabled=internet
  el('codeField').hidden=internet
  el('welcome').hidden=!internet
  if(internet&&!invitation)text('welcome','This seat is no longer available. Ask the host for a new invite.')
  el('lobby').hidden=true;join.hidden=false;el('intro').hidden=false
  join.querySelector('button').disabled=internet&&!invitation
}
join.onsubmit=e=>{
  e.preventDefault()
  const code=internet?invitation:join.elements.code.value.trim().toUpperCase()
  if(!internet&&!/^[A-HJ-NP-Z2-9]{7}$/.test(code))return toast('Check the seven characters on the host’s screen.')
  token=identity(internet?seat('pending'):seat(code))
  connecting=true;join.querySelector('button').disabled=true
  request({join:code,name:join.elements.guest.value.trim()})
}
function lobby(s) {
  if(solo)return
  const name=el('name')
  if(document.activeElement!==name&&!pending.some(x=>x.type==='name')&&name.value!==s.name)name.value=s.name
  const mates=s.teammates
  const key=JSON.stringify([s.id,s.round,mates.map(p=>[p.id,p.name,p.online])])
  if(key!==rosterKey){
    rosterKey=key
    el('cancelChange').click()
    el('nameLabel').style.setProperty('--dot',paint[s.id])
    text('crewCount','Crew · '+(mates.length+1)+' / '+capacity)
    const rows=mates.map((p,i)=>{
      const row=node('div',''),name=node('strong',p.name)
      if(!i)name.id='guestName'
      row.className='member'
      row.style.setProperty('--dot',p.online?paint[p.id]:'#97a9ad')
      row.append(name)
      if(!p.online||p.id===0)row.append(node('span',p.online?'Host':'Offline'))
      if(s.host) {
        const remove=icon('close',node('button',''))
        remove.title='Remove '+p.name
        remove.setAttribute('aria-label',remove.title)
        remove.onclick=()=>manage(p)
        row.append(remove)
      }
      return row
    })
    el('roster').replaceChildren(...(rows.length?rows:[node('p','3 open seats')]))
    el('replace').hidden=!(s.host&&mates.some(m=>!m.online))
  }
  const skipper=mates.find(p=>p.id===0)
  if(!s.host)text('waiting',skipper?.online?'You’re in. Waiting for '+skipper.name+' to start.':'Waiting for the host to reconnect.')
  el('publishing').hidden=!s.host||!s.linkStatus
  if(s.linkStatus)text('publishing',s.linkStatus)
  el('invitation').hidden=!s.invite
  if(s.invite) {
    const {base,code}=s.invite,url=base+'#'+code
    if(link!==url){
      const sameDevice=['127.0.0.1','localhost'].includes(new URL(base).hostname)
      link=url
      el('manualLink').hidden=true;el('manualLink').value=''
      el('renew').hidden=!internet
      el('invitation').classList.toggle('internet',internet)
      text('code',internet?'Copy invite link':code)
      text('networkType',internet?'Private internet room':sameDevice?'Copy invite for another window':'Scan on the same Wi-Fi')
      el('qr').hidden=sameDevice||link.length>106
      el('invitation').classList.toggle('local',sameDevice)
      text('address',internet?'Share only with your crew.':sameDevice?(document.body.dataset.desktop==='true'?
        'For another device, choose Wi-Fi or Internet in the Mac app.':'To play online, use “npm run internet”.'):base.replace('http://',''))
      if(!el('qr').hidden)paintCode(el('qr'),link)
    }
  }else link=''
  el('start').hidden=!s.host
  el('waiting').hidden=s.host
  const label=mates.some(p=>p.online)?'Start together':'Start solo'
  if(el('start').dataset.label!==label) {
    el('start').replaceChildren(label,icon('arrow'))
    el('start').dataset.label=label
  }
}
function accept(next) {
  const old=state
  state=next;received=performance.now()
  if(!el('exchange').hidden&&state.swap?.id!==old?.swap?.id)menu(null)
  if(old?.phase!==state.phase||old.round!==state.round) {
    menu(null);control.clear();pending.length=0
    const waiting=state.phase==='waiting',end=!!state.verdict
    document.body.classList.toggle('landing',waiting)
    document.body.classList.toggle('ended',end)
    el('intro').hidden=!waiting;el('lobby').hidden=!waiting;join.hidden=true
    el('play').hidden=state.phase!=='playing'
    el('reset').hidden=!(state.host&&state.phase==='playing')
    el('outcome').hidden=!end
    el('labels').replaceChildren()
    if(end){outcome(state);sound.cue(state.verdict.escaped.includes(state.name)?'win':'loss')}
    if(waiting) {
      heard.clear()
      for(const id of ['reason','ending','verdict','recap','truth','calls','timeline','reports','sightings'])el(id).replaceChildren()
    }
    if(!end)scene?.camera.home()
  }
  if(!!state.out!==!!old?.out) {
    if(state.out){control.clear();menu(null)}
    el('play').classList.toggle('watching',state.out)
    for(const id of ['mission','map','log'])el(id).disabled=state.out
  }
  el('spectate').hidden=!(state.phase==='playing'&&state.spectating&&state.teammates.filter(p=>p.online&&!p.out).length>1)
  if(state.phase==='waiting')lobby(state)
  else if(state.host&&old?.linkStatus!==state.linkStatus&&state.phase==='playing')
    toast(state.linkStatus||'Your private link is back online.',4200)
  control.limit()
  for(const e of state.effects) {
    if(heard.has(e.id))continue
    heard.add(e.id)
    const cue={swing:'swish',growl:'snarl',snarl:'snarl',bell:'signal',thunder:'thunder',loot:'pickup',
      cut:'snap',build:'snap',splash:'hit',scatter:'hit',recover:'pickup',shot:'blast',door:'door',impact:'hit',
      hit:'impact',rope:'swish',dash:'swish',breaker:'breaker'}[e.kind]
    if(cue)sound.cue(cue)
  }
}
let retry=null
let simulation
// Only one request can be in flight, including while the worker starts.
// The static site never issues a network request for a seat or a command.
async function exchange(body) {
  if(solo) {
    simulation??=new Worker(new URL('./solo.js',import.meta.url),{type:'module'})
    return new Promise((resolve,reject)=>{
      simulation.onmessage=e=>resolve(e.data)
      simulation.onerror=simulation.onmessageerror=reject
      simulation.postMessage(body)
    })
  }
  const response=await fetch('/api/ferry',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify(body),signal:AbortSignal.timeout(5500)})
  return {status:response.status,data:await response.json()}
}
async function request(initial=null) {
  if(unavailable||(!solo&&!token)||busy||(!initial&&performance.now()<next))return
  const body=initial||retry||(pending.length&&state?{seq:state.seq+1,round:state.round,input:pending.shift()}:{})
  retry=null;busy=true;lastPoll=performance.now()
  try {
    const {status,data}=await exchange(body)
    if(status>=400) {
      if(guest&&(body.join||status===401))joinScreen(status===401||status===404)
      if(status===409||status===401)pending.length=0
      if(status===429)next=performance.now()+1200
      if(body.input?.type==='name')pending.length=0
      toast(data.error);return
    }
    if(body.join){
      if(internet){
        sessionStorage.setItem(activeKey,token)
        sessionStorage.removeItem(seat('pending'))
        sessionStorage.removeItem('bruma.boarding')
      }else history.replaceState(null,'','#'+body.join)
    }
    connecting=false
    accept(data)
  }catch(error) {
    if(solo){
      console.error(error)
      recover('Solo game interrupted','Reload to start a new run. If it still won’t start, try a recent browser with Web Workers enabled.')
      return
    }
    if(error instanceof TypeError&&error.message!=='Failed to fetch'&&!/network|fetch|load failed/i.test(error.message)){
      console.error(error);toast(error.message);return
    }
    retry=body;next=performance.now()+840
    toast('Lost contact with the harbor. Reconnecting…',2800)
  }finally{
    busy=false
    if(pending.length&&performance.now()>=next)queueMicrotask(()=>request())
  }
}
// A guest sees the same weather-painted shoreline before claiming a seat.
// It uses no room state or multiplayer credentials.
const vista={x:4.92,z:1.02,y:ground(4.92,1.02),zone:'quay',phase:'waiting',dx:-1,dz:0,area:'Keeper’s quay',
  speed:0,stride:0,wave:0,timeToWave:8100,beam:[-3,1],teammates:[],crew:Array.from({length:5},()=>({hidden:true})),
  visibility:15,level:0,loot:[],dogs:[],broken:[],traps:[],marks:[],locked:[],effects:[],shots:[],health:100,pain:0}
function frame(now) {
  if(unavailable)return
  control.poll(now)
  let s=state||vista
  if(s.spectating){
    const target=s.teammates.find(p=>p.id===s.watchingId)
    s={...s,...target,teammates:s.teammates.filter(p=>p!==target),watching:true}
  }
  const playing=s.phase==='playing'
  const sailing=s.phase==='won'&&s.zone==='ship'&&!scene.player.boat?.finished
  if(playing||sailing||now-lastPaint>41) {
    const age=clampAge(now-received)
    const view={...s,sampleAge:age}
    if(!playing&&!s.verdict) {
      view.beam=[-4.9,1.88*Math.sin(now/5300)]
      view.wave=Math.max(0,Math.sin(now*.001))*.42
    }
    // Render one short fraction of the server-confirmed stride between
    // packets. Collision, attacks and rewards are resolved on the host.
    if(playing&&s.speed&&!s.down&&age>0) {
      const stepSize=age*.00585*s.speed
      const bars=s.broken.map(i=>[...bridges[i].pos,bridges[i].radius])
      const [x,z]=step(s.zone,[s.x,s.z],s.dx*stepSize,s.dz*stepSize,bars)
      view.x=x;view.z=z;view.y=floor(s.zone,x,z)
      view.stride+=Math.hypot(x-s.x,z-s.z)*2*Math.PI/(s.speed*5.85>4?2.45:1.88)
    }
    scene.paint(view,now)
    if(playing)draw(s,scene,now,control.slot())
    if(soundOn)sound.update({moving:playing?s.speed:0,wave:s.wave,indoors:s.indoors,wood:s.zone!=='quay'||region(s.x,s.z)[1]==='wood'})
    lastPaint=now
  }
  requestAnimationFrame(frame)
}
// Bridge typical guest latency using only the last confirmed direction.
// Even at a sprint, never predict further than one short step.
function clampAge(n){return Math.max(0,Math.min(internet&&guest?140:65,n))}
async function init() {
  if(guest||version)el('homeLink').removeAttribute('href')
  if(version){text('edition','v'+version);el('edition').hidden=false}
  if(solo) {
    el('hostGuide').hidden=false
    text('flagTip','Pick a name to flag a suspect. Pick it again to take it back.')
  }
  if(guest&&!token)joinScreen()
  ;[scene]=await Promise.all([makeScene(canvas,scenery),solo||token?request():null])
  if(unavailable)return
  el('loading').hidden=true
  requestAnimationFrame(frame)
  setInterval(()=>{
    if(!unavailable&&(solo||token)&&performance.now()-lastPoll>(state?.phase==='playing'?39:550))request()
  },13)
}
function recover(title,message) {
  unavailable=true
  simulation?.terminate()
  control.clear()
  sound.setEnabled(false)
  el('loading').hidden=true;el('recovery').hidden=false
  text('retryTitle',title);text('retryMessage',message)
}
el('reload').onclick=()=>location.reload()
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  recover('Display interrupted',solo?'Reload this tab to start a new solo run.':'Reload this tab to rejoin your crew. The storm clock keeps running.')
})
init().catch(error=>{
  console.error(error)
  recover('The harbor needs WebGL 2','Check that graphics acceleration is enabled, then reload. If it still won’t start, try a recent Chrome browser.')
})
