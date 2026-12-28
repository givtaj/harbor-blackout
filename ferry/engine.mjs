import {GameError} from '../rules.mjs'
import {route} from '../harbor/navigation.mjs'
import {inside,flooded,distance,clamp,ground} from '../public/harbor/terrain.js'
import {HOME,TOWER,TANK,PORT,STARBOARD,items,doors,bridges,caches,floor,place,onFloor,step,sight,
  landing,landingName,surf,tideAt,rooms,capacity,signals} from '../public/ferry/chart.js'

// The clock runs in real milliseconds. Calling the ferry changes only the
// storm clock. Attack windows, stamina and rescues always run in real time.
const MIN=60000, LANDING=8*MIN, LIMIT=10*MIN
export const names=['Inés','Nico','Luz','Ivo','Sira']
export const radioNames=['Seen','Mayday','Storm bell','Harbor','Squall','Pilot','Tank gauge','Engine','Coast radio']
export {capacity}
export const guestNames=['Violet','Azure','Pearl','Reef','Gull','Kelp','Bay']
const colors=['mint','blue','coral','slate','lime']
const starts=[[4.92,1.02],[5.29,1.92],[4,1.42],[5.76,.39],[6.79,.16],[-9.42,-1],[10.61,-6.78],[-10.39,3.8],[10.67,13.07]]
const patrols=[
  [[5.46,-5.7],[10.49,-10.51],TOWER,[6.7,1.28]],
  [[-10.6,1.83],[-9.5,-11.2],[-8.75,1.55],[-10.24,-3.96]],
  [[7,-9.41],[16.11,-3.9],TOWER,[9.17,-5.82]],
  [[-11.27,2.34],[-11.23,11.07],[-.83,7.19],[-6.3,1.46]],
  [[15.1,14.4],[9.85,13.86],[4.38,8.41],[14.4,14]]
]
const berth=[[10,12.58],[11.68,14.15],[11.7,12.46],[14.4,14],[14.33,12.14]]
const wharf=[[1.73,-11.66],[3.5,-11.41],[5.98,-11.48],[6.71,-11.35],[3.54,-12.4]]
const ramp=(g,d)=>d.zone==='ship'?landing(g.north):d.pos
const shelf=[[8.93,1.66],[9.8,-1.47],[10.22,1.68],[11.49,-1.44],[8.46,-1.21]]
const town='quay'
const everyone=g=>[...g.runners,...g.crew]
const runner=(g,id)=>g.runners.find(a=>a.id===id)
const actor=(g,id)=>Number.isInteger(id)?id<capacity?runner(g,id):g.crew[id-capacity]:null
const active=a=>a?.online&&!a.out&&!a.down&&!a.cuffed
// Water has no street name. Locate a swimmer by the bank they fell from.
const locationOf=a=>place(a.zone,a.bank??a.pos)
const gap=(a,b)=>a.zone===b?.zone?distance(a.pos,b.pos):Infinity
const near=(a,p,r=1.58)=>a.zone===town&&distance(a.pos,p)<=r&&sight(town,a.pos,p)
const v=(a,b)=>[b[0]-a[0],b[1]-a[1]]
const unit=([x,z])=>{const n=Math.hypot(x,z)||1;return [x/n,z/n]}
const plus=(p,d,n)=>[p[0]+d[0]*n,p[1]+d[1]*n]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]
const closest=(a,targets,range=Infinity)=>targets.reduce((best,p)=>gap(a,p)<=range&&(!best||gap(a,p)<gap(a,best))?p:best,null)
const stage=g=>Math.min(4,Math.floor(g.storm/(2*MIN)))
const ready=g=>g.light&&g.fuel>=2
const cage=g=>g.crew.find(c=>c.cuffed)
const listOf=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const has=(a,item)=>a.bag.includes(item)
const take=(a,item)=>has(a,item)&&a.bag.splice(a.bag.indexOf(item),1).length>0
const check=(condition,msg='Invalid ferry command.')=>{if(!condition)throw new GameError(msg)}
const visual=(g,zone,x)=>g.effects.some(e=>e.zone===zone&&e.kind==='fire'&&distance(e.pos,x)<4.5)
const fog=g=>g.storm>=2*MIN
const viewRange=(g,a)=>a.zone!==town?15:!fog(g)?15:g.storm<4*MIN?7.4:5.85
function sees(g,a,b,reach=viewRange(g,a)) {
  return b.online!==false&&gap(a,b)<=reach+(a.zone===b.zone&&visual(g,a.zone,b.pos)?6:0)&&sight(a.zone,a.pos,b.pos)
}
function person(id,name) {
  return {id,name,online:true,zone:town,pos:[...starts[id]],facing:[-1,0],dir:[0,0],path:[],run:false,until:0,
    speed:0,stride:0,hp:100,energy:100,warm:100,bag:[],rounds:2,down:0,out:false,cuffed:false,
    hurt:-2000,stun:0,swing:0,roll:0,rollAgain:0,readyAt:0,boost:0,wet:false,carried:null,lift:null,
    job:null,goal:null,seen:new Set(),think:0,wait:0,follow:null,voice:0,report:null,reportAt:0,
    messages:[],notice:null,pant:0,lastHelp:0,alert:0,bait:41000,watch:[],witnessed:new Set(),lastDoor:0,
    searches:0,post:0,restUntil:0,aidAgain:0,visited:'',nextReport:0,sightings:new Map(),noted:0,
    suspicion:null,radioAt:0,roomsVisited:[]}
}
function shuffled(g,values) {
  const arr=[...values]
  for(let i=arr.length-1;i>0;i--) {
    const j=g.draw(i+1)
    ;[arr[i],arr[j]]=[arr[j],arr[i]]
  }
  return arr
}
function loose(g,zone,pos,item,closed=false) {
  const thing={id:++g.serial,zone,pos:[...pos],item,closed}
  g.loot.push(thing)
  return thing
}
function supplies(g) {
  const mix=shuffled(g,['fuel','cell','tools','food','aid','flare','tools','food','aid','flare','food'])
  // Some guaranteed finds on both shores and in rooms. The contents of
  // a sealed case are never included in the chart or any seat's response.
  const layout=[g.draw(2)?'cell':'tools',...mix,
    ...shuffled(g,['fuel','cell','aid']),...shuffled(g,['cell','fuel','tools']),...shuffled(g,['fuel','tools','aid'])]
  caches.forEach(([zone,x,z],i)=>loose(g,zone,[x,z],layout[i],true))
}
function newRun(now,draw,round,runners) {
  const g={draw,round,phase:'waiting',last:now,t:0,storm:0,boost:false,serial:0,
    runners,crew:names.map((name,i)=>person(i+capacity,name)),mole:null,loot:[],dogs:[],shots:[],effects:[],traps:[],
    broken:new Set(),bars:[],locked:new Set(),fuel:0,light:false,sealed:0,door:0,bell:0,
    strikes:0,first:false,plot:0,pulse:32000,crest:-9999,nextPack:9000,nextDrift:70000,marks:[],
    lines:[null,null],verdict:null,departure:0,breach:0,security:false,primed:false,volunteer:null,
    north:false,front:null,nextFront:0,log:[]}
  supplies(g)
  return g
}
// The Node host supplies crypto.randomInt. A browser worker can draw
// locally without loading the multiplayer server or its credentials.
function browserDraw(count) {
  const limit=2**32-(2**32%count)
  let value
  do { value=crypto.getRandomValues(new Uint32Array(1))[0] } while(value>=limit)
  return value%count
}
export function createFerry(now,draw=browserDraw) {
  return newRun(now,draw,1,[person(0,'Skipper')])
}
export function boardFerry(g,name,now) {
  advance(g,now)
  check(g.phase==='waiting','Join before departure. Ask the host for another round.')
  check(g.runners.length<capacity,'All four places are taken.')
  let id=1
  while(runner(g,id))id++
  g.runners.push(person(id,name))
  g.runners.sort((a,b)=>a.id-b.id)
  return id
}
function stop(a) {
  a.dir=[0,0];a.path=[];a.speed=0;a.run=false;a.until=0
}
function cancel(a) {
  a.job=null
  stop(a)
}
function setZone(a,zone,pos) {
  cancel(a);a.zone=zone;a.pos=[...pos];a.goal=null;a.roll=0
}
function start(g) {
  g.phase='playing'
  g.mole=capacity+g.draw(names.length)
  g.plot=22000+g.draw(9)*1000
  closeBridge(g,g.draw(3),false)
  for(const a of g.crew) {
    a.think=300+g.draw(19)*100
    a.bait=29000+g.draw(17)*1000
    a.nextReport=25000+g.draw(37)*1000
  }
  news(g,'Mayday','Light the beacon and bring two fuel cans to the shipyard. One survivor is lying.')
  // A run starts with something happening in the player's field of view.
  hound(g,[-1.35,.86],town,2100)
}
export function connection(g,id,online,now) {
  advance(g,now)
  const a=runner(g,id)
  if(!a)return
  a.online=online
  if(online&&a.down&&!a.out)mark(g,a,a.pos,a.zone,a.wet?'Throw a line':'Down')
  if(!online) {
    cancel(a)
    dropPerson(g,a)
    if(a.carried!=null)dropPerson(g,actor(g,a.carried))
    g.marks=g.marks.filter(m=>m.id!==id)
    if(g.phase==='playing') for(const item of a.bag.splice(0))loose(g,a.zone,a.pos,item)
  }
}
export function unseatGuest(g,now,id=1) {
  advance(g,now)
  check(g.phase!=='playing','Start a new round to replace a crew member.')
  check(id!==0&&runner(g,id),'No such guest.')
  g.runners=g.runners.filter(p=>p.id!==id)
}
// A private log of events that actually happened. No plans, queued actions,
// unseen inventory or actor objects go into it. Publish only at the verdict.
function record(g,kind,text) {
  g.log.push({t:g.t,kind,text})
  if(g.log.length>80)g.log.shift()
}
function finish(g,won,reason) {
  const aboard=everyone(g).filter(a=>a.online&&a.zone==='ship'&&!a.out&&!a.cuffed&&a.id!==g.mole)
  g.phase=won?'won':'lost'
  record(g,'end',reason)
  g.verdict={reason,traitor:actor(g,g.mole).name,escaped:won?aboard.map(a=>a.name):[],
    left:everyone(g).filter(a=>a.id!==g.mole&&(!won||!aboard.includes(a))).map(a=>a.name),
    time:Math.min(600,Math.ceil(g.t/1000)),secured:cage(g)?.name??null,
    calls:g.runners.map(a=>({by:a.name,suspect:actor(g,a.suspicion)?.name??null})),
    log:g.log.map(e=>({...e}))}
  for(const a of everyone(g)) cancel(a)
}
function message(g,a,from,text) {
  a.messages.unshift({id:++g.serial,t:g.t,from,text})
  if(a.messages.length>15)a.messages.pop()
}
function news(g,from,text) {
  for(const a of g.runners)message(g,a,from,text)
}
function tell(g,a,text,ms=2500) {
  a.notice={text,until:g.t+ms}
}
function sound(g,source,kind,ms=460,end=null) {
  g.effects.push({id:++g.serial,zone:source.zone,pos:[...source.pos],kind,at:g.t,until:g.t+ms,end:end?[...end]:null})
}
function mark(g,a,pos=a.pos,zone=a.zone,label='Here') {
  g.marks=g.marks.filter(m=>m.id!==a.id)
  if(a.carried!=null)return
  // A distress pin indicates where to throw from, not a goal in deep water.
  const point=a.wet&&a.bank?a.bank:pos
  g.marks.push({id:a.id,name:a.name,zone,pos:[...point],label,until:a.down||g.t+18000})
}
function closeBridge(g,i,announce=true) {
  const b=bridges[i]
  g.broken.add(i)
  g.bars=[...g.broken].map(n=>[...bridges[n].pos,bridges[n].radius])
  if(!announce)return
  news(g,'Storm bell',b.name+' is out. Use the tunnel or rebuild with tools.')
  sound(g,{zone:town,pos:b.pos},'smash',1500)
  for(const a of everyone(g))if(active(a)&&near(a,b.pos,b.radius+.16))hit(g,a,41,true)
}
function repair(g,i) {
  g.broken.delete(i)
  g.bars=g.bars.filter(p=>distance(bridges[i].pos,p)>.01)
  news(g,'Harbor',bridges[i].name+' reopened.')
}
function obstacles(g,a) {
  if(a.zone!==town)return []
  const bars=g.door>g.t?[[7.54,.9,1.04],...g.bars]:g.bars
  return bars.filter(b=>distance(b,a.pos)>b[2])
}

// A tap on a raised shelf often projects just inside its footprint. Choose
// a nearby floor edge, then use the same path and collisions as a direct tap.
function floorTarget(a,point) {
  if(a.zone===town||onFloor(a.zone,point))return point
  const {w,d,blocks}=rooms[a.zone]
  const x=clamp(point[0],.3-w,w-.3),z=clamp(point[1],.3-d,d-.3)
  const candidates=[[x,z]]
  for(const [cx,cz,r,s] of blocks)for(const side of [-1,1]) {
    candidates.push([cx+side*(r+.29),z],[x,cz+side*(s+.29)])
  }
  const score=p=>distance(p,point)+.01*distance(a.pos,p)
  return candidates.filter(p=>distance(point,p)<=.9&&onFloor(a.zone,p))
    .sort((p,q)=>score(p)-score(q))[0]??point
}

// Interiors have a handful of furniture footprints. Route around their
// corners using a small visibility graph rather than snapping through them.
function indoorPath(zone,from,to) {
  if(!onFloor(zone,to))return []
  const nodes=[from,to]
  for(const [x,z,r,s] of rooms[zone].blocks)for(const i of [-1,1])for(const j of [-1,1]) {
    const p=[x+(r+.33)*i,z+(s+.33)*j]
    if(onFloor(zone,p))nodes.push(p)
  }
  const queue=new Set([0]),cost=[0],prev=[]
  while(queue.size) {
    let i=[...queue].reduce((a,b)=>cost[a]<cost[b]?a:b)
    if(i===1) {
      const path=[]
      for(let j=1;j;j=prev[j])path.unshift(nodes[j])
      return path
    }
    queue.delete(i)
    for(let j=1;j<nodes.length;j++) {
      const alt=cost[i]+distance(nodes[i],nodes[j])
      if(alt>=(cost[j]??Infinity)||!sight(zone,nodes[i],nodes[j]))continue
      cost[j]=alt;prev[j]=i;queue.add(j)
    }
  }
  return []
}
function plan(g,a,pos) {
  if(a.zone!==town)return indoorPath(a.zone,a.pos,pos)
  const bars=obstacles(g,a)
  if(bars.some(b=>distance(b,pos)<=b[2]))return []
  return route(a.pos,pos,bars.length?bars:undefined)
}
function move(g,a,ms,pace) {
  const to=a.path[0],before=a.pos,rem=to?distance(before,to):Infinity
  const dir=to?unit(v(before,to)):a.dir
  const amount=Math.min(rem,ms*.001*pace)
  const next=step(a.zone,before,dir[0]*amount,dir[1]*amount,a.zone===town?g.bars:[])
  const boarded=a.zone===town&&g.door>g.t&&inside(...next)!==inside(...before)
  if(!boarded)a.pos=next
  const d=distance(before,a.pos)
  a.speed=clamp(d*1000/(ms*5.85),0,1)
  if(d>.0001) {
    a.facing=unit(v(before,a.pos))
    a.stride+=d*2*Math.PI/(pace>4?2.45:1.88)
  }
  if(to&&distance(a.pos,to)<.025)a.path.shift()
  else if(to&&d<.0001)a.path=[]
  if(boarded&&a.id<capacity)tell(g,a,'Barricaded. Use E to clear the door.')
  return d
}
// Yield at close range. The corrections are small enough to slide along
// the same surfaces as movement and never cancel a rescue or a door job.
function makeRoom(g,ms) {
  const people=everyone(g).filter(p=>p.online&&!p.out&&p.carried==null)
  for(let i=0;i<people.length;i++)for(let j=i+1;j<people.length;j++) {
    const a=people[i],b=people[j],gapSize=gap(a,b)
    if(gapSize>=.69)continue
    const normal=gapSize>.01?unit(v(a.pos,b.pos)):[1,0]
    for(const [p,sign] of [[a,-1],[b,1]]) {
      if(p.down||p.cuffed||p.job||p.roll>g.t||p.lift!=null)continue
      const shift=Math.min(ms*.00185,(.7-gapSize)*.5)*sign
      const next=step(p.zone,p.pos,normal[0]*shift,normal[1]*shift,p.zone===town?g.bars:[])
      if(p.zone!==town||g.door<=g.t||inside(...next)===inside(...p.pos))p.pos=next
    }
  }
}
function cross(g,a,d) {
  const enter=a.zone===town
  if(enter&&a.id<capacity&&d.zone!=='ship')
    a.roomsVisited=[d.zone,...a.roomsVisited.filter(zone=>zone!==d.zone)]
  setZone(a,enter?d.zone:town,enter?d.back:ramp(g,d))
  a.lastDoor=g.t+450
  if(a.lift!=null)setZone(actor(g,a.lift),a.zone,a.pos)
  sound(g,a,'door')
  if(a.zone==='store'&&!g.first) {
    g.first=true
    hound(g,[5.2,.35],'store',850)
  }
  if(stage(g)>=2&&['house','store'].includes(a.zone)&&!g.locked.has(a.zone)&&!a.opened) {
    g.locked.add(a.zone)
    a.opened=true
    news(g,'Squall','Shutters jammed at '+rooms[a.zone].name+'. Clear them from either side.')
  }
}


// A wave sweeps people over the edge. They keep a hand on the rail and can
// be pulled back from a neighbouring bank or lifted once revived.
function dropPerson(g,a) {
  if(a.lift==null)return
  const p=actor(g,a.lift)
  if(p){
    p.carried=null;p.pos=[...a.pos];p.zone=a.zone
    if(p.down&&!p.out)mark(g,p,p.pos,p.zone,'Down')
  }
  a.lift=null
}
function hit(g,a,damage,water=false) {
  if(!active(a)||a.roll>g.t||a.boost>g.t)return
  dropPerson(g,a)
  a.hp=Math.max(0,a.hp-damage)
  a.hurt=g.t;a.stun=g.t+340
  cancel(a);sound(g,a,water?'splash':'impact')
  if(a.hp===0||water) {
    a.hp=0;a.wet=water;a.down=g.t+(water?26000:37000)
    if(a.bag.length)loose(g,a.zone,a.pos,a.bag.pop())
    if(water) {
      a.bank=[...a.pos]
      if(flooded(...a.pos))a.pos=[a.pos[0],2.96]
    }
    mark(g,a,a.pos,a.zone,water?'Throw a line':'Down')
    news(g,a.name,(water?'Overboard at ':'Down at ')+locationOf(a)+'. I need help!')
  }
}
function revive(g,a,p) {
  if(!p?.online||!p.down||p.out||p.carried!=null||gap(a,p)>(p.wet?6.6:1.9))return
  const aid=take(a,'aid')
  record(g,'rescue',a.name+(p.wet?' pulled ':' revived ')+p.name+(p.wet?' from the water.':'.'))
  if(p.wet){p.pos=[...a.pos];p.bank=null}
  p.hp=aid?85:42;p.energy=66;p.warm=Math.max(p.warm,55)
  p.down=0;p.wet=false;p.boost=g.t+2600
  if(a.id>=capacity)a.aidAgain=g.t+46000
  g.marks=g.marks.filter(m=>m.id!==p.id)
  news(g,a.name,'Got '+p.name+' back on their feet.')
  sound(g,p,'recover',720)
}
function carry(g,a) {
  if(a.lift!=null){dropPerson(g,a);return}
  const p=closest(a,everyone(g).filter(p=>p.down&&!p.wet&&p.carried==null&&!p.out&&sees(g,a,p)),1.72)
  if(!p)return tell(g,a,'Get close to a fallen friend. E throws a line to someone overboard.')
  a.lift=p.id;p.carried=a.id;p.pos=[...a.pos];cancel(a)
  g.marks=g.marks.filter(m=>m.id!==p.id)
  tell(g,a,'Carrying '+p.name+' · R to put down')
}
function hound(g,pos,zone=town,wait=0) {
  if(g.dogs.length>=5||!onFloor(zone,pos))return
  g.dogs.push({id:++g.serial,zone,pos:[...pos],origin:[...pos],facing:[1,0],path:[],dir:[0,0],speed:0,stride:0,
    hp:60,stun:0,wind:0,leap:0,until:g.t+wait,think:0,target:null,dies:g.t+85000})
  sound(g,{zone,pos},'snarl',980)
}
function hurtDog(g,d,damage,dir,stun=460) {
  d.hp-=damage;d.stun=g.t+stun;d.wind=0;d.leap=0;d.speed=0;d.path=[]
  for(let i=0;i<5;i++)d.pos=step(d.zone,d.pos,dir[0]*.105,dir[1]*.105,d.zone===town?g.bars:[])
  sound(g,d,d.hp<=0?'scatter':'hit')
}
function dogStep(g,d,ms) {
  if(d.hp<=0||d.stun>g.t||d.until>g.t){d.speed=0;return}
  if(d.wind) {
    if(g.t<d.wind)return
    d.wind=0;d.leap=g.t+236;d.path=[];d.dir=[...d.facing]
  }
  if(d.leap) {
    if(g.t<d.leap) {
      move(g,d,ms,9.4)
      const target=closest(d,everyone(g).filter(a=>active(a)&&a.roll<=g.t&&sees(g,d,a)),.86)
      if(!target)return
      hit(g,target,stage(g)>1?28:23)
    }
    d.leap=0;d.until=g.t+1150;d.dir=[0,0];d.speed=0
    return
  }
  if(g.t>=d.think) {
    d.think=g.t+390
    const people=everyone(g).filter(a=>active(a)&&sees(g,d,a,9)&&!visual(g,a.zone,a.pos))
    const victim=closest(d,people)
    if(victim) {
      const delta=unit(v(d.pos,victim.pos))
      if(gap(d,victim)<2.13) {
        d.facing=delta;d.wind=g.t+740;d.path=[];d.speed=0
        sound(g,d,'growl',590)
        return
      }
      d.path=plan(g,d,victim.pos)
    }else if(!d.path.length&&distance(d.pos,d.origin)>1.5) {
      d.path=plan(g,d,d.origin);d.think=g.t+1600
    }
  }
  if(d.path.length)move(g,d,ms,3.98)
  else d.speed=0
}
function aim(g,a,dir,people=false) {
  if(dir&&Math.hypot(...dir)>.05)return unit(dir)
  const p=closest(a,(people?g.crew:g.dogs).filter(d=>d!==a&&d.hp>0&&sees(g,a,d)),people?2:11)
  return p?unit(v(a.pos,p.pos)):a.facing
}
function swing(g,a,dir,push=false) {
  if(a.readyAt>g.t||a.roll>g.t)return
  if(a.energy<12)return tell(g,a,'Out of breath')
  const heading=aim(g,a,dir,push)
  a.facing=heading;a.swing=g.t+350;a.readyAt=g.t+505;a.energy-=12;a.job=null
  sound(g,a,'swing',310,plus(a.pos,heading,1.66))
  const struck=p=>gap(a,p)<1.98&&dot(heading,unit(v(a.pos,p.pos)))>.15&&sees(g,a,p)
  for(const d of g.dogs)if(d.hp>0&&struck(d))hurtDog(g,d,34,heading)
  if(!push)return
  const p=closest(a,g.crew.filter(p=>p!==a&&active(p)&&struck(p)))
  if(!p)return tell(g,a,'Face a survivor within two metres to shove.')
  p.stun=g.t+2200;p.goal=null;p.think=p.stun
  cancel(p);sound(g,p,'hit')
  if(p.bag.length)loose(g,p.zone,p.pos,p.bag.pop())
  for(let i=0;i<4;i++)p.pos=step(p.zone,p.pos,heading[0]*.13,heading[1]*.13,p.zone===town?g.bars:[])
  tell(g,a,p.name+' staggered · Q to restrain')
}
function fire(g,a,dir,slot) {
  if(a.readyAt>g.t||a.roll>g.t)return
  const throwing=slot!=null
  if(throwing&&!a.bag[slot])return tell(g,a,'That pocket is empty.')
  if(!throwing&&!a.rounds)return tell(g,a,'No flares. Craft more with tools at the boathouse.')
  const heading=aim(g,a,dir)
  a.facing=heading;a.swing=g.t+345;a.readyAt=g.t+630;a.job=null
  const item=throwing?a.bag.splice(slot,1)[0]:null
  if(!throwing)a.rounds--
  const range=throwing?6:11.5
  g.shots.push({id:++g.serial,pos:[...a.pos],land:[...a.pos],from:a.id,zone:a.zone,dir:heading,item,range,remain:range})
  sound(g,a,throwing?'swing':'shot',280,plus(a.pos,heading,1.2))
}
function projectile(g,s,ms) {
  const d=Math.min(s.remain,(s.item?9:17)*ms/1000)
  const next=plus(s.pos,s.dir,d)
  const clear=sight(s.zone,s.pos,next)
  s.remain=clear?s.remain-d:0
  if(clear)s.pos=next
  if(onFloor(s.zone,s.pos))s.land=s.pos
  const dog=closest(s,g.dogs.filter(d=>d.hp>0&&sees(g,s,d,1)),.77)
  const mate=closest(s,everyone(g).filter(a=>a.id!==s.from&&active(a)&&sees(g,s,a,1)),.67)
  if(s.remain>0&&!dog&&!mate)return
  s.remain=0
  if(s.item) {
    if(dog)hurtDog(g,dog,34,s.dir,1350)
    if(mate&&mate.bag.length<3&&!dog) {
      mate.bag.push(s.item);tell(g,mate,'Caught '+items[s.item].name)
      tell(g,actor(g,s.from),mate.name+' caught it.')
    }else loose(g,s.zone,s.land,s.item)
    sound(g,s,'toss')
  }else{
    sound(g,s,'fire',6200)
    for(const d of g.dogs)if(gap(s,d)<2.5&&sight(s.zone,s.pos,d.pos))hurtDog(g,d,80,s.dir)
    for(const p of g.crew)if(gap(s,p)<1.85&&active(p)&&sight(s.zone,s.pos,p.pos)) {
      p.stun=g.t+3150;p.goal=null;cancel(p)
    }
  }
}
function dodge(g,a,dir) {
  if(a.rollAgain>g.t||a.lift!=null)return
  if(a.energy<22)return tell(g,a,'Dodge needs 22 stamina.')
  const heading=dir&&Math.hypot(...dir)>.04?unit(dir):a.speed?a.facing:aim(g,a,null)
  cancel(a);a.energy-=22;a.roll=g.t+335;a.rollAgain=g.t+910;a.dir=[...heading];a.facing=heading
  sound(g,a,'dash',310)
}


// Interaction targets are always computed here, including rescues and cuffs.
// Requests name an action, never an identity, item, timer or successful hit.
function pick(g,a,thing) {
  if(!thing||!g.loot.includes(thing)||gap(a,thing)>1.65||!sees(g,a,thing))return
  const label=items[thing.item].name
  thing.closed=false
  if(thing.item==='flare'&&a.rounds<5) {
    a.rounds=Math.min(6,a.rounds+2)
  }else if(a.bag.length>=3) {
    return tell(g,a,'Pack full · Choose a pocket to swap for '+label+'.')
  }else a.bag.push(thing.item)
  g.loot.splice(g.loot.indexOf(thing),1)
  sound(g,a,'loot')
  tell(g,a,label+' · '+items[thing.item].note)
}
function useItem(g,a,i) {
  const item=a.bag[i]
  if(!item)return tell(g,a,'Empty pocket')
  if(item==='tools')return build(g,a)
  if(item==='fuel'||item==='cell') {
    if((item==='fuel'&&near(a,TANK,1.96))||(item==='cell'&&near(a,TOWER,1.96)))return interact(g,a)
    return tell(g,a,items[item].note)
  }
  if(item==='food') {
    a.warm=100;a.energy=100;a.hp=Math.min(100,a.hp+14)
    tell(g,a,'Warmed up · Stamina restored')
  }
  if(item==='aid'){
    if(a.hp>=100)return tell(g,a,'Health full · Save it for a rescue.')
    a.hp=Math.min(100,a.hp+58)
    tell(g,a,'Wounds treated')
  }
  if(item==='flare'){
    if(a.rounds>=6)return tell(g,a,'Flare gun full')
    a.rounds=Math.min(6,a.rounds+2)
  }
  a.bag.splice(i,1)
  sound(g,a,'recover')
}
function buildLabel(g,a) {
  if(near(a,HOME,1.68)&&stage(g)<3)return 'Craft 3 flares'
  if(near(a,[7.54,.9],1.68)&&g.door<=g.t)return 'Barricade door · 30s'
  if(near(a,TANK,2)&&g.sealed<=g.t)return 'Padlock fuel · 75s'
  if(a.zone==='ship'&&!g.security&&distance(a.pos,STARBOARD)<1.9)return 'Shield engine'
  return 'Set a snare'
}
function build(g,a,expected) {
  const what=buildLabel(g,a)
  // A crewmate can secure the same fitting while this command is in flight.
  // Never turn a stale padlock or shield request into an accidental snare.
  if(expected!==undefined&&expected!==what)return tell(g,a,'That action changed. You kept your tools.')
  if(!has(a,'tools'))return tell(g,a,'Find tools in a supply case.')
  if(what==='Craft 3 flares'&&a.rounds>=6)return tell(g,a,'Flare gun full.')
  if(what==='Shield engine'&&!has(a,'cell'))return tell(g,a,'Engine shield needs tools and a battery.')
  if(what==='Set a snare'&&g.traps.length>=6)return tell(g,a,'Six snares already in play.')
  take(a,'tools')
  if(what==='Craft 3 flares')a.rounds=Math.min(6,a.rounds+3)
  else if(what.startsWith('Barricade'))g.door=g.t+30000
  else if(what.startsWith('Padlock')) {
    g.sealed=g.t+75000
    record(g,'crew',a.name+' padlocked the shipyard tank for 75 seconds.')
    news(g,a.name,'Tank locked for 75 seconds. Fuel can still go in.')
  }
  else if(what==='Shield engine') {
    take(a,'cell');g.security=true;g.breach=0
    record(g,'crew',a.name+' shielded the engine with a battery and tools.')
    news(g,a.name,'Engine shielded. We can sail with anyone aboard.')
  }else g.traps.push({id:++g.serial,pos:[...a.pos],zone:a.zone,until:g.t+65000})
  tell(g,a,what+' · Tools used');sound(g,a,'build')
}
function doorAt(g,a) {
  return doors.find(d=>(d.zone!=='ship'||stage(g)===4)&&
    (a.zone===town?near(a,ramp(g,d),1.44):d.zone===a.zone&&distance(a.pos,d.back)<1.55))
}
function rescueTarget(g,a) {
  return closest(a,everyone(g).filter(p=>p.down&&!p.out&&p.carried==null&&gap(a,p)<(p.wet?6.55:1.75)&&sees(g,a,p,6.6)))
}
function supplyAt(g,a) {
  return closest(a,g.loot.filter(p=>gap(a,p)<1.52&&sees(g,a,p)))
}
function nearbyLoot(g,a) {
  const l=supplyAt(g,a)
  if(!l)return null
  return {kind:'loot',label:l.closed?'Search case':'Take '+items[l.item].name,ms:l.closed?540:0,target:l.id}
}
function swapOffer(g,a) {
  if(a.bag.length!==3||!active(a)||a.job)return null
  const l=supplyAt(g,a)
  if(!l||l.closed||l.item==='flare'&&a.rounds<5)return null
  return l
}
function swap(g,a,slot,offer) {
  // Recheck the same visible object. A partner can take it while the picker
  // is open. Never exchange for a different object or reveal a closed case.
  const l=swapOffer(g,a)
  if(!l||l.id!==offer)return tell(g,a,'That supply is no longer available.')
  const old=a.bag[slot]
  if(old===l.item)return tell(g,a,'Those are the same item.')
  g.loot.splice(g.loot.indexOf(l),1)
  loose(g,l.zone,l.pos,old)
  a.bag[slot]=l.item
  sound(g,a,'loot')
  tell(g,a,'Took '+items[l.item].name+' · Left '+items[old].name)
}
function context(g,a) {
  const down=rescueTarget(g,a)
  if(down)return {kind:'rescue',label:(down.wet?'Throw line to ':'Revive ')+down.name,target:down.id,ms:down.wet?1250:has(a,'aid')?850:2450}
  const choice=(kind,label,ms=0,target=null)=>({kind,label,ms,target})
  if(a.zone==='ship') {
    if(g.departure&&(distance(a.pos,PORT)<1.64||distance(a.pos,STARBOARD)<1.64))
      return choice('abort','Stop departure',670)
    if(distance(a.pos,PORT)<1.64)return choice('line','Release bow line',970,0)
    if(distance(a.pos,STARBOARD)<1.64)return choice('line','Release stern line',970,1)
  }
  if(near(a,TOWER,1.96)&&!g.light&&has(a,'cell'))return choice('light','Connect battery',1550)
  if(near(a,TANK,1.96)&&has(a,'fuel')&&g.fuel<2)return choice('fuel','Load fuel',1100)
  if(near(a,[7.54,.9],1.55)&&g.door>g.t)return choice('unbar','Remove barricade',1150)
  const d=doorAt(g,a)
  if(d&&g.locked.has(d.zone))return choice('break','Pry shutters open',has(a,'tools')?850:4350,d.id)
  if(d) {
    if(d.id==='ship'&&a.zone===town&&!ready(g))return choice('hint','Ferry needs light and 2 fuel')
    return choice('door',a.zone===town?(d.id==='ship'?'Board ferry':'Enter '+d.name):'Exit to '+(d.zone==='drain'?d.name:'harbor'),0,d.id)
  }
  const signal=ready(g)&&!g.boost&&stage(g)<4&&(near(a,HOME,1.7)||near(a,TOWER,1.96)||near(a,TANK,1.96))
  if(signal&&a.rounds)return choice('fast','Call early · 1 flare · Storm 5×',1950)
  const stash=nearbyLoot(g,a)
  if(stash)return stash
  if(a.zone===town)for(const i of g.broken)if(near(a,bridges[i].pos,2.52))
    return has(a,'tools')?choice('repair','Rebuild '+bridges[i].name,2100,i):choice('hint','Tools needed to rebuild')
  if(signal&&(!near(a,HOME,1.7)||stage(g)>=3))return choice('hint','Early call needs a flare')
  if(near(a,TOWER,1.96)&&!g.light)return choice('hint','Beacon needs one battery')
  if(near(a,TANK,1.96)&&g.fuel<2)return choice('hint','Tank needs '+(2-g.fuel)+' fuel')
  if(near(a,HOME,1.7)&&stage(g)<3)return choice('rest','Warm up by the stove',1300)
  const p=suspect(g,a)
  if(p)return choice('ask','Question '+p.name,0,p.id)
  return null
}
function work(g,a,job) {
  stop(a);a.notice=null;a.job={...job,since:g.t,end:g.t+job.ms}
  if(job.kind==='rescue'&&actor(g,job.target).wet)sound(g,a,'rope',job.ms,actor(g,job.target).pos)
}
function interact(g,a,collect=false,expected) {
  if(a.job){
    if(expected===undefined)cancel(a)
    return
  }
  const job=collect?nearbyLoot(g,a):context(g,a)
  // A moving guest can pass a door or another runner while the input is
  // in flight. Compare the prompt with the current authoritative choice.
  if(expected!==undefined&&expected!==(job?.label??''))return tell(g,a,'The action changed. Check the prompt and try again.')
  if(!job)return tell(g,a,'Move close to a case, a door or another survivor.')
  if(job.ms)work(g,a,job)
  else complete(g,a,job)
}
function cast(g,a,i) {
  if(g.departure)return
  if(!ready(g))return tell(g,a,'The beacon and both fuel cans are needed.')
  const peer=g.runners.find(p=>p!==a&&p.online&&!p.out)
  const other=g.lines[1-i]
  g.lines[i]={id:a.id,until:g.t+(peer?9200:15500)}
  sound(g,a,'bell')
  if(!other||other.until<=g.t||peer&&other.id===a.id) {
    news(g,a.name,(i?'Stern':'Bow')+' loose. '+(peer?'Someone take the other line!':'Get the other line!'))
    return
  }
  // The actual ramp stays down while the engines start. Stragglers and
  // the saboteur must get here on foot. Players have one last chance to
  // intercept someone or stop the launch at either capstan.
  g.departure=g.t+8200
  g.lines=g.lines.map(line=>({...line,until:g.departure}))
  const [bow,stern]=g.lines.map(line=>actor(g,line.id).name)
  record(g,'crew',bow===stern?bow+' freed both moorings.':bow+' released the bow line and '+stern+' released the stern.')
  news(g,'Pilot','Raising the ramp. Guard the stern engine until we pull away!')
}
function sail(g) {
  const thief=actor(g,g.mole)
  if(!g.runners.some(a=>a.online&&a.zone==='ship'&&!a.out)) {
    g.departure=0;g.lines=[null,null]
    news(g,'Pilot','No one at the helm. Board and release the lines again.')
  }else if(!g.security&&active(thief)&&thief.zone==='ship') {
    record(g,'sabotage',thief.name+' was free on board and cut the unprotected engine.')
    finish(g,false,'The saboteur sailed with you and cut the engine.')
  }else finish(g,true,'The ferry cleared the breakwater.')
}
function complete(g,a,job) {
  a.job=null
  const {kind,target}=job
  if(kind==='hint')tell(g,a,job.label)
  if(kind==='loot')pick(g,a,g.loot.find(x=>x.id===target))
  if(kind==='rescue')revive(g,a,actor(g,target))
  if(kind==='door'&&g.t>=a.lastDoor)cross(g,a,doors.find(x=>x.id===target))
  if(kind==='ask') {
    const p=actor(g,target)
    const memory=p.watch.at(-1)
    const line=p.report||memory?.text||'I came from '+(p.visited||place(p.zone,p.pos))+'.'
    message(g,a,p.name,line)
    tell(g,a,p.name+' · '+line,4600)
    if(p.bag.length&&p.reportAt<=g.t&&a.bag.length<3&&!p.cuffed) {
      const item=p.bag.shift()
      a.bag.push(item);message(g,a,p.name,'Here. Take my '+items[item].name.toLowerCase()+'.')
    }
  }
  if(kind==='break') {
    const zone=doors.find(d=>d.id===target).zone
    if(!g.locked.has(zone))return
    if(job.ms<1000&&!take(a,'tools'))return tell(g,a,'Tools missing. Pry again by hand.')
    g.locked.delete(zone);sound(g,a,'build')
  }
  if(kind==='unbar')g.door=0
  if(kind==='repair'&&g.broken.has(target)&&take(a,'tools'))repair(g,target)
  if(kind==='light'&&!g.light&&near(a,TOWER,2)&&take(a,'cell')) {
    record(g,'crew',a.name+' brought North light back on.')
    g.light=true;news(g,a.name,'North light is on. The ferry can find us.');sound(g,a,'bell')
  }
  if(kind==='fuel'&&g.fuel<2&&near(a,TANK,2)&&take(a,'fuel')) {
    g.fuel++;news(g,a.name,'Shipyard fuel · '+g.fuel+' of 2.');sound(g,a,'build')
    record(g,'crew',a.name+' loaded fuel at the shipyard ('+g.fuel+'/2).')
  }
  if(kind==='fast'&&ready(g)&&!g.boost&&a.rounds>0&&stage(g)<4) {
    record(g,'crew',a.name+' fired a flare to call the ferry early.')
    a.rounds--;sound(g,a,'fire',4000)
    g.boost=true;news(g,'Pilot','Coming in early. The squall will follow me in.')
    sound(g,a,'bell')
  }
  if(kind==='line'&&a.zone==='ship')cast(g,a,target)
  if(kind==='abort'&&g.departure) {
    g.departure=0;g.lines=[null,null]
    record(g,'crew',a.name+' stopped the launch.')
    news(g,a.name,'Stopped departure. Release both lines to try again.')
  }
  if(kind==='rest'&&stage(g)<3){a.hp=Math.min(100,a.hp+30);a.warm=a.energy=100;sound(g,a,'recover')}
  if(kind==='cuff') {
    const p=actor(g,target)
    if(p.cuffed===job.restrain)return
    if(gap(a,p)>2.24||p.out||p.down||!sees(g,a,p))return tell(g,a,'They slipped away. Stagger them first.')
    if(!p.cuffed&&cage(g))return tell(g,a,'Release '+cage(g).name+' first.')
    p.cuffed=job.restrain;p.goal=null;p.follow=null;cancel(p)
    if(p.cuffed)for(const item of p.bag.splice(0))loose(g,p.zone,p.pos,item)
    record(g,'crew',a.name+(p.cuffed?' restrained ':' released ')+p.name+' at '+locationOf(p)+'.')
    news(g,a.name,(p.cuffed?'Restrained ':'Released ')+p.name+' at '+place(p.zone,p.pos)+'.')
    for(const r of g.runners)r.sightings.set(p.id,{where:place(p.zone,p.pos),t:g.t,note:p.cuffed?'held':'released'})
    sound(g,p,'build')
  }
  if(kind==='sabotage'||kind==='assist'||kind==='ambush'||kind==='pump')crewAction(g,a,job)
}
function suspect(g,a) {
  // If two crew members are shoulder to shoulder, prefer the one the
  // player is facing. Only a server-selected, nearby person can be held.
  const people=g.crew.filter(p=>!p.out&&!p.down&&gap(a,p)<=2.12&&sees(g,a,p))
  const score=p=>gap(a,p)-.31*dot(a.facing,unit(v(a.pos,p.pos)))
  return people.sort((x,y)=>score(x)-score(y))[0]
}
function cuff(g,a) {
  const p=suspect(g,a)
  if(!p)return tell(g,a,'Get within two metres. Push or flare to stop a runner.')
  if(!p.cuffed&&cage(g))return tell(g,a,'Only one set. Release '+cage(g).name+' first.')
  work(g,a,{kind:'cuff',target:p.id,restrain:!p.cuffed,label:(p.cuffed?'Release ':'Restrain ')+p.name,ms:810})
}


// Witnesses only remember nearby, visible actions. Reports can travel by
// radio, but a distant player never gets an invisible actor's position.
function remember(g,p,text,announce=false) {
  p.watch.push({text,t:g.t})
  if(p.watch.length>6)p.watch.shift()
  if(announce&&p.voice<=g.t) {
    news(g,p.name,text);p.voice=g.t+12300
  }
}
function witness(g,a,action) {
  for(const p of everyone(g)) {
    if(p===a||!active(p)||!sees(g,p,a,7.15))continue
    const location=place(a.zone,a.pos)
    const close=gap(a,p)<(p.id<capacity?(fog(g)?3:5.25):fog(g)?1.8:3.5)
    const text=close?a.name+' '+action+' at '+location+'.':
      'A '+colors[a.id-capacity]+' coat was near '+location+'.'
    if(p.id<capacity)message(g,p,'Seen',text)
    else remember(g,p,text,true)
  }
}
function observe(g,a) {
  // Save an observation on first meeting, with a cooldown for each pair.
  for(const p of g.crew) {
    if(p===a||!active(p)||!sees(g,a,p,4))continue
    const location=place(p.zone,p.pos)
    if(a.witnessed.has(p.id+location))continue
    a.witnessed.add(p.id+location)
    remember(g,a,'I saw '+p.name+' at '+location+'.')
    a.lastMet=p.id
  }
  for(const [i,[zone,x,z]] of caches.entries()) {
    if(a.seen.has(i)||!sees(g,a,{zone,pos:[x,z]},3.7))continue
    if(!g.loot.some(l=>l.closed&&l.zone===zone&&distance(l.pos,[x,z])<.1))a.seen.add(i)
  }
}
function notebook(g,a) {
  // Only short-range observations are kept for the local player. Once a
  // coat disappears into fog, its old location stays until the next sighting.
  if(a.noted>g.t||!active(a))return
  a.noted=g.t+420
  for(const p of g.crew) {
    if(p.out||!sees(g,a,p,4.7))continue
    const note=p.cuffed?'held':p.down?'down':p.job?'working':has(p,'fuel')?'with fuel':''
    a.sightings.set(p.id,{where:locationOf(p),t:g.t,note})
  }
}
function crewAction(g,a,job) {
  const {target}=job
  if(job.kind==='pump') {
    if(g.primed||g.security||a.zone!=='ship'||distance(a.pos,STARBOARD)>1.9)return
    g.primed=true
    if(g.breach)g.breach+=12000
    record(g,'rescue',a.name+' primed the bilge pump, buying 12 seconds against a leak.')
    news(g,'Pilot','Bilge pump running. We have 12 extra seconds if the hose is cut.')
    sound(g,a,'build')
  }else if(job.kind==='assist') {
    const item=a.bag.shift()
    if(!item)return
    loose(g,a.zone,a.pos,item)
    if(a.voice<=g.t) {
      news(g,a.name,items[item].name+' at '+place(a.zone,a.pos)+'. Take it.')
      a.voice=g.t+27000
    }
    a.wait=g.t+2200;a.restUntil=g.t+31000+g.draw(20)*1000
  }else if(job.kind==='ambush') {
    const p=actor(g,target)
    if(active(p)&&gap(a,p)<2.13&&sees(g,a,p)) {
      record(g,'sabotage',a.name+' swung a hook at '+p.name+' at '+locationOf(p)+'.')
      hit(g,p,48)
      witness(g,a,'swung a hook')
      sound(g,a,'swing',310,p.pos)
    }
    a.alert=g.t+9500;g.plot=g.t+26000
  }else{
    // A real, interruptible visit is required. If a witness arrives while
    // the thief is busy, they can see what happened or stop it with a shove.
    let action
    if(target==='tank'&&near(a,TANK,1.5)&&g.fuel>0&&g.sealed<=g.t&&a.bag.length<3) {
      g.fuel--;a.bag.push('fuel');a.stolen=true
      action='took a fuel can'
      news(g,'Tank gauge','A can is missing. '+g.fuel+' of 2 left. Lock the tank with tools.')
    }else if(target==='beacon'&&near(a,TOWER,1.5)&&g.light) {
      g.light=false
      loose(g,town,[12.19,-16.52],'cell')
      action='pulled the battery'
      news(g,'Pilot','I lost the beacon. Reconnect the battery at North light.')
    }else if(typeof target==='number'&&!g.broken.has(target)&&near(a,bridges[target].pos,2.38)) {
      action='cut the mooring'
      closeBridge(g,target)
    }else if(target==='motor'&&a.zone==='ship'&&distance(a.pos,STARBOARD)<1.9&&!g.security) {
      const seconds=g.primed?40:28
      action='cut the fuel hose';g.breach=g.t+seconds*1000
      news(g,'Engine','Hose cut! Restrain the culprit or shield the engine in '+seconds+'s.')
    }
    if(action) {
      const where=typeof target==='number'?bridges[target].name:target==='motor'?'the stern':target==='tank'?'the shipyard':'North light'
      record(g,'sabotage',a.name+' '+action+' at '+where+'.')
      g.strikes++;witness(g,a,action);sound(g,a,'cut',630)
      const other=a.lastMet==null?null:actor(g,a.lastMet)
      a.reportAbout=other?.name
      a.report=other?other.name+' '+action+' at '+place(a.zone,a.pos)+'.':'I just got here. Try the tunnel.'
      a.reportAt=g.t+2500
      a.alert=g.t+9600
    }
    g.plot=g.t+(action?38500+g.draw(12)*1000:5800)
  }
  a.goal=null;a.think=g.t+250
}
function walkTo(g,a,pos,goal,pace=2.53) {
  if(distance(a.pos,pos)<.68) {stop(a);a.goal=goal;return true}
  if(!a.path.length||distance(a.path.at(-1),pos)>.91) {
    a.path=plan(g,a,pos)
    if(!a.path.length){a.goal=null;a.think=g.t+1150;return false}
  }
  a.goal=goal;a.pace=pace
  return false
}
function toZone(g,a,zone) {
  if(a.zone===zone)return true
  const exits=doors.filter(d=>d.zone===(a.zone===town?zone:a.zone))
  const door=exits.sort((p,q)=>distance(a.pos,a.zone===town?p.pos:p.back)-distance(a.pos,a.zone===town?q.pos:q.back))[0]
  if(!door)return false
  if(walkTo(g,a,a.zone===town?ramp(g,door):door.back,'door',3.31)) {
    if(g.locked.has(door.zone))work(g,a,{kind:'break',target:door.id,ms:4350})
    else if(g.t>=a.lastDoor)cross(g,a,door)
  }
  return false
}
function supplyReport(g,a,pos,what) {
  // Truthful and invented leads use the same radio and chart language.
  const text='Found '+what+' at '+place(town,pos)+'. Can someone collect it?'
  news(g,a.name,text)
  mark(g,a,pos,town,'Supplies')
  return text
}
function gossip(g,a) {
  if(a.report&&a.reportAt&&g.t>=a.reportAt) {
    news(g,a.name,a.report);a.reportAt=0;a.voice=g.t+16000
    if(a.id===g.mole)record(g,'lie',a.name+(a.reportAbout?' framed '+a.reportAbout:' lied on the radio')+'. “'+a.report+'”')
    const witness=a.reportAbout&&g.crew.find(p=>p!==a&&active(p)&&p.watch.some(w=>w.t>g.t-14500&&w.text.includes(a.reportAbout)))
    if(witness) {
      const memory=witness.watch.findLast(w=>w.text.includes(a.reportAbout))
      remember(g,witness,'Wait. '+memory.text,true)
    }
  }
  if(a.id===g.mole&&a.bait<=g.t&&stage(g)<4&&!a.stolen&&!a.reportAt) {
    a.bait=g.t+57000+g.draw(21)*1000
    const sites=[4,7,9,10,11,3]
    a.lure=caches[sites[g.draw(sites.length)]].slice(1)
    a.lureUntil=g.t+14500
    a.report=supplyReport(g,a,a.lure,g.fuel<2?'fuel':'medkit')
    record(g,'lie',a.name+' set a lure. “'+a.report+'”')
    a.reportAt=0
  }
}
function attempt(g,a,target,pos) {
  if(!walkTo(g,a,pos,'check',3.23))return true
  const watched=g.runners.some(p=>active(p)&&sees(g,a,p,5.75))
  if(watched&&target!=='motor'&&g.t<g.plot+16500) {
    a.wait=g.t+850
    a.facing=[-1,0]
    return true
  }
  work(g,a,{kind:'sabotage',target,ms:target==='motor'?3200:2150})
  return true
}
function service(g,a,cut) {
  // The first volunteer calls out a job that either side can perform.
  // Other deckhands hear the same claim. A shove interrupts either job.
  if(g.security||!cut&&g.primed)return false
  const assigned=g.volunteer
  if(assigned&&assigned.until>g.t&&assigned.id!==a.id&&!cut)return false
  if(distance(a.pos,STARBOARD)<2.8&&(!assigned||assigned.until<=g.t)) {
    g.volunteer={id:a.id,until:g.t+5200}
    news(g,a.name,'I’ll check the pump at the stern.')
  }
  if(cut)return attempt(g,a,'motor',STARBOARD)
  if(walkTo(g,a,STARBOARD,'check',3.23))work(g,a,{kind:'pump',ms:3200})
  return true
}
function plot(g,a) {
  // A free saboteur wants passage too. They get the same radio warning
  // as everyone else and need time to reach the right pier.
  if(ready(g)&&stage(g)===4) {
    if(!toZone(g,a,'ship'))return true
    if(g.breach) {
      walkTo(g,a,[-2.2,1.34],'board')
      return true
    }
    if(!g.security&&g.t>=a.wait) {
      a.patient??=Boolean(g.draw(2))
      const guarded=g.runners.some(p=>active(p)&&sees(g,a,p)&&distance(p.pos,STARBOARD)<3.35)
      // Some impostors help with the pump under observation, then wait
      // for a gap in the guard or make their move as the ramp rises.
      if(!a.patient||!guarded||g.departure&&g.departure-g.t<4500)return service(g,a,true)
    }
    return false
  }
  if(ready(g)&&stage(g)===3&&g.storm>=398000) {
    if(toZone(g,a,town))walkTo(g,a,(g.north?wharf:berth)[a.id-capacity],'board',4.4)
    return true
  }
  if(a.stolen&&has(a,'fuel')) {
    if(!toZone(g,a,town))return true
    if(walkTo(g,a,[-11.25,10.97],'haul',3.45)) {
      take(a,'fuel');a.stolen=false;loose(g,town,a.pos,'fuel')
      record(g,'sabotage',a.name+' hid the stolen fuel at '+locationOf(a)+'.')
      witness(g,a,'hid a can')
    }
    return true
  }
  a.stolen=false
  if(a.alert>g.t&&a.zone===town) {
    const escape=a.pos[1]<0?[-10.35,1.85]:[7.06,-9.35]
    walkTo(g,a,escape,'run',5.38)
    return true
  }
  const victim=closest(a,g.runners.filter(p=>active(p)&&sees(g,a,p)),4.8)
  const isolated=victim&&!everyone(g).some(p=>p!==a&&p!==victim&&active(p)&&sees(g,a,p,5.8))
  if(isolated&&g.t>g.plot-8000&&(a.lureUntil>g.t||stage(g)>1)) {
    if(gap(a,victim)<=1.44||walkTo(g,a,victim.pos,'run',4.85)) {
      a.facing=unit(v(a.pos,victim.pos))
      work(g,a,{kind:'ambush',target:victim.id,ms:1150})
      sound(g,a,'growl',750)
    }
    return true
  }
  if(g.t<g.plot) {
    if(a.lureUntil>g.t&&a.zone===town){walkTo(g,a,a.lure,'help',3.45);return true}
    return false
  }
  if(!toZone(g,a,town))return true
  if(g.fuel>0&&g.sealed<=g.t&&a.bag.length<3)return attempt(g,a,'tank',TANK)
  if(g.light&&g.strikes>0)return attempt(g,a,'beacon',TOWER)
  // Cut from the far side after crossing the chosen span.
  if(a.cut==null||g.broken.has(a.cut)) {
    const candidates=stage(g)<2&&g.broken.size>=2?[]:[0,1,2].filter(i=>!g.broken.has(i))
    if(!candidates.length){g.plot=g.t+18000;return false}
    a.cut=candidates[g.draw(candidates.length)]
    a.side=a.pos[0]>bridges[a.cut].pos[0]?-1:1
  }
  const [x,z]=bridges[a.cut].pos
  return attempt(g,a,a.cut,[x+a.side*2.08,z])
}
function findHelp(g,a) {
  if(a.aidAgain>g.t)return false
  const signals=g.marks.filter(m=>m.until>g.t&&['Throw a line','Down'].includes(m.label))
  const seen=everyone(g).filter(p=>p.down&&!p.out&&p.carried==null&&sees(g,a,p))
  const p=closest(a,seen)||actor(g,signals.find(m=>m.id<capacity||distance(m.pos,a.pos)<10)?.id)
  if(!p||p.out||p.carried!=null||!p.down)return false
  if(a.zone!==p.zone&&p.id>=capacity)return false
  if(!toZone(g,a,p.zone))return true
  if(gap(a,p)<(p.wet?6.48:1.55)&&sees(g,a,p,6.52)) {
    work(g,a,{kind:'rescue',target:p.id,ms:p.wet?1250:has(a,'aid')?850:2450})
  }else {
    const bank=p.bank||p.pos
    const span=g.bars.find(b=>distance(b,bank)<b[2])
    const approach=span?[span[0]+Math.sign(a.pos[0]-span[0]||1)*1.72,span[1]]:bank
    walkTo(g,a,approach,'help',3.42)
  }
  return true
}
function patrol(g,a) {
  if(!toZone(g,a,town))return
  const posts=patrols[a.id-capacity]
  const next=posts[a.post%posts.length]
  if(walkTo(g,a,next,'patrol',2.52)) {
    a.post++;a.wait=g.t+3300+g.draw(5)*1000
    if(g.t>=a.nextReport&&a.voice<=g.t) {
      const supply=closest(a,g.loot.filter(l=>sees(g,a,l)),4)
      const latest=a.watch.findLast(w=>g.t-w.t<29000)
      if(supply) {
        const label=supply.closed?'a case':items[supply.item].name.toLowerCase()
        supplyReport(g,a,supply.pos,label)
      }else if(latest)news(g,a.name,latest.text)
      a.nextReport=g.t+63000+g.draw(45)*1000
    }
  }else if(!a.path.length)a.post++
}
function gather(g,a) {
  if(a.bag.length) {
    if(!toZone(g,a,town))return
    const destination=stage(g)<3?shelf[a.id-capacity]:berth[a.id-capacity]
    if(walkTo(g,a,destination,'haul',2.45))work(g,a,{kind:'assist',ms:840})
    return
  }
  if(g.t<a.restUntil||a.searches>=2)return patrol(g,a)
  if(a.cache==null||a.seen.has(a.cache)) {
    // All seats can see the same case symbols. No one can inspect a
    // sealed case, another pack, or a distant opening when choosing.
    // Crew salvage the exposed docks, then patrol their own routes.
    // A costly indoor expedition and the final handoff belong to players.
    const options=caches.map((_,i)=>i).filter(i=>caches[i][0]===town&&!a.seen.has(i)&&i!==0)
    if(!options.length)return patrol(g,a)
    a.cache=options[(g.draw(options.length)+(a.id-capacity)*3+6)%options.length]
  }
  const [zone,x,z]=caches[a.cache]
  if(!toZone(g,a,zone))return
  if(!walkTo(g,a,[x,z],'search',2.42))return
  const t=g.loot.find(l=>l.zone===zone&&l.closed&&gap(a,l)<.76)
  a.seen.add(a.cache)
  if(t){a.searches++;work(g,a,{kind:'loot',ms:540,target:t.id})}
}
function think(g,a) {
  a.think=g.t+435+g.draw(8)*35
  const here=place(a.zone,a.pos)
  if(here!==a.here){a.visited=a.here;a.here=here}
  observe(g,a);gossip(g,a)
  const danger=closest(a,g.dogs.filter(d=>d.hp>0&&sees(g,a,d)),3.85)
  if(danger) {
    if(danger.wind&&gap(a,danger)<1.95&&a.energy>21&&a.rollAgain<=g.t) {
      dodge(g,a,unit(v(danger.pos,a.pos)))
    }else if(gap(a,danger)<1.95) {
      stop(a);swing(g,a,unit(v(a.pos,danger.pos)))
    }else if(a.rounds>0&&a.hp<53)fire(g,a,unit(v(a.pos,danger.pos)))
    else walkTo(g,a,danger.pos,'defend',3.3)
    return
  }
  if(a.id===g.mole&&plot(g,a))return
  if(a.wait>g.t)return
  if(findHelp(g,a))return
  if(stage(g)===4&&ready(g)) {
    if(toZone(g,a,'ship')&&!service(g,a,false))walkTo(g,a,[[-3.5,-1.34],[3.32,1.75],[-2.2,1.34],[1.84,-1],[.2,.37]][a.id-capacity],'board')
    return
  }
  if(stage(g)===3&&ready(g)&&g.storm>=396000) {
    if(toZone(g,a,town))walkTo(g,a,(g.north?wharf:berth)[a.id-capacity],'board',3.4)
    return
  }
  const leader=actor(g,a.follow)
  if(a.follow!=null&&active(leader)&&g.t<a.followUntil) {
    const marker=g.marks.find(m=>m.id===leader.id)
    if(sees(g,a,leader)) {
      if(gap(a,leader)>2.25)walkTo(g,a,leader.pos,'help',3.45)
      else stop(a)
    }else if(marker&&toZone(g,a,marker.zone))walkTo(g,a,marker.pos,'help',3.4)
    return
  }
  a.follow=null
  gather(g,a)
}


function weather(g,before) {
  const phase=stage(g)
  if(phase!==before) {
    if(phase===1) {
      g.nextFront=g.t+4100
      news(g,'Pilot','Power failure. Flares light the fog. Stay clear of the white water.')
    }
    if(phase===2) {
      g.north=!!g.draw(2)
      news(g,'Mayday','Flood tide! Dodge the surge or leave the low road.')
      const spans=[0,1,2].filter(i=>!g.broken.has(i))
      if(spans.length)closeBridge(g,spans[g.draw(spans.length)])
      for(const a of everyone(g))if(['house','store'].includes(a.zone))g.locked.add(a.zone)
      news(g,'Pilot',g.north?'Wind shift! Landing at Trawler wharf in the north.':'Southern approach clear. Meet me at the shipyard.')
    }
    if(phase===3) {
      news(g,'Mayday','Boathouse is flooding. Gather at '+landingName(g.north)+'!')
      hound(g,g.north?[6.25,-9.6]:[15.06,12.2],town,2150)
      hound(g,g.north?[1.73,-11.66]:[9.85,13.86],town,3200)
    }
    if(phase===4) {
      record(g,'crew','The ferry docked at '+landingName(g.north)+'.')
      news(g,'Pilot','Ferry docked at '+landingName(g.north)+'. Stop the saboteur before you cast off!')
    }
    for(const a of g.runners)sound(g,a,'thunder',1100)
  }
  if(g.t>=g.pulse) {
    g.crest=g.t
    g.pulse=g.t+(phase<2?32000:19200)
    for(const p of everyone(g)) {
      if(!active(p)||p.zone!==town||!flooded(...p.pos))continue
      if(phase>=2)hit(g,p,58,true)
      else hit(g,p,19)
    }
  }
  breakers(g)
  if(g.t>=g.nextPack) {
    const points=[[-13.43,3.54],[15.11,-7.12],[15.04,12.77],[-10.83,-2.16],[-1.31,13.2],[11.62,-14.54]]
    const options=shuffled(g,points).filter(pos=>everyone(g).every(a=>a.zone!==town||distance(a.pos,pos)>2.35))
    if(options.length)hound(g,options[0],town,480)
    if(phase>=2&&options.length>1)hound(g,options[1],town,950)
    g.nextPack=g.t+22000+g.draw(12)*850
  }
  if(g.t>=g.nextDrift) {
    const available=shuffled(g,caches).filter(([zone,x,z])=>!g.loot.some(l=>l.zone===zone&&distance(l.pos,[x,z])<.9))
    const refill=[g.fuel<2?'fuel':'food',g.light?'tools':'cell',g.draw(2)?'aid':'flare']
    for(const [zone,x,z] of available.slice(0,3))loose(g,zone,[x,z],refill.pop(),true)
    if(available.length)news(g,'Coast radio','Fresh salvage washed in. Look for sealed cases.')
    g.nextDrift=g.t+82000
  }
}
function breakers(g) {
  if(!fog(g))return
  if(!g.front&&g.t>=g.nextFront) {
    const exposed=g.runners.filter(p=>active(p)&&p.zone===town&&!inside(...p.pos))
    if(!exposed.length){g.nextFront=g.t+2350;return}
    const p=exposed[g.draw(exposed.length)]
    const pos=p.pos.map(n=>Math.round(n*2)/2)
    // At a quay the surf comes from the nearest stretch of open sea. A
    // projection shows its path before it reaches any character.
    const dir=pos[1]>5?[0,-1]:pos[1]<-4?[0,1]:[pos[0]>0?1:-1,0]
    g.front={pos,dir,when:g.t,age:0,met:new Set()}
    g.nextFront=g.t+(g.boost&&stage(g)<4?11000:17100)+g.draw(6)*1050
    sound(g,{zone:town,pos},'breaker',1960)
  }
  const f=g.front
  if(!f)return
  f.age=g.t-f.when
  if(f.age>surf.delay+surf.duration+320){g.front=null;return}
  for(const p of [...everyone(g),...g.dogs]) {
    if(p.zone!==town||inside(...p.pos)||f.met.has(p))continue
    const h=tideAt(f,p.pos)
    if(!h.inPath||h.impact>78||h.impact< -96)continue
    f.met.add(p)
    if(p.hp<=0)continue
    if(p.online===undefined) {hurtDog(g,p,46,f.dir,1370);continue}
    if(!active(p)||p.roll>g.t||p.boost>g.t)continue
    const edge=plus(p.pos,f.dir,1.52)
    const swept=ground(...edge)==null&&stage(g)>=2
    hit(g,p,stage(g)>1?34:24,swept)
    if(swept&&p.wet)p.pos=edge
    else if(!p.down)for(let i=0;i<8;i++)p.pos=step(town,p.pos,f.dir[0]*.15,f.dir[1]*.15,g.bars)
  }
}
function tickPerson(g,a,ms) {
  if(a.out||a.cuffed)return
  // Disconnecting conceals the runner, but the rescue clock still expires.
  if(a.down) {
    if(a.carried!=null) {
      const by=actor(g,a.carried)
      a.pos=[...by.pos];a.zone=by.zone
      a.down+=ms*.8
    }
    if(g.t>=a.down) {
      a.out=true;a.down=0
      record(g,'loss',a.name+' was lost at '+locationOf(a)+'.')
      if(a.carried!=null)dropPerson(g,actor(g,a.carried))
      for(const item of a.bag.splice(0))loose(g,a.zone,a.pos,item)
      news(g,'Mayday',a.name+' was lost to the storm.')
    }
    return
  }
  if(!a.online)return
  const warm=a.zone===town&&inside(...a.pos)
  const shelter=(warm&&stage(g)<3)||a.zone==='ship'
  if(shelter) {
    a.warm=Math.min(100,a.warm+ms*.012)
    a.hp=Math.min(100,a.hp+ms*.0028)
  }else if(a.zone===town) {
    a.warm=Math.max(0,a.warm-ms*(stage(g)>1?.00058:.00032))
    if(!a.warm)a.hp-=ms*.00062
    if(warm)a.hp-=ms*.0058
    if(a.hp<=0){a.boost=0;a.roll=0;hit(g,a,5);return}
  }
  if(a.id>=capacity&&a.hp<50&&has(a,'aid')&&!a.job)useItem(g,a,a.bag.indexOf('aid'))
  if(a.id>=capacity&&a.warm<35&&has(a,'food')&&!a.job)useItem(g,a,a.bag.indexOf('food'))
  if(a.stun>g.t||a.job) {
    if(a.job&&g.t>=a.job.end)complete(g,a,a.job)
    return
  }
  if(a.id>=capacity&&a.zone===town&&g.front&&a.energy>=22&&a.rollAgain<g.t) {
    const surf=tideAt(g.front,a.pos)
    if(surf.inPath&&surf.impact<255&&surf.impact>115&&g.front.age>=a.think-g.front.when) {
      dodge(g,a,[-g.front.dir[0],-g.front.dir[1]])
      a.think=g.t+520
    }
  }
  if(a.id>=capacity&&a.think<=g.t&&a.roll<=g.t)think(g,a)
  if(a.job||g.phase!=='playing')return
  const rolling=a.roll>g.t
  if(a.roll&&!rolling){a.roll=0;a.dir=[0,0]}
  if(!rolling&&a.id<capacity&&g.t>=a.until)a.dir=[0,0]
  const sprint=(a.id>=capacity?a.pace>3.5:a.run)&&a.energy>1&&a.lift==null
  const burden=(a.lift!=null?2.16:has(a,'fuel')?4.25:5.85)
  const pace=rolling?7.62:Math.min(burden,a.id>=capacity?Math.min(a.pace||2.5,sprint?5.85:3.45):sprint?5.85:3.45)
  const d=move(g,a,ms,pace)
  if(sprint&&d>.001&&!rolling){a.energy=Math.max(0,a.energy-ms*.015);a.pant=g.t+760}
  else if(!rolling&&a.pant<=g.t&&a.readyAt<g.t)a.energy=Math.min(100,a.energy+ms*.014)
}
function tick(g,ms) {
  const before=stage(g)
  g.t+=ms
  if(g.boost&&g.storm<LANDING)g.storm=Math.min(LANDING,g.storm+5*ms)
  else g.storm+=ms
  g.effects=g.effects.filter(e=>e.until>g.t)
  g.marks=g.marks.filter(m=>m.until>g.t)
  weather(g,before)
  for(const s of g.shots)projectile(g,s,ms)
  g.shots=g.shots.filter(s=>s.remain>0)
  for(const d of g.dogs)dogStep(g,d,ms)
  g.dogs=g.dogs.filter(d=>d.hp>0&&d.dies>g.t)
  for(const snare of g.traps) {
    const dog=closest(snare,g.dogs,.73)
    const p=closest(snare,g.crew.filter(active),.76)
    if(!dog&&!p)continue
    if(dog)hurtDog(g,dog,90,[0,0])
    else {cancel(p);p.stun=g.t+5600;p.goal=null}
    sound(g,snare,'cut');snare.until=0
  }
  g.traps=g.traps.filter(m=>m.until>g.t)
  for(const a of everyone(g)) {
    tickPerson(g,a,ms)
    if(g.phase!=='playing')return
  }
  makeRoom(g,ms)
  for(const r of g.runners)notebook(g,r)
  if(g.breach&&(!active(actor(g,g.mole))||g.security)) {
    g.breach=0;news(g,'Pilot','Leak isolated. Cast off now!')
  }
  if(g.breach&&g.breach<=g.t)finish(g,false,'The engine flooded before you could stop the leak.')
  else if(g.runners.every(a=>a.out))finish(g,false,'No players survived the storm.')
  else if(g.departure&&g.t>=g.departure)sail(g)
  else if(g.storm>=LIMIT)finish(g,false,'The last ferry missed the tide.')
}
function advance(g,now) {
  if(now<=g.last)return
  if(g.phase==='playing') {
    // Limit a simulation step to less than the radius of a person's boot.
    // Only the simulation host supplies time. Inputs carry no timestamp.
    while(g.last<now&&g.phase==='playing') {
      const ms=Math.min(40,now-g.last)
      g.last+=ms
      tick(g,ms)
    }
  }
  g.last=now
}
function vector(p) {
  check(Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<40))
  return Math.hypot(...p)>1?unit(p):p
}
const inputs={
  start:[],reset:[],stop:[],spectate:[],move:['dir','run'],go:['pos','run'],use:['expected'],order:[],cuff:[],carry:[],
  attack:['dir'],push:['dir'],shoot:['dir'],throw:['dir','slot'],dodge:['dir'],
  drop:['slot'],item:['slot'],build:['expected'],call:[],collect:['expected'],signal:['key'],flag:['note'],swap:['slot','offer']
}
function validate(input) {
  const t=input.type
  check(typeof t==='string'&&Object.hasOwn(inputs,t))
  check(Object.keys(input).every(k=>k==='type'||inputs[t].includes(k)))
  if(Object.hasOwn(input,'dir'))vector(input.dir)
  if(t==='move')check(Array.isArray(input.dir)&&typeof input.run==='boolean')
  if(t==='go') {
    vector(input.pos)
    check(input.run==null||typeof input.run==='boolean')
  }
  if(inputs[t].includes('slot'))check(Number.isInteger(input.slot)&&input.slot>=0&&input.slot<3)
  if(t==='signal')check(typeof input.key==='string'&&Object.hasOwn(signals,input.key))
  if(t==='flag')check(Number.isInteger(input.note)&&input.note>=capacity&&input.note<capacity+names.length)
  if(t==='swap')check(Number.isSafeInteger(input.offer)&&input.offer>0)
  if(Object.hasOwn(input,'expected'))check(typeof input.expected==='string'&&input.expected.length<=48)
}
// A flag is a player's claim about a notebook entry. It grants no tracking,
// automatic restraint, or indication of whether the claim is true.
function flag(g,a,note) {
  check(a.sightings.has(note),'Choose a name from your sightings.')
  if(a.radioAt>g.t)return tell(g,a,'Radio busy. Wait a moment.')
  const p=actor(g,note)
  a.suspicion=a.suspicion===note?null:note
  a.radioAt=g.t+3000
  news(g,a.name,a.suspicion===null?'I take back my call on '+p.name+'.':'I suspect '+p.name+'. Keep watch.')
}
function order(g,a) {
  const p=suspect(g,a)
  if(!p||p.cuffed) {
    if(a.lastHelp>g.t)return
    mark(g,a,a.pos,a.zone,'Meet here')
    news(g,a.name,'Meet me at '+place(a.zone,a.pos)+'.')
    a.lastHelp=g.t+3400;return
  }
  if(p.follow===a.id) {
    p.follow=null;p.goal=null;stop(p)
    news(g,p.name,'I’ll go look for supplies.')
  }else {
    p.follow=a.id;p.followUntil=g.t+46500;mark(g,a)
    news(g,p.name,'I’ll follow '+a.name+'.')
  }
}
export function ferryCommand(g,input,now,id=0) {
  advance(g,now)
  const a=runner(g,id)
  check(a?.online&&input&&typeof input==='object'&&!Array.isArray(input))
  validate(input)
  const {type}=input
  if(type==='reset') {
    check(id===0&&g.phase!=='waiting','Only the host can start over.')
    const runners=g.runners.map(p=>({...person(p.id,p.name),online:p.online}))
    Object.assign(g,newRun(now,g.draw,g.round+1,runners))
    return
  }
  if(type==='start') {
    check(id===0&&g.phase==='waiting','Only the host can launch from the lobby.')
    start(g);return
  }
  const dir=input.dir==null?null:vector(input.dir)
  if(g.phase!=='playing')return
  if(type==='spectate'&&a.out) {
    const live=g.runners.filter(p=>p.online&&!p.out)
    const current=Math.max(0,live.findIndex(p=>p.id===a.watching))
    if(live.length)a.watching=live[(current+1)%live.length].id
    return
  }
  if(a.out)return
  if(type==='call'&&g.t>=a.lastHelp) {
    a.lastHelp=g.t+3900
    mark(g,a,a.pos,a.zone,a.down?(a.wet?'Throw a line':'Down'):'Meet here')
    news(g,a.name,'Help at '+locationOf(a)+'!')
    return
  }
  if(!active(a)||a.stun>g.t||a.roll>g.t)return
  if(type==='signal'){
    if(a.radioAt>g.t)return tell(g,a,'Radio busy. Wait a moment.')
    a.radioAt=g.t+3000
    news(g,a.name,signals[input.key]+'.')
  }else if(type==='flag')flag(g,a,input.note)
  else if(type==='swap')swap(g,a,input.slot,input.offer)
  else if(type==='move') {
    a.dir=dir;a.run=input.run;a.until=g.t+360;a.path=[]
    if(Math.hypot(...dir)>.04)a.job=null
  }else if(type==='go') {
    const path=plan(g,a,floorTarget(a,input.pos))
    if(!path.length) {
      tell(g,a,a.zone===town?'Route blocked. Try the tunnel.':'Choose an open spot on the floor.')
      a.notice.route=true
      return
    }
    if(a.notice?.route)a.notice=null
    cancel(a);a.path=path;a.run=!!input.run
  }else if(type==='stop')cancel(a)
  else if(type==='use'||type==='collect')interact(g,a,type==='collect',input.expected)
  else if(type==='order'&&a.lastHelp<=g.t){order(g,a);a.lastHelp=g.t+1300}
  else if(type==='cuff')cuff(g,a)
  else if(type==='attack'||type==='push')swing(g,a,dir,type==='push')
  else if(type==='shoot'||type==='throw')fire(g,a,dir,type==='throw'?input.slot:null)
  else if(type==='carry')carry(g,a)
  else if(type==='dodge')dodge(g,a,dir)
  else if(type==='build')build(g,a,input.expected)
  else if(type==='drop'&&a.bag[input.slot]) {
    const item=a.bag.splice(input.slot,1)[0]
    loose(g,a.zone,a.pos,item)
    tell(g,a,'Dropped '+items[item].name)
  }else if(type==='item')useItem(g,a,input.slot)
}


function pose(g,a) {
  const [x,z]=a.pos,[dx,dz]=a.facing
  return {id:a.id,name:a.name,zone:a.zone,x,z,dx,dz,y:a.wet?-.36:floor(a.zone,x,z),area:locationOf(a),
    speed:a.speed,stride:a.stride,online:a.online,activity:a.job?'check':'',fixing:!!a.job,
    stunned:a.stun>g.t||a.cuffed,down:Math.max(0,a.down-g.t),wet:a.wet,out:a.out,cuffed:a.cuffed,
    pain:Math.max(0,480-(g.t-a.hurt)),strike:Math.max(0,a.swing-g.t),roll:Math.max(0,a.roll-g.t),
    lifted:a.carried!=null,lifting:a.lift!=null,load:a.bag.includes('fuel')?'fuel':null,
    wind:a.job?.kind==='ambush'?Math.max(0,a.job.end-g.t):0}
}
function task(g,a) {
  if(a.out)return 'Lost to the storm'
  if(a.down)return a.wet?'Overboard · Call for a line':'Call for a rescue'
  if(g.breach&&a.zone!=='ship')return 'Engine leak · Get aboard and stop the sabotage'
  if(a.zone==='ship') {
    if(g.breach)return 'Stop the leak · Restrain the culprit or shield the stern'
    if(g.departure)return g.security?'Engine secure · Keep the ramp clear':'Guard the stern engine or stop departure'
    if(!g.security&&has(a,'tools')&&has(a,'cell'))return 'Use tools at the stern to shield the engine'
    if(!g.security&&!cage(g))return 'Restrain a suspect or shield the engine'
    const side=g.lines.findIndex(s=>s&&s.until>g.t)
    if(side>=0)return side?'Release the bow line':'Release the stern line'
    return 'Release both mooring lines'
  }
  if(a.zone!=='quay')return g.locked.has(a.zone)?'Shutters jammed · Pry open the exit':'Search the room and return to the harbor'
  if(ready(g))return stage(g)===4?'Board at '+landingName(g.north):g.boost?
    stage(g)>=2?'Gather at '+landingName(g.north):'Guard the fuel and watch for breakers':
    a.rounds?'Call early from the tank or North light':'Craft flares to call early or wait for the ferry'
  if(!g.light&&has(a,'cell'))return 'Take your battery to North light'
  if(g.fuel<2&&has(a,'fuel'))return 'Carry fuel to the shipyard'
  return g.light?'Find fuel in cases or the boathouse':g.fuel>=2?'Find a battery for North light':'Search cases for fuel and a battery'
}
function exposed(g,p){return p.zone===town&&flooded(...p.pos)}
export function ferryView(g,now,id=0) {
  advance(g,now)
  const a=runner(g,id),p=pose(g,a)
  const held=cage(g)
  // The spectator borrows a living runner's point of view, never their
  // inventory, available actions, observations or private radio calls.
  const others=g.runners.filter(m=>m!==a)
  const live=others.filter(m=>m.online&&!m.out)
  const spectating=a.out&&live.length>0
  const eye=spectating?(live.find(m=>m.id===a.watching)??live[0]):a
  const canSee=o=>sees(g,eye,o)
  const teammates=others.map(m=>m.online&&!m.out&&(m===eye||canSee(m))?pose(g,m):
    {online:m.online,name:m.name,id:m.id,hidden:true,area:m.online&&!m.out?locationOf(m):null,out:m.out})
  const t=g.t, left=g.pulse-t,level=stage(g)
  const job=a.job,action=active(a)?context(g,a):null
  const offer=swapOffer(g,a)
  const nearby=active(a)?suspect(g,a):null
  const state={...p,round:g.round,host:!id,phase:g.phase,t,storm:g.storm,level,north:g.north,boost:g.boost&&level<4,spectating,
    light:g.light,fuel:g.fuel,padlock:Math.max(0,g.sealed-t),door:Math.max(0,g.door-t),
    broken:[...g.broken],locked:[...g.locked],security:g.security,primed:g.primed,
    breach:Math.max(0,g.breach-t),departure:Math.max(0,g.departure-t),
    cuffedName:held?.name??null,detention:held?{zone:held.zone,pos:[...held.pos]}:null,
    sightings:Array.from(a.sightings,([id,m])=>({id,...m})),suspicion:a.suspicion,roomsVisited:[...a.roomsVisited],
    radioWait:Math.max(0,a.radioAt-t),
    lines:g.lines.map(s=>s&&s.until>t?{by:actor(g,s.id).name,ms:s.until-t}:null),
    health:Math.ceil(a.hp),energy:Math.ceil(a.energy),warm:Math.ceil(a.warm),ammo:a.rounds,bag:[...a.bag],
    dodge:Math.max(0,a.rollAgain-t),objective:task(g,a),action:job?job.label:action?.label??null,
    collect:!job&&action&&action.kind!=='loot'?nearbyLoot(g,a)?.label??null:null,
    swap:offer?{id:offer.id,item:offer.item,primary:action?.kind==='loot'}:null,
    nearby:nearby?{name:nearby.name,cuffed:nearby.cuffed,following:nearby.follow===a.id}:null,
    build:buildLabel(g,a),work:job?clamp((t-job.since)/job.ms,0,1):null,
    notice:a.notice&&a.notice.until>t?a.notice.text:null,messages:a.messages.map(m=>({...m})),
    crew:g.crew.map(c=>!c.out&&canSee(c)?pose(g,c):{name:c.name,id:c.id,hidden:true,out:c.out}),
    teammates,watchingId:spectating?eye.id:null,
    // Preserve the original paired view for existing clients and recordings.
    partner:teammates.length===1?teammates[0]:null,
    destination:a.path.length?[...a.path.at(-1)]:null,
    marks:g.marks.map(m=>({name:m.name,zone:m.zone,pos:[...m.pos],label:m.label,ms:m.until-t})),
    loot:g.loot.filter(canSee).map(l=>({id:l.id,pos:[...l.pos],item:l.closed?null:l.item})),
    traps:g.traps.filter(canSee).map(m=>[...m.pos]),
    dogs:g.dogs.filter(d=>d.hp>0&&canSee(d)).map(d=>({id:d.id,pos:[...d.pos],dir:[...d.facing],hurt:d.hp<60,
      speed:d.speed,stride:d.stride,wind:Math.max(0,d.wind-t),leap:d.leap>t,stun:d.stun>t})),
    effects:g.effects.filter(canSee).map(e=>({id:e.id,kind:e.kind,pos:[...e.pos],end:e.end&&[...e.end],age:t-e.at,left:e.until-t})),
    shots:g.shots.filter(canSee).map(s=>({id:s.id,pos:[...s.pos],item:s.item,k:1-s.remain/s.range})),
    wave:clamp(1-Math.min(left,t-g.crest)/1950,0,1),timeToWave:left,exposed:exposed(g,eye),
    front:g.front&&eye.zone===town&&distance(g.front.pos,eye.pos)<viewRange(g,eye)+5?
      {pos:[...g.front.pos],dir:[...g.front.dir],age:g.front.age}:null,
    surgePhase:clamp(t-g.crest<1950?(t-g.crest)/1950:-left/1950,-1,1),
    beam:[-3,1],indoors:eye.zone===town?inside(...eye.pos):eye.zone!=='ship',visibility:viewRange(g,eye)}
  if(g.verdict)state.verdict=structuredClone(g.verdict)
  return state
}

