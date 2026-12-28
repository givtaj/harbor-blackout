// Coordinates are in metres. Doors link fully walkable rooms to the quay.
// Surface navigation stays identical to the other harbor modes.
import {ground,inside,region,distance,walkable,slide} from '../harbor/terrain.js'

// Human places are stable even if somebody in the middle disconnects.
// The five locals always follow them, including in a solo round.
export const capacity=4
// Intentions, never proof of a player's inventory, position or progress.
export const signals={
  fuel:'I’ll get fuel',light:'I’ll take North light',meet:'Meet at the shelter',wait:'Wait for me',
  bow:'I’ll take the bow',stern:'I’ll take the stern',engine:'I’ll guard the engine',boat:'Meet at the ferry'
}
export const paint=['#ffc462','#d8b8ff','#7bebff','#fff1d2','#7bf3d0','#8fc7ff','#ffa1b4','#d1dce3','#dbf285']
export const HOME=[10.88,.75], TOWER=[13.55,-16.43], TANK=[12.45,12.83], DOCK=[13.1,16.26]
export const NORTH=[2.68,-12.26]
export const landing=north=>north?NORTH:DOCK
export const landingName=north=>north?'Trawler wharf':'the shipyard'
// A breaker sweeps a five-metre strip in 1.65 seconds after the warning.
// The server and projected foam use the same local coordinates and clock.
export const surf={run:10,half:2.46,delay:2600,duration:1650}
export function tideAt(front,p) {
  const [x,z]=front.pos,[dx,dz]=front.dir
  const along=(p[0]-x)*dx+(p[1]-z)*dz
  const cross=(p[0]-x)*dz-(p[1]-z)*dx
  const inPath=Math.abs(cross)<surf.half&&Math.abs(along)<surf.run/2
  return {inPath,along,cross,impact:surf.delay+surf.duration*(.5+along/surf.run)-front.age}
}
export const PORT=[-4.42,.22], STARBOARD=[4.42,.22]
export const items={
  fuel:{name:'Fuel',color:'#ff9f56',note:'Load at the shipyard tank'},
  cell:{name:'Battery',color:'#6cdfff',note:'Power North light'},
  tools:{name:'Tools',color:'#ffcf73',note:'Build a snare, clear a route or craft flares'},
  aid:{name:'Medkit',color:'#ff887a',note:'Restore 58 health or revive a friend'},
  food:{name:'Food',color:'#a7e7b0',note:'Warm up and restore stamina'},
  flare:{name:'Flares',color:'#ff858a',note:'Refill two shots'}
}
export const rooms={
  quay:{name:'Harbor'},
  house:{name:'Net maker’s house',w:5.7,d:3.85,blocks:[[-1.85,.94,1.16,.65],[1.22,-1.33,.84,.97],[3.32,2.1,1.28,.65]]},
  store:{name:'Salt warehouse',w:6.7,d:4.15,blocks:[[-2.2,-2.62,.76,1.36],[-2.2,2.56,.76,1.4],[2.32,0,.79,1.8]]},
  drain:{name:'Smuggler’s tunnel',w:8.6,d:2.55,blocks:[[-3.4,1.8,.64,.78],[.23,-1.27,.59,1.4],[3.77,1.8,.64,.78]]},
  ship:{name:'Rescue ferry',w:5.75,d:3.16,blocks:[[-.9,-2.57,2.26,.62],[1.87,2.63,1.3,.51]]}
}
export const doors=[
  {id:'house',zone:'house',name:'Net maker’s house',pos:[-14.68,1.67],back:[4.95,0],side:1},
  {id:'store',zone:'store',name:'Salt warehouse',pos:[16.11,-3.9],back:[-5.92,0],side:-1},
  {id:'west',zone:'drain',name:'Tunnel west',pos:[-10.71,-.32],back:[-7.86,0],side:-1},
  {id:'east',zone:'drain',name:'Tunnel east',pos:[9.17,-5.82],back:[7.86,0],side:1},
  {id:'ship',zone:'ship',name:'Ferry ramp',pos:DOCK,back:[0,2.44],side:0}
]
// Each radius spans a plank. A rockfall may seal one optional route, but
// never both ways into the shipyard or every route across the bay.
export const bridges=[
  {name:'High pier',pos:[-2.1,-5.63],radius:1.04},
  {name:'Trawler wharf',pos:[-.25,-12.02],radius:1.07},
  {name:'South pier',pos:[-5.6,13.28],radius:1.19},
  {name:'Slipway',pos:[14.1,8.05],radius:1.24}
]
export const caches=[
  ['quay',6.26,1.22],['quay',-3.54,.88],['quay',-11.27,2.34],['quay',-13.29,-3.12],
  ['quay',-9.48,-9.41],['quay',4.38,8.41],['quay',-.83,7.19],['quay',-11.23,11.07],
  ['quay',15.11,12.01],['quay',7.23,-10.93],['quay',14.41,-8.22],['quay',9.17,-19.76],
  ['house',-4.54,-2.36],['house',-4.5,2.8],['house',2.93,-2.68],
  ['store',5.39,2.87],['store',.67,-2.84],['store',5.27,-2.7],
  ['drain',-5.25,-1.5],['drain',2.19,1.45],['drain',5.69,-1.23]
]
export const floor=(zone,x,z)=>zone==='quay'?ground(x,z)??0:.38
export const place=(zone,pos)=>zone==='quay'?region(...pos)[0]:rooms[zone].name
export const onFloor=(zone,[x,z])=>{
  if(zone==='quay')return walkable(x,z)
  const {w,d,blocks}=rooms[zone]
  return Math.abs(x)<w-.27&&Math.abs(z)<d-.27&&
    blocks.every(([cx,cz,a,b])=>Math.abs(cx-x)>a+.24||Math.abs(cz-z)>b+.24)
}
export function step(zone,pos,dx,dz,bars=[]) {
  const [x,z]=pos
  const allowed=p=>onFloor(zone,p)&&bars.every(b=>distance(b,p)>b[2]||distance(b,p)>distance(b,pos))
  const next=zone==='quay'?slide(pos,dx,dz):[x+dx,z+dz]
  if(allowed(next))return next
  for(const p of [[x+dx,z],[x,z+dz]])if(distance(p,pos)>0&&allowed(p))return p
  return pos
}
export function sight(zone,a,b) {
  // Solid walls block witnesses, melee and projectiles. Sea gaps do not.
  if(zone==='quay'&&!inside(...a)&&!inside(...b)) {
    if((a[0]<7.54&&b[0]<7.54)||(a[1]>3.35&&b[1]>3.35)||(a[1]<-3.35&&b[1]<-3.35))return true
  }
  const n=Math.ceil(distance(a,b)/.19)
  let prev=inside(...a)
  for(let i=1;i<=n;i++) {
    const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n
    if(zone==='quay') {
      const current=inside(x,z)
      if(current!==prev&&(Math.abs(x-7.54)>.24||z<-.06||z>1.86))return false
      prev=current
    } else if(!onFloor(zone,[x,z]))return false
  }
  return true
}


// Suggested routes use this player's public chart, pockets and visible cases.
// They never inspect the contents of closed cases, a role or a bot's plan.
// Navigation only starts a walk. Spending resources still takes a separate act.
export function course(s) {
  if(s.down||s.out)return
  const here=[s.x,s.z],closest=points=>points.toSorted((a,b)=>distance(a,here)-distance(b,here))[0]
  const others=s.teammates.filter(p=>p.online&&!p.out)
  const pair=others.length>0
  const rank=others.filter(p=>p.id<s.id).length
  const has=item=>s.bag.includes(item)
  const needed=item=>item==='fuel'&&s.fuel<2||item==='cell'&&!s.light
  const supplies=s.loot.filter(l=>needed(l.item))
  const route=(title,tip,pos)=>({title,tip,pos})
  if(s.zone==='ship') {
    if(s.breach||!s.security&&has('tools')&&has('cell'))
      return route('Reach the stern','Shield the engine with tools and a battery, or cuff the culprit.',STARBOARD)
    if(s.departure)return
    const loose=s.lines.findIndex(Boolean)
    if(pair&&loose>=0&&s.lines[loose].by===s.name)return
    const deck=others.filter(p=>p.area===rooms.ship.name)
    const stern=loose===0||(loose<0&&(deck.length?deck.filter(p=>p.id<s.id).length:rank)%2===1)
    return route(stern?'Take the stern line':'Take the bow line',
      pair?'Two people, one line each within nine seconds.':'Release both lines within fifteen seconds.',stern?STARBOARD:PORT)
  }
  if(s.zone!=='quay') {
    if(!s.locked.includes(s.zone)&&(!s.bag.some(needed)||s.bag.length<3)&&(!s.light||s.fuel<2)) {
      const visible=supplies.length?supplies:s.loot.filter(l=>!l.item)
      if(visible.length)return route('Approach supplies',s.bag.length===3?'Your pack is full. Trade a pocket if you find something useful.':'Check for danger, then search or collect them.',closest(visible.map(l=>l.pos)))
      // The warehouse shelves block every case from the door. Suggest an
      // open aisle using the floor plan, even if somebody got there first.
      const aisle={store:[3.5,-2],house:[-2.5,-2.5],drain:[0,1]}[s.zone]
      if(!s.bag.some(needed)&&distance(here,aisle)>1.2)
        return route('Check behind cover','Look around the shelves for supplies.',aisle)
    }
    if(s.zone==='drain'&&s.bag.some(needed))return route('Take the east exit','Both the light and tank are on the east bank.',doors[3].back)
    return route('Return to the harbor',s.locked.includes(s.zone)?'Pry the shutters open at the door.':'Use the door to go outside.',
      closest(doors.filter(d=>d.zone===s.zone).map(d=>d.back)))
  }
  if(s.light&&s.fuel===2) {
    if(s.level===4)return route('Board at '+landingName(s.north),'Walk to the ramp, then board the ferry.',landing(s.north))
    if(!s.boost&&s.ammo)return route('Reach a signal point','Spend one flare here to call early, or wait for the pilot.',
      closest(s.level<3?[HOME,TOWER,TANK]:[TOWER,TANK]))
    if(s.level>=2)return route('Meet at '+landingName(s.north),'Protect the supplies until the boat docks.',landing(s.north))
    return
  }
  if(!s.light&&has('cell'))return route('Walk to North light','Connect your battery at the beacon.',TOWER)
  if(s.fuel<2&&has('fuel'))return route('Walk to the fuel tank','Load a can. Tools can protect the fuel for 75 seconds.',TANK)
  if(supplies.length)return route('Recover supplies',s.bag.length===3?'Choose a pocket to leave behind.':'Collect the supply you spotted nearby.',closest(supplies.map(l=>l.pos)))
  if(s.level>=2) {
    const sealed=s.loot.filter(l=>!l.item)
    if(sealed.length)return route('Check a nearby case','Fresh supplies can wash in during the storm.',closest(sealed.map(l=>l.pos)))
  }
  // Rotate through the places this runner has visited. This cannot tell
  // whether a distant case has been opened, replenished or taken by a rival.
  // Give the third player the house and the fourth an outside search.
  // Only steer toward a case this player can see for themselves.
  if(rank===3&&!s.roomsVisited.length&&!s.bag.length&&!s.fuel&&!s.light) {
    const cases=s.loot.filter(l=>!l.item&&l.pos[0]<0)
    if(cases.length)return route('Search the crossing','Watch for hounds on the low road.',closest(cases.map(l=>l.pos)))
  }
  const order=rank===2?['house','drain','store']:pair&&rank===0&&s.fuel<2?['drain','house','store']:
    s.fuel||s.light?['house','store','drain']:['store','house','drain']
  const visits=s.roomsVisited
  const next=order.find(zone=>!visits.includes(zone))||visits.at(-1)
  if(next==='drain'){
    const entry=doors[here[0]<0?2:3]
    return route('Search the '+entry.id+' tunnel','Enter the tunnel and check the teal cases for supplies.',entry.pos)
  }
  if(next==='house')return route('Search the net maker’s house','Look for more supplies on the west bank.',doors[0].pos)
  return route('Search the salt warehouse','Look for fuel and a battery inside. Watch for a hound.',doors[1].pos)
}
