import { works, workSpot, high, ground, distance } from './terrain.js'

const el=id=>document.getElementById(id)
const colors=['#86f3d9','#9dcaff','#ffabc6','#ff917d']
const benefits=[
  'Keep waves off the road.',
  'Extend Mara’s beam to 10 seconds.',
  'Buy 20 extra seconds for the rescue.'
]
const verbs=['Raising the gate','Charging the relay','Towing the boat']
const news={
  gate:'Inés · Gate’s up. The road is safe.',
  relay:'Nico · Relay online. Mara can track you for 10 seconds.',
  flag:'Luz · The trawler saw our flag. We have 20 extra seconds.',
  helped:'Inés · Got the lens back. Keep going!'
}
const button=el('join'), handle=el('work'), pin=el('worksite')
const text=(node,value)=>{ if (node.textContent!==value) node.textContent=value }

export function deckhands(queue,clearInput) {
  let state,holding=false
  const labels=[...works.map(w=>w.mate),'Mara',''].map((name,i)=>{
    const tag=document.createElement('button')
    tag.className='mate'
    tag.style.setProperty('--mate',colors[i]||'#e3c2ff')
    const span=document.createElement('span')
    span.textContent=name
    tag.append(span)
    tag.hidden=true
    tag.disabled=true
    if (i<works.length) {
      tag.title='Join '+name+' · '+works[i].name
      tag.onclick=()=>join(works[i].id)
    }
    el('crew').append(tag)
    return tag
  })
  function join(job) {
    if (!job || state?.phase!=='roam') return
    clearInput()
    queue({type:'join',job})
  }
  function toggle() {
    if (!state?.suggestion) return
    if (state.joined) {
      clearInput()
      queue('leave')
    } else join(state.suggestion)
  }
  button.onclick=toggle
  pin.onclick=()=>join(state.suggestion)
  function start() {
    if ((!state?.joined && !canWork()) || holding) return
    clearInput()
    holding=true
    if (canWork()) queue('work')
  }
  function canWork() {return state?.nearby==='work' || state?.nearby==='repair'}
  function end() {
    if (!holding) return
    holding=false
    queue('release')
  }
  handle.oncontextmenu=e=>e.preventDefault()
  handle.onpointerdown=e=>{
    if (!e.isPrimary || e.button!==0) return
    e.preventDefault()
    handle.setPointerCapture(e.pointerId)
    start()
  }
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=end
  handle.onkeydown=e=>{
    if (e.code==='Enter' || e.code==='Space') {e.preventDefault(); e.stopPropagation(); start()}
  }
  handle.onkeyup=e=>{ if (e.code==='Enter' || e.code==='Space') end() }
  handle.onblur=end

  function update(next) {
    state=next
    const site=works.find(w=>w.id===state.suggestion)
    const i=works.indexOf(site)
    const partner=state.crew[i]
    const joined=state.joined
    if (!joined && !canWork()) holding=false
    const resetting=state.nearby==='repair'
    button.hidden=!site || (resetting && !joined)
    if (next.partner?.online) {
      const human=labels[4]
      text(human.firstChild,next.partner.name)
      human.style.setProperty('--mate',next.host?'#e1c4ff':'#ffd18d')
      human.classList.add('paired')
    }
    for (const [j,b] of state.crew.entries()) {
      labels[j].disabled=state.phase!=='roam' || b.progress===1 || !!joined || b.job===state.partner?.job
      labels[j].classList.toggle('paired',b.job===joined)
    }
    handle.hidden=!canWork()
    handle.classList.toggle('repair',resetting)
    if (resetting) {
      text(handle.querySelector('b'),holding?'Resetting fuse':'Hold to reset fuse')
      handle.setAttribute('aria-label','Hold to reset fuse')
      handle.classList.toggle('holding',holding)
      handle.querySelector('i').style.transform='scaleX('+state.night.progress+')'
    }
    if (state.phase==='paused') {
      text(el('repairs'),state.crew.map((b,j)=>(b.progress===1?'✓ ':'')+
        ['Floodgate protects the road','North relay extends Mara’s beam','Signal boat adds 20 seconds'][j]).join(' · '))
    }
    if (site) {
      button.style.setProperty('--mate',colors[i])
      text(button.querySelector('b'),(joined?'Leave ':'Join ')+site.mate)
      text(button.querySelector('span'),site.name)
      button.title=benefits[i]+' [C]'
      pin.title='Join '+site.mate+' · '+site.name
      pin.setAttribute('aria-label',pin.title)
      pin.style.setProperty('--mate',colors[i])
      if (!handle.hidden && !resetting) {
        const working=partner.activity==='turn' || partner.activity==='haul'
        const action=i===2?'tow':'turn'
        const caption=working ? (i===2 && partner.progress>=.84 ? 'Hoisting the flag' : verbs[i])
          : holding ? (i===2?'Holding the line':'Holding the wheel') : 'Hold to '+action
        text(handle.querySelector('b'),caption)
        handle.setAttribute('aria-label','Hold to '+action+' with '+site.mate)
        handle.classList.toggle('holding',holding)
        handle.querySelector('i').style.transform='scaleX('+partner.progress+')'
      }
    }
    if (news[state.event]) return state.restored && state.event!=='helped' ?
      'Job complete · '+works.find(w=>w.id===state.event).name : news[state.event]
    if (!site || !joined) return ''
    const by=site.mate+' · '
    if (!partner.prepared) {
      if (partner.activity==='fit') return by+'Fitting the '+site.part+' now.'
      return by+(partner.cargo?'Bringing the ':'Getting the ')+site.part+(i===2?'. Take the bow line.':'. Take the other wheel.')
    }
    if (partner.activity==='return') return by+'On my way to the '+site.name.toLowerCase()+'.'
    if (!state.inPosition) return by+'Meet me at the '+site.name.toLowerCase()+'.'
    if (partner.activity==='haul') return by+(partner.progress>=.84?'Make fast! Flag going up.':'Keep the line tight!')
    if (partner.activity==='turn') return by+(i===1?'The relay is charging. Keep going!':'Together. Keep turning!')
    return by+(state.restored?(i===2?'Take the bow line.':'Take the other wheel.'):benefits[i])
  }

  // Anchor names to the interpolated heads. Never cover the runner, a
  // second name, the HUD or an action marker with a moving click target.
  function draw(scene) {
    const {camera,crew,partner}=scene
    const width=innerWidth,height=innerHeight
    const playing=state.phase==='roam' || state.phase==='playing'
    const occupied=[]
    const hero=camera.project([state.x,state.y+1.55,state.z])
    function place(node,point,w,priority=false) {
      const [x,y,d]=camera.project(point)
      const collision=occupied.some(([u,v])=>Math.abs(u-x)<65 && Math.abs(v-y)<34)
      const blocked=x<w/2 || x>width-w/2 || y<27 || y>height-76 ||
        (x<246 && y<(height<490?103:153)+(state.objective==='repair'?43:0)) || (x>width-235 && y<(state.partner?154:102)) ||
        (Math.abs(hero[0]-x)<48 && y>hero[1]-24 && y<hero[1]+106)
      if (!playing || blocked || d<.5 || (collision && !priority)) { node.hidden=true; return }
      occupied.push([x,y])
      node.hidden=false
      node.style.transform='translate3d('+(x-w/2).toFixed(1)+'px,'+(y-22).toFixed(1)+'px,0)'
    }
    const job=works.find(s=>s.id===state.suggestion)
    if (job && !state.joined && !state.indoors) {
      const [x,z]=job.id==='flag'?workSpot(job,-1,crew[2].progress):[job.x,job.z]
      if (distance([x,z],[state.x,state.z])<8.5) place(pin,[x,ground(x,z)+1.85,z],44,true)
      else pin.hidden=true
    } else pin.hidden=true
    const mara={x:6.01,y:high,z:-.65,visible:true,label:true}
    for (const [i,node] of labels.entries()) {
      const actor=i===4?partner:crew[i]||mara
      if (!actor?.visible || !actor.label || (state.indoors && i!==4) ||
          Math.hypot(actor.x-state.x,actor.z-state.z)>10) { node.hidden=true; continue }
      const width=i===4?Math.max(76,state.partner.name.length*9+29):76
      if (i===4) node.style.width=width+'px'
      place(node,[actor.x,actor.y+(i===1?2.23:2.08),actor.z],width)
    }
  }
  return {update,draw,toggle,start,end,reset(){ holding=false },get holding(){ return holding && canWork() }}
}
