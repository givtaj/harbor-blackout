import {surfaces,pierZ,distance,clamp} from '../harbor/terrain.js'
import {paint,capacity,signals,rooms,bridges,doors,course,floor,items,HOME,TANK,TOWER,landing,PORT,STARBOARD,tideAt,surf,onFloor} from './chart.js'

const el=id=>document.getElementById(id)
const {PI,sin,cos}=Math
const paths={
  book:'M12 5Q6 2 2 4v15q5-1 10 2 5-3 10-2V4q-5-2-10 1v16',
  mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  copy:'M9 8h12v13H9zM6 17H3V3h13v2',arrow:'M3 12h17M14 5l7 7-7 7',
  radio:'M6 7l12-5M3 8h18v13H3zM6 12h5m-5 3h4m6-2a2 2 0 1 1-.01 0',
  heart:'M12 21C-6 9 6-1 12 7c7-8 18 2 0 14Z',bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
  heat:'M7 16a5 5 0 1 0 8-4V5a3 3 0 0 0-6 0v7q-2 2-2 4M12 9v8m6-11h3m-3 4h3',
  hook:'M17 3 7 16c-4 5 3 9 6 3l2-4-4 1m5-12 3 2 2-3-3-2z',
  flare:'M2 5h19v6H12l-3 9H4l2-9H2zM13 11l1 4h-3M5 8h4',
  boot:'M5 4h7l1 8 7 3q2 1 1 4H4l1-8zM4 16h6M10 8h3m-2 3h2',
  more:'M4 12a1 1 0 1 1 0 .1M12 12a1 1 0 1 1 0 .1M20 12a1 1 0 1 1 0 .1',
  close:'M5 5l14 14m-14 0L19 5',fuel:'M4 6h11l5 5v10H4zM6 6V3h7v3m5 1 2-2 2 2-2 2M8 11l7 6m0-6-7 6',
  tools:'M15 4q-5 0-4 6l-8 8 3 3 8-8q7 1 7-6l-4 3-4-3 3-3Z',
  cell:'M4 6h16v15H4zM7 6V3h2v3m6 0V3h2v3m-4 3-4 5h5l-3 4',
  food:'M5 5a7 2 0 1 1 14 0v14a7 2 0 1 1-14 0zM5 6q7 4 14 0m-14 9q7 3 14 0m-10-4h5',
  aid:'M3 6h18v15H3zM9 6V3h6v3m-3 4v7m-3.5-3.5h7',
  pack:'M5 20V9Q5 4 12 4t7 5v11zm0-6h14m-10-4h6'
}
export function icon(name,holder=document.createElement('i')) {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v)
  path.setAttribute('d',paths[name]||paths.pack);svg.append(path);holder.replaceChildren(svg)
  return holder
}
export function text(id,value) {
  const e=typeof id==='string'?el(id):id
  if(e.textContent!==value)e.textContent=value
}
export function node(tag,value) {
  const n=document.createElement(tag)
  n.textContent=value
  return n
}
export function time(ms) {
  const sec=Math.max(0,Math.ceil(ms/1000))
  return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
}
function chartTransform(s,size,small,yaw) {
  const quay=s.zone==='quay',room=rooms[s.zone]
  const [x,z]=small?[s.x,s.z]:quay?[.5,-2.6]:[0,0]
  const scale=small?size/(quay?32:19):size/(quay?45:2*room.w+2)
  const c=cos(yaw),d=sin(yaw)
  const xy=(u,w)=>[size/2+((u-x)*c+(w-z)*d)*scale,size/2+((w-z)*c-(u-x)*d)*scale]
  const pos=(u,w)=>{const a=(u-size/2)/scale,b=(w-size/2)/scale;return [x+a*c-b*d,z+a*d+b*c]}
  return {scale,xy,pos}
}
export function chartPoint(s,u,v) {
  return chartTransform(s,1,false,0).pos(u,v)
}
function drawMap(s,small,yaw) {
  const canvas=el(small?'mini':'plot'),size=canvas.width,ctx=canvas.getContext('2d')
  const {xy,scale}=chartTransform(s,size,small,yaw)
  const f=size/(small?160:440),tau=PI*2
  ctx.clearRect(0,0,size,size)
  const sea='#092735',land='#496768',pier='#998260',aqua='#8de4d8',label='#fff2ca'
  function path(points,c,width=0) {
    ctx.beginPath()
    for(const p of points)ctx.lineTo(...xy(...p))
    if(width){ctx.lineWidth=width;ctx.strokeStyle=c;ctx.stroke()}
    else {ctx.closePath();ctx.fillStyle=c;ctx.fill()}
  }
  function box(x,z,w,d,c){path([[x,z],[x+w,z],[x+w,z+d],[x,z+d]],c)}
  function dot(pos,r,color) {
    ctx.beginPath();ctx.arc(...xy(...pos),r*f,0,tau)
    ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=sea;ctx.lineWidth=f;ctx.stroke()
  }
  function title(x,z,t,c,fs=11) {
    const [u,v]=xy(x,z)
    ctx.font='700 '+(fs*f)+'px -apple-system, system-ui'
    ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.lineWidth=f*3.25;ctx.strokeStyle='#06202efa';ctx.strokeText(t,u,v)
    ctx.fillStyle=c;ctx.fillText(t,u,v)
  }
  for(let i=-25;i<28;i+=5) {
    path([[i,-35],[i,35]],'#83ccdc15',1.8)
    path([[-35,i],[35,i]],'#83ccdc15',1.8)
  }
  if(s.zone==='quay') {
    for(const [,x1,x2,z1,z2,,material] of surfaces)box(x1,z1,x2-x1,z2-z1,['plank','wood'].includes(material)?pier:land)
    path(Array.from({length:22},(_,i)=>[-8+i*.6,pierZ(-8+i*.6)]),pier,1.94*scale)
    box(7.54,-3.35,6.26,6.7,'#af7452')
    box(7.5,-.05,.48,1.93,land)
    dot([11.8,-19.2],small?4.8:12,'#293c47')
    for(const d of doors)if(d.zone!=='ship')box(d.pos[0]-.36,d.pos[1]-.36,.72,.72,aqua)
    if(!small) {
      for(const [x,z,t] of [[-13.6,-6.92,'Market'],[-14.3,3.8,'House'],[15.33,-5.24,'Warehouse'],
        [9.13,-8,'Tunnel'],[-10.69,-1.7,'Tunnel'],[.47,6.28,'Shed'],[5,10.22,'Atalaya']])title(x,z,t,'#c9dfe0',10)
    }
    for(const [p,str] of [[TANK,'Tank'],[TOWER,'North light'],[HOME,'Shelter'],[landing(s.north),'Ferry']]) {
      if(str==='Ferry'&&s.level<2)continue
      dot(p,small?2.75:4.7,str==='Shelter'?aqua:'#ffd36d')
      if(!small)title(p[0],p[1]+(str==='Ferry'?1.61:-1.18),str,label,12)
    }
    for(const i of s.broken)title(...bridges[i].pos,'×','#ff8a76',small?13:18)
    if(s.front) {
      const {pos:[x,z],dir:[dx,dz]}=s.front
      path([[x-dx*5,z-dz*5],[x+dx*5,z+dz*5]],'#ff603e76',scale*surf.half*2)
    }
  }else{
    const {w,d,blocks}=rooms[s.zone]
    box(-w,-d,2*w,2*d,land)
    for(const [x,z,r,h] of blocks)box(x-r,z-h,2*r,2*h,pier)
    for(const door of doors)if(door.zone===s.zone)title(...door.back,'Exit',aqua)
    if(s.zone==='ship')for(const [p,label] of [[PORT,'Bow'],[STARBOARD,'Stern']])title(...p,label,'#fed783')
  }
  for(const l of s.loot)dot(l.pos,small?1.62:3,l.item?items[l.item].color:aqua)
  for(const d of s.dogs)dot(d.pos,small?2.12:4,'#ff6654')
  for(const a of [...s.crew,...s.teammates])if(a&&!a.hidden)dot([a.x,a.z],small?2.14:4,paint[a.id])
  if(s.detention?.zone===s.zone)title(...s.detention.pos,small?'◆':s.cuffedName+' · held',label,small?11:12)
  for(const m of s.marks)if(s.zone===m.zone)title(...m.pos,distress(m)?(small?'+':m.name+' · SOS'):'!',distress(m)?'#ffab8b':label,small?17:13)
  if(s.destination)dot(s.destination,4,label)
  const dx=s.dx,dz=s.dz
  const n=small?1.17:.86
  path([[s.x+dx*n,s.z+dz*n],[s.x+(-dx*.65-dz*.73)*n,s.z+(-dz*.65+dx*.73)*n],
    [s.x-dx*.29*n,s.z-dz*.29*n],[s.x+(-dx*.65+dz*.73)*n,s.z+(-dz*.65-dx*.73)*n]],paint[s.id])
  if(small) {
    ctx.font='800 '+(f*11)+'px system-ui'
    ctx.fillStyle=label;ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText('N',size*(.5-sin(yaw)*.426),size*(.5-cos(yaw)*.426))
  }
}

function heading(s) {
  if(s.zone==='ship')return course(s)?.pos
  if(s.zone!=='quay')return null
  if(s.light&&s.fuel>=2)return s.level===4||s.level>=2&&s.boost?landing(s.north):s.boost?null:TANK
  if(!s.light&&s.bag.includes('cell'))return TOWER
  if(s.fuel<2&&s.bag.includes('fuel'))return TANK
  return null
}
// A goal behind the eye can project tens of thousands of pixels away.
// Intersect its bearing with the playable area, even on a short landscape phone.
export function edgePoint(width,height,dx,dy,touch) {
  const across=width*.5-(width<680?56:90)
  const top=Math.min(height*.35,touch?186:156)
  const bottom=Math.min(height*.39,touch?224:140)
  const vertical=height*.5-(dy<0?top:bottom)
  const scale=Math.min(across/Math.max(1,Math.abs(dx)),vertical/Math.max(1,Math.abs(dy)))
  return [width*.5+dx*scale,height*.5+dy*scale]
}
function actors(s,scene) {
  const feed=[]
  const {player,camera,crew,partners}=scene
  const me=[player.x,player.z],target=heading(s)
  const phone=innerWidth<680,touch=innerWidth<=760||navigator.maxTouchPoints>0
  function place(id,p,h,label,color,kind='',priority=2,guide=false) {
    const [x,z]=p
    let [u,v,depth]=camera.project([x,floor(s.zone,x,z)+h,z])
    const dx=u-innerWidth/2,dz=v-innerHeight/2
    const off=depth<1||u<27||u>innerWidth-27||v<32||v>innerHeight-35
    if(off&&!guide)return
    if(off) {
      const point=edgePoint(innerWidth,innerHeight,dx,dz,touch)
      u=point[0];v=point[1]
      kind='beacon'
      label=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(dz,dx)*4/PI)+8)%8]+' '+label+' · '+Math.ceil(distance(p,me))+'m'
    }
    feed.push({id,u,v,label,color,kind,priority})
  }
  for(const [p,b] of [...s.teammates.map(p=>[p,partners[p.id]]),...s.crew.map((p,i)=>[p,crew[i]])]) {
    if(!p||p.hidden||p.out||b.x==null)continue
    const selected=p.name===s.nearby?.name
    const label=(selected?'◆ ':'')+p.name+(p.id===s.suspicion?' ?':'')+(p.down?(p.wet?' · Line ':' + ')+Math.ceil(p.down/1000)+'s':p.cuffed?' • Held':p.wind?' !':p.fixing?' · Working':'')
    place('c'+p.id,[b.x,b.z],p.down?.81:2.13,label,paint[p.id],p.wind?'danger':'',p.down||selected?0:1,p.id<capacity||p.down)
  }
  if(!s.down&&!s.out)place('me',me,2.1,s.watching?s.name:s.t<12000?'YOU':'',paint[s.id],'me',0)
  for(const dog of s.dogs)if(dog.wind>0)place('dog'+dog.id,dog.pos,1.36,'DODGE','#ff9974','danger',0)
  for(const l of s.loot)if(distance(l.pos,me)<(l.item?7:4.6)&&distance(l.pos,me)>1.47)
    place('l'+l.id,l.pos,.91,l.item?items[l.item].name:'Case',l.item?items[l.item].color:'#9bffeb','small',4)
  for(const d of doors) {
    if(d.id==='ship'&&s.zone==='quay')continue
    if(s.zone==='quay'&&distance(me,d.pos)<6.2&&distance(me,d.pos)>1.5)place('e'+d.id,d.pos,1.21,d.name,'#b3eee3','small')
    if(s.zone===d.zone&&distance(me,d.back)>1.5)place('exit'+d.id,d.back,1.53,'Exit'+(d.zone==='drain'?' '+d.id:''),'#92ebdb','',2,true)
  }
  const dock=landing(s.north)
  const landmarks=s.zone==='quay'?[[HOME,'Boathouse'],[TOWER,'North light'],[TANK,'Fuel tank'],[dock,s.north?'North ferry':'Ferry']]:
    s.zone==='ship'?[[PORT,'Bow'],[STARBOARD,s.security?'Stern · Shielded':s.breach?'Stern · Leak':s.primed?'Stern · Pump on':'Stern']]:[]
  for(const [p,name] of landmarks)if(distance(me,p)>1.67&&(target===p||distance(me,p)<7.2&&(p!==dock||s.level===4))) {
    place(name,p,1.82,name,'#ffe19b',p===target?'beacon':'small',p===target?0:3,p===target)
  }
  for(const m of s.marks)if(m.zone===s.zone&&distance(m.pos,me)>2.1) {
    const help=distress(m)
    if(help&&(m.name===s.name||[...s.teammates,...s.crew].some(p=>p?.name===m.name&&!p.hidden)))continue
    place('m'+m.name,m.pos,2.55,m.name+' · '+m.label+(help?' '+Math.ceil(m.ms/1000)+'s':''),help?'#ffab8b':'#bff8e9','',1,true)
  }
  const parent=el('labels'),occupied=[]
  let index=0
  for(const n of feed.sort((a,b)=>a.priority-b.priority)) {
    const w=Math.min(innerWidth-12,(n.kind==='beacon'?25:14)+n.label.length*(phone?5.6:6.5))
    n.u=clamp(n.u,w*.5+6,innerWidth-w*.5-6)
    // At the stern the crew member and the leak can share one position.
    // Keep urgent labels legible together. Drop incidental ones first.
    const overlaps=y=>occupied.some(o=>Math.abs(o.v-y)<(o.kind==='beacon'||n.kind==='beacon'?33:24)&&Math.abs(o.u-n.u)<(o.w+w)/2+4)
    if(overlaps(n.v)) {
      if(n.priority>0)continue
      const y=[-35,35,-70,70].map(d=>n.v+d).find(y=>y>32&&y<innerHeight-35&&!overlaps(y))
      if(y!=null)n.v=y
    }
    occupied.push({...n,w})
    let tag=parent.children[index++]
    if(!tag){tag=document.createElement('div');parent.append(tag)}
    tag.hidden=false
    const cls='tag '+n.kind
    if(tag.className!==cls)tag.className=cls
    text(tag,n.label)
    tag.style.setProperty('--dye',n.color)
    tag.style.transform='translate3d(clamp(6px,calc('+Math.round(n.u)+'px - 50%),calc(100vw - 100% - 6px)),'+Math.round(n.v)+'px,0) translateY(-100%)'
  }
  for(;index<parent.children.length;index++)parent.children[index].hidden=true
}


export function openChart(s) {
  drawMap(s,false,0)
  drawRoutes(s)
  drawSightings(s)
}
export function showSwap(s) {
  text('swapTitle','Take '+items[s.swap.item].name)
  el('options').replaceChildren(...s.bag.map((item,slot)=>{
    const b=node('button','')
    b.dataset.swap=slot
    b.disabled=item===s.swap.item
    b.style.setProperty('--dye',items[item].color)
    b.append(icon(item),node('span','Leave '+items[item].name),node('kbd',slot+1))
    return b
  }))
}
let roster=''
function drawTeam(s){
  const key=s.teammates.map(p=>[p.id,p.name,p.area,p.online,p.out,!!p.down].join('|')).join('/')
  if(key===roster)return
  roster=key
  el('teamStatus').hidden=!s.teammates.length
  const lines=s.teammates.map(p=>{
    const row=node('span',''),name=node('b',p.name)
    const status=!p.online?'Offline':p.out?'Lost':p.down?'Help':p.area
    name.style.color=paint[p.id]
    row.title=p.name+' · '+status
    row.style.setProperty('--coat',!p.online||p.out?'#798c94':paint[p.id])
    row.classList.toggle('distress',!!p.down&&!p.out&&p.online)
    row.append(name,document.createTextNode(' · '+status))
    return row
  })
  el('friend').replaceChildren(...lines)
  el('teammateList').replaceChildren(...lines.map(row=>row.cloneNode(true)))
}
let lastMap=0,previous='',lastLog,lastRound
export function draw(s,scene,now,slot) {
  if(lastRound!==s.round) {
    lastRound=s.round;lastLog=null;notesKey='';routeStamp='';roster=null
  }
  const pos=[s.x,s.z],v=s.storm
  const handheld=matchMedia('(pointer:coarse)').matches
  actors(s,scene)
  if(now-lastMap>85) {
    drawMap(s,true,scene.camera.yaw)
    if(!el('chart').hidden)drawMap(s,false,0)
    lastMap=now
  }
  text('clock',time(600000-v))
  text('weather',['Incoming storm','Blackout','Flood tide','Shelter flooded','Ferry docked'][s.level]+(s.boost?' · 5×':''))
  text('task',s.watching?'Lost to the storm · Watching '+s.name:s.out?'Waiting for your crew to reconnect':s.objective)
  text('place',s.area)
  text('beacon',s.light?'Light on':'Battery 0/1')
  text('fuel','Fuel '+s.fuel+'/2'+(s.padlock?' · Lock '+Math.ceil(s.padlock/1000)+'s':''))
  el('beacon').classList.toggle('done',s.light)
  el('fuel').classList.toggle('done',s.fuel===2)
  el('detained').hidden=!s.cuffedName
  text('detained',s.cuffedName?'Held · '+s.cuffedName:'')
  drawTeam(s)
  text('myName',s.name)
  el('myName').style.setProperty('--mine',paint[s.id])
  text('hp',String(s.health))
  for(const [k,n] of [['life',s.health],['energy',s.energy],['warm',s.warm]])el(k).style.width=n+'%'
  const stamp=[slot,...s.bag].join('/')
  if(stamp!==previous) {
    previous=stamp
    const buttons=[]
    for(const [i,b] of document.querySelectorAll('.slot').entries()) {
      const item=s.bag[i],info=items[item]
      b.title=info?info.name+' · '+info.note:'Empty pocket'
      b.classList.toggle('selected',slot===i)
      b.style.setProperty('--dye',info?.color||'#94a9b5')
      b.replaceChildren(icon(item),node('kbd',i+1),node('span',info?.name||'Empty'))
      const btn=node('button','')
      btn.append(icon(item),info?.name||'Empty');btn.dataset.pick=i
      btn.style.setProperty('--dye',info?.color||'#94a9b5')
      btn.classList.toggle('selected',slot===i)
      buttons.push(btn)
    }
    el('pockets').replaceChildren(...buttons)
    text('pocketNote',items[s.bag[slot]]?.note||'Take supplies from cases with E.')
  }
  text(el('rounds').querySelector('b'),String(s.ammo))
  el('dodge').classList.toggle('cool',s.dodge>0)
  const trade=s.swap?'Swap for '+items[s.swap.item].name:null
  const prompt=s.down?'Call for help':s.swap?.primary?trade:s.action
  const canBuild=s.work==null&&!s.down&&s.bag.includes('tools')
  const shield=canBuild&&s.build==='Shield engine'&&s.bag.includes('cell')
  const padlock=canBuild&&!s.collect&&s.fuel>0&&s.build.startsWith('Padlock')
  const extra=el('extra')
  extra.hidden=!(shield||padlock||s.collect)
  if(!extra.hidden) {
    extra.dataset.act=shield||padlock?'build':'collect'
    text(extra.querySelector('kbd'),shield||padlock?'B':'L')
    text(extra.querySelector('b'),shield||padlock?s.build:trade||s.collect)
  }
  el('use').hidden=!prompt
  el('use').dataset.act=s.down?'call':'use'
  text(el('use').querySelector('b'),prompt||'')
  el('use').querySelector('span').style.transform='scaleX('+(s.work||0)+')'
  text('note',s.notice||'')
  const near=s.nearby
  const hint=s.work!=null?'Move to cancel':near?.cuffed?'Q  Release '+near.name:near?'C  '+(near.following?'Dismiss':'Recruit')+'    ·    X  Shove    ·    Q  Restrain '+near.name:
    padlock?'Costs one tool kit. You can still add fuel.':shield?'Costs a tool kit and a spare battery.':
    s.t<18000?'WASD  Move    ·    Shift  Sprint    ·    M  Chart    ·    H  Guide':
    s.bag.includes('tools')?'B  '+s.build+'    ·    M  Chart':''
  text('hint',handheld?'':hint)
  text('build',s.build)
  text('cuff',near?(near.cuffed?'Release ':'Restrain ')+near.name:'Restrain')
  text('order',near&&!near.cuffed?(near.following?'Dismiss ':'Recruit ')+near.name:'Call crew')
  text('carry',s.lifting?'Put down':'Carry')
  const front=s.front&&!s.indoors?tideAt(s.front,pos):null
  const alert=s.down?(s.wet?'Overboard':'Down')+' · '+time(s.down):
    front?.inPath&&front.impact>0?(front.impact<430?'Dodge now!':'Breaker · Clear the lane · '+(front.impact/1000).toFixed(1)+'s'):
    s.departure?(s.breach?'Leak! Restrain or shield · ':'Pulling away · ')+time(s.departure):s.breach?'Engine leak · '+time(s.breach):
    s.lines.some(Boolean)?'Line loose · '+time(Math.max(...s.lines.map(l=>l?.ms||0))):
    s.exposed&&s.timeToWave<4300?'Surge · Dodge in '+(s.timeToWave/1000).toFixed(1)+'s':
    s.level>=3&&s.indoors&&s.zone==='quay'?'Flooding · Get outside':s.warm<24?'Cold · Find food':''
  el('emergency').hidden=!alert;text('emergency',alert)
  const m=s.messages[0]
  const compact=innerHeight<=520&&innerWidth>innerHeight
  el('radio').hidden=!(compact&&s.notice)&&(!m||s.t-m.t>7900)
  text('call',compact&&s.notice?s.notice:m?m.from+'   ·   '+m.text:'')
  if(m&&m.id!==lastLog?.id) {
    lastLog=m
    el('reports').replaceChildren(...s.messages.map(e=>{
      const p=node('p','');p.append(node('b',time(e.t)+'   ·   '+e.from),e.text)
      return p
    }))
  }
  if(!el('chart').hidden){drawRoutes(s);drawSightings(s)}
}
let notesKey=''
function drawSightings(s) {
  const ready=s.light&&s.fuel===2
  const key=JSON.stringify([s.sightings,s.cuffedName,s.suspicion,s.radioWait>0,!!s.down,ready,s.level])
  if(key===notesKey)return
  notesKey=key
  const calls=ready?['bow','stern','engine','wait']:['fuel','light',s.level>=2?'boat':'meet','wait']
  el('signals').replaceChildren(...calls.map(key=>{
    const button=node('button',signals[key])
    button.dataset.signal=key
    button.disabled=!!s.down||s.radioWait>0
    button.prepend(icon('radio'))
    return button
  }))
  const current=s.crew.find(c=>c.id===s.suspicion)
  text('flagTip',s.radioWait?'Call sent. Radio recharging…':current?
    'You suspect '+current.name+'. Pick again to take it back.':
    'Choose someone you’ve seen to flag a suspect over the radio.')
  el('sightings').replaceChildren(...s.crew.map(c=>{
    const observation=s.sightings.find(m=>m.id===c.id)
    const row=node('div',''),button=node('button',''),name=node('b',c.name)
    button.dataset.note=c.id
    button.setAttribute('aria-pressed',String(c.id===s.suspicion))
    button.disabled=!observation||s.radioWait>0||!!s.down
    name.style.color=paint[c.id]
    button.append(name,node('span',observation?observation.where+(observation.note?' · '+observation.note:''):'Unseen'),
      node('time',observation?time(observation.t):''),node('strong',c.id===s.suspicion?'?':observation?'⚐':''))
    row.append(button)
    return row
  }))
}
let routeStamp=''
function distress(m){return m.label==='Down'||m.label==='Throw a line'}
function rescuePoint(s,m) {
  if(m.zone!==s.zone)return null
  if(s.zone==='quay')for(const i of s.broken) {
    const {pos:[x,z],radius}=bridges[i]
    if(distance([x,z],m.pos)>radius+.18)continue
    // Send a rescuer to the near end of the broken span.
    const sides=[-1,1].map(k=>[x+k*(radius+.7),z]).filter(p=>onFloor(s.zone,p))
    return sides.sort((a,b)=>distance(a,[s.x,s.z])-distance(b,[s.x,s.z]))[0]
  }
  return m.pos
}
function drawRoutes(s) {
  const locations=s.zone==='quay'?
    [['Shelter',HOME],['North light',TOWER],['Fuel tank',TANK],...(s.level>=2?[['Ferry',landing(s.north)]]:[]),...doors.slice(0,4).map(d=>[d.name,d.pos]),['Atalaya',[4.48,8.52]]]:
    [...doors.filter(d=>d.zone===s.zone).map(d=>['Exit '+d.id,d.back]),...(s.zone==='ship'?[['Bow',PORT],['Stern',STARBOARD]]:[])]
  if(s.detention?.zone===s.zone)locations.unshift(['Find '+s.cuffedName,s.detention.pos])
  for(const m of s.marks)if(distress(m)&&m.name!==s.name) {
    const approach=rescuePoint(s,m)
    if(approach)locations.unshift(['Help '+m.name,approach])
  }
  const suggestion=course(s)
  const stamp=JSON.stringify([locations,suggestion])
  if(stamp===routeStamp)return
  routeStamp=stamp
  el('course').hidden=!suggestion
  if(suggestion) {
    text('courseTitle',suggestion.title)
    text('courseTip',suggestion.tip)
    el('course').dataset.route=suggestion.pos.join(',')
  }
  const buttons=locations.map(([name,p])=>{
    const b=node('button',name);b.dataset.route=p.join(',')
    return b
  })
  el('routes').replaceChildren(...buttons)
}
export function outcome(s) {
  const v=s.verdict
  const escaped=v.escaped.includes(s.name)
  text('ending',s.phase==='won'?'Clear of the storm':'Last transmission')
  text('verdict',escaped?'Made it out.':s.phase==='won'?'Left behind.':'Lost at sea.')
  text('reason',!escaped&&s.phase==='won'?'The ferry escaped without you.':v.reason)
  const pairs=[['Traitor',v.traitor],['Restrained',v.secured||'Nobody'],['Escaped',v.escaped.join(', ')||'Nobody'],
    ['Left behind',v.left.join(', ')||'Nobody'],['Time elapsed',time(v.time*1000)]]
  el('recap').replaceChildren(...pairs.map(([label,value])=>{
    const p=node('p','');p.append(node('b',label+'   ·   '),value);return p
  }))
  const trouble=v.log.filter(e=>e.kind==='sabotage'||e.kind==='lie')
  text('truth',v.traitor+' was the traitor. '+(trouble.length?'The red entries show their moves.':'No sabotage or false reports were recorded.'))
  el('calls').replaceChildren(...v.calls.map(({by,suspect})=>{
    const p=node('p','')
    p.append(node('b',by===s.name?'You':by),suspect?' suspected '+suspect+'.':' made no final call.')
    return p
  }))
  el('timeline').replaceChildren(...v.log.map(e=>{
    const li=node('li','')
    li.dataset.kind=e.kind
    li.append(node('time',time(Math.min(600000,e.t))),node('span',e.text))
    return li
  }))
  el('again').hidden=!s.host;el('againGuest').hidden=s.host
}

