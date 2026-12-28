import {chartPoint} from './display.js'
import {clamp,distance} from '../harbor/terrain.js'
import {floor,sight} from './chart.js'

const el=id=>document.getElementById(id)
const keys={KeyE:'use',KeyF:'shoot',KeyQ:'cuff',KeyC:'order',KeyX:'push',KeyR:'carry',KeyT:'throw',
  KeyG:'drop',KeyB:'build',KeyV:'call',KeyL:'collect',Space:'dodge',KeyZ:'home',KeyJ:'attack'}
const directions=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ShiftLeft']
export function controls({scene,state,send,menu}) {
  const held=new Set(),pointers=new Map(),stick=el('stick'),canvas=el('waterfront')
  let pad=null,cursor=null,shot=0,slot=0,walking=false,melee=false,lastWalk=0,moved=false
  let aiming=null,drag=null,ignoreClick=0
  const trail=el('aim'),trigger=el('rounds')
  const down=(i,j)=>Number(held.has(i)||held.has(j))
  const playing=()=>state()?.phase==='playing'&&!state().out&&el('overlay').hidden
  function select(index) {slot=index}
  function steering() {
    const x=pad?.x??down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
    const z=pad?.z??down('KeyS','ArrowDown')-down('KeyW','ArrowUp')
    const m=Math.max(1,Math.hypot(x,z))
    const dir=scene().camera.movement(x/m,z/m)
    return {type:'move',dir,run:!!(down('ShiftLeft','ShiftRight')||pad?.run)}
  }
  function stopPad() {
    pad=null
    stick.querySelector('span').style.transform=''
    stick.classList.remove('running')
  }
  function clear() {
    aiming=drag=null;trail.hidden=true
    held.clear();pointers.clear();stopPad();melee=false;cursor=null
    if(walking&&state()?.phase==='playing'&&!state().out)send({type:'move',dir:[0,0],run:false})
    walking=false
  }
  function plane(x,y,height) {
    const c=scene().camera
    const u=(2*x/c.width-1)/c.fx,v=(1-2*y/c.height)/c.fy
    const ray=c.right.map((n,i)=>n*u+v*c.up[i]-c.back[i])
    if(ray[1]>=-.001)return null
    const k=(height-c.eye[1])/ray[1]
    return [c.eye[0]+k*ray[0],c.eye[2]+k*ray[2]]
  }
  function target(x,y) {
    const s=state(),c=scene().camera
    const pos=s.zone==='quay'?c.hit(x,y):plane(x,y,.38)
    if(pos&&pos.every(n=>Math.abs(n)<24))go(pos)
  }
  function go(pos) {
    menu(null)
    send({type:'go',pos,run:!!down('ShiftLeft','ShiftRight')})
  }
  function aim() {
    if(drag?.dir)return drag.dir
    if(!cursor)return
    const s=state()
    const pos=plane(...cursor,s.y+.75)
    if(!pos)return
    const a=pos[0]-s.x,b=pos[1]-s.z,len=Math.hypot(a,b)
    return len<.15?undefined:[a/len,b/len]
  }
  // Only draw the path from what this seat can see. The server simulates
  // the projectile against moving bodies, walls and the actual inventory.
  function trace() {
    const s=state(),c=scene().camera
    const near=s.dogs.toSorted((a,b)=>distance([s.x,s.z],a.pos)-distance([s.x,s.z],b.pos))[0]
    const dir=aim()||(near?[near.pos[0]-s.x,near.pos[1]-s.z]:[s.dx,s.dz])
    const mag=Math.hypot(...dir)||1,item=aiming==='throw',length=item?6:11.5
    const ctx=trail.getContext('2d')
    if(trail.width!==innerWidth||trail.height!==innerHeight){trail.width=innerWidth;trail.height=innerHeight}
    ctx.clearRect(0,0,innerWidth,innerHeight)
    ctx.lineWidth=2;ctx.strokeStyle=item?'#aaf4ee':'#ffc36b'
    ctx.shadowColor='#18232f';ctx.shadowBlur=5
    ctx.setLineDash([6,5]);ctx.beginPath()
    let last=[s.x,s.z],end
    for(let i=0;i<=52;i++) {
      const k=i/52,p=[s.x+dir[0]/mag*length*k,s.z+dir[1]/mag*length*k]
      if(i&&!sight(s.zone,last,p))break
      const h=item?1.02+.89*Math.sin(k*Math.PI)-.83*k:1.13-.66*k
      const [x,y,z]=c.project([p[0],floor(s.zone,...p)+h,p[1]])
      if(z<=0)break
      ctx.lineTo(x,y);last=p;end=[x,y]
    }
    ctx.stroke();ctx.setLineDash([])
    if(end){ctx.beginPath();ctx.arc(...end,8,0,Math.PI*2);ctx.stroke()}
    trail.hidden=false
  }
  function release() {
    if(aiming&&playing())act(aiming)
    aiming=drag=null;trail.hidden=true
  }
  function exchange(slot) {
    const offer=state()?.swap
    if(!offer||el('exchange').hidden||state().bag[slot]===offer.item)return
    menu(null)
    send({type:'swap',slot,offer:offer.id})
  }
  function act(type,automatic=false) {
    if(!scene()||state()?.phase!=='playing'||state().out)return
    if(!el('overlay').hidden)menu(null)
    if(type==='home'){scene().camera.home();return}
    if(type==='use'&&state().down)type='call'
    if(state().swap&&(type==='collect'||type==='use'&&state().swap.primary))return menu('exchange')
    const body={type}
    if(type==='build')body.expected=state().build
    if(type==='use'||type==='collect'){
      if(state().work!=null)return send({type:'stop'})
      body.expected=(type==='collect'&&state().collect)||state().action||''
    }
    if(['throw','drop','item'].includes(type))body.slot=slot
    if(type==='dodge')body.dir=steering().dir
    if(['push','shoot','throw','attack'].includes(type)&&!automatic&&(cursor||drag?.dir)){
      const direction=aim()
      if(direction)body.dir=direction
    }
    if(type==='attack')shot=performance.now()+509
    send(body)
  }
  function poll(now) {
    if(!playing())return
    if(aiming)trace()
    if(melee&&now>shot)act('attack')
    const input=steering()
    const move=Math.hypot(...input.dir)>.01
    if(move&&(now-lastWalk>=109||!walking||moved)||!move&&walking) {
      walking=move;lastWalk=now;send(input);moved=false
    }
  }
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,textarea'))return
    if(e.code==='Escape'){menu(el('overlay').hidden?'help':null);return}
    if(e.code==='KeyH'){menu(el('help').hidden?'help':null);return}
    if(state()?.phase!=='playing'||state().out)return
    if(!el('exchange').hidden&&/^Digit[123]$/.test(e.code)) {
      e.preventDefault()
      if(!e.repeat)exchange(Number(e.code.slice(-1))-1)
      return
    }
    if(e.code==='Tab'||e.code==='KeyM') {
      e.preventDefault()
      if(!e.repeat)menu(el('overlay').hidden?(e.code==='Tab'?'actions':'chart'):null)
      return
    }
    if(!playing())return
    if(directions.includes(e.code)){
      e.preventDefault()
      if(!e.repeat){held.add(e.code);moved=true;poll(performance.now())}
      return
    }
    if(e.repeat)return
    if(e.code==='KeyF'||e.code==='KeyT') {
      e.preventDefault();aiming=keys[e.code];return
    }
    if(/^Digit[123]$/.test(e.code)){select(Number(e.code.slice(-1))-1);act('item')}
    else if(keys[e.code]){e.preventDefault();act(keys[e.code],e.code==='KeyJ')}
  })
  window.addEventListener('keyup',e=>{
    if(aiming&&aiming===keys[e.code])release()
    if(held.delete(e.code)){moved=true;poll(performance.now())}
  })
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
  document.addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(!button)return
    const {open,act:kind,pick,slot:index,route,note,swap,signal}=button.dataset
    if(open)menu(open)
    else if(swap!=null)exchange(Number(swap))
    else if(signal)send({type:'signal',key:signal})
    else if(note!=null)send({type:'flag',note:Number(note)})
    else if(kind&&!(button===trigger&&performance.now()<ignoreClick))act(kind,true)
    else if(pick!=null)select(Number(pick))
    else if(index!=null){select(Number(index));act('item')}
    else if(route)go(route.split(',').map(Number))
  })
  trigger.addEventListener('pointerdown',e=>{
    if(!playing()||e.pointerType==='mouse')return
    e.preventDefault();trigger.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};aiming='shoot';cursor=null
  })
  trigger.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const x=e.clientX-drag.x,z=e.clientY-drag.y,len=Math.hypot(x,z)
    drag.dir=len>12?scene().camera.movement(x/len,z/len):null
  })
  trigger.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return
    ignoreClick=performance.now()+490;release()
  })
  trigger.addEventListener('pointercancel',()=>{aiming=drag=null;trail.hidden=true})
  el('plot').addEventListener('click',e=>{
    const r=e.currentTarget.getBoundingClientRect()
    go(chartPoint(state(),(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height))
  })
  function updatePad(e) {
    if(e.pointerId!==pad?.id)return
    const r=stick.getBoundingClientRect()
    const x=(e.clientX-r.left-r.width/2)/(r.width*.34),y=(e.clientY-r.top-r.height/2)/(r.width*.34)
    const len=Math.hypot(x,y),k=len<.16?0:1/Math.max(1,len)
    pad.x=x*k;pad.z=y*k;pad.run=len>.94
    stick.querySelector('span').style.transform='translate('+pad.x*33+'px,'+pad.z*33+'px)'
    stick.classList.toggle('running',pad.run)
    poll(performance.now())
  }
  stick.addEventListener('pointerdown',e=>{
    e.preventDefault();stick.setPointerCapture(e.pointerId)
    pad={id:e.pointerId,x:0,z:0};updatePad(e)
  })
  stick.addEventListener('pointermove',updatePad)
  stick.addEventListener('lostpointercapture',e=>{if(pad?.id===e.pointerId){stopPad();poll(performance.now())}})
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(playing())scene().camera.zoom(Math.exp(clamp(e.deltaY,-122,122)*.00128))
  },{passive:false})
  canvas.addEventListener('pointerdown',e=>{
    if(!playing())return
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    const x=e.clientX,y=e.clientY
    if(e.pointerType==='mouse'&&e.button===0) {
      cursor=[x,y];melee=true;act('attack');return
    }
    pointers.set(e.pointerId,{x,y,a:x,b:y,drag:false})
    if(pointers.size>1)for(const p of pointers.values())p.drag=true
  })
  canvas.addEventListener('pointermove',e=>{
    if(!playing())return
    if(e.pointerType==='mouse')cursor=[e.clientX,e.clientY]
    const p=pointers.get(e.pointerId)
    if(!p)return
    const other=[...pointers.values()].find(x=>x!==p)
    const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y
    if(other) {
      const by=Math.hypot(p.x-other.x,p.y-other.y)/Math.max(1,Math.hypot(x-other.x,y-other.y))
      scene().camera.zoom(clamp(by,.84,1.18))
    }else if(p.drag||Math.hypot(x-p.a,y-p.b)>5) {
      p.drag=true;scene().camera.orbit(-dx*.0066,dy*.0045)
    }
    p.x=x;p.y=y
  })
  canvas.addEventListener('pointerup',e=>{
    const p=pointers.get(e.pointerId)
    if(p&&!p.drag&&playing())target(e.clientX,e.clientY)
    pointers.delete(e.pointerId);melee=false
  })
  canvas.addEventListener('lostpointercapture',e=>{pointers.delete(e.pointerId);melee=false})
  return {clear,poll,slot:()=>slot,limit:()=>{if(slot>=state().bag.length)slot=Math.max(0,state().bag.length-1)}}
}
