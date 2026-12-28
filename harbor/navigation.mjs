import { distance, walkable, slide } from '../public/harbor/terrain.js'

// Use the same gait, collision response and cost for a deckhand hauling
// stores and a player carrying the lens. One step never skips a turn.
export function stepWalker(actor,ms,loaded,sprinting=false,dir=[0,0],pace=Infinity) {
  const to=actor.path[0], [x,z]=actor.pos
  const [dx,dz]=to ? [to[0]-x,to[1]-z] : dir
  const len=Math.hypot(dx,dz)
  const speed=Math.min(pace,loaded ? 2.45 : sprinting ? 5.85 : 3.45)
  const step=speed*ms*.001
  const k=step/(to ? len||1 : Math.max(1,len))
  const pos=to && len<=step ? actor.path.shift() : slide(actor.pos,dx*k,dz*k)
  const d=distance(pos,actor.pos)
  actor.speed=Math.min(1,d*1000/(ms*5.85))
  if (d>1e-6) {
    actor.pos=pos
    actor.facing=[(pos[0]-x)/d,(pos[1]-z)/d]
    actor.stride+=d*2*Math.PI/(speed>4 ? 2.52 : 1.88)
  }
  return to && len>step && d<=1e-6 ? 'blocked' : actor.path.length ? 'walking' : 'arrived'
}

// Click paths use a quarter-metre navigation grid. The keyboard simulation
// moves continuously in metres. Only the path finder snaps to grid points.
const scale = 4, side = 192
const index = (x,z) => (z+96)*side+x+96
const point = i => [(i%side-96)/scale, (Math.floor(i/side)-96)/scale]
const nodes = new Map()
const steps = [1,side,side+1,side-1]

function passes(a,b,person,r) {
  // Storm closures can cover more than one crossing. Other modes pass
  // just one pedestrian, retaining the original clearance.
  if (Array.isArray(person[0])) return person.every(p=>passes(a,b,p,p[2]??r))
  if (!person.length) return true
  const dx=b[0]-a[0], dz=b[1]-a[1]
  const x=person[0]-a[0], z=person[1]-a[1]
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
  return (x-t*dx)**2+(z-t*dz)**2>=r*r
}
function clear(a,b,person) {
  if (person && !passes(a,b,person,.68)) return false
  const count = Math.ceil(distance(a,b)/.053)
  for (let i=1;i<=count;i++) {
    if (!walkable(a[0]+(b[0]-a[0])*i/count,a[1]+(b[1]-a[1])*i/count)) return false
  }
  return true
}
function survey() {
  for (let z=-22*scale; z<=17*scale; z++) for (let x=-16*scale; x<=17*scale; x++) {
    if (!walkable(x/scale,z/scale)) continue
    const id = index(x,z)
    const p = point(id), links = []
    for (const step of steps) {
      const other = nodes.get(id-step)
      if (!other || !clear(p,other.p)) continue
      const cost = distance(p,other.p)
      links.push([id-step,cost])
      other.links.push([id,cost])
    }
    nodes.set(id,{p,links})
  }
}

function closest(pos,reach,check,person) {
  let best, cost = reach
  const x = Math.round(pos[0]*scale), z = Math.round(pos[1]*scale)
  const n = Math.ceil(reach*scale)
  for (let j=-n;j<=n;j++) for (let i=-n;i<=n;i++) {
    const id = index(x+i,z+j)
    const node = nodes.get(id)
    if (!node) continue
    const d = distance(node.p,pos)
    if (d>=cost || (check && !clear(pos,node.p,person))) continue
    cost=d
    best=id
  }
  return best
}

export function route(from,to,person,maxCost=Infinity) {
  if (clear(from,to,person)) return [to]
  if (!nodes.size) survey()
  const start = closest(from,.65,true,person)
  const valid = walkable(...to)
  const end = closest(to,valid ? .65 : .9,valid,person)
  if (start==null || end==null) return []
  const open = new Map([[start,0]])
  const costs = new Map([[start,0]]), prev = new Map()
  while (open.size) {
    let next, low=Infinity
    for (const [i,cost] of open) if (cost<low) { next=i; low=cost }
    if (low>maxCost) return []
    if (next===end) {
      const path=valid ? [to] : []
      for (let k=end;k!=null;k=prev.get(k)) path.push(nodes.get(k).p)
      const legs=[]
      // Remove grid zigzags without allowing a cut through the wall corners.
      for (let i=path.length-1; i>=0; ) {
        let j=i
        while (j>0 && clear(legs.at(-1) || from,path[j-1],person)) j--
        legs.push(path[j])
        i=j-1
      }
      return legs
    }
    open.delete(next)
    for (const [toId,edge] of nodes.get(next).links) {
      const cost = costs.get(next)+edge
      if (cost>=(costs.get(toId)??Infinity)-1e-8) continue
      if (person && !passes(nodes.get(next).p,nodes.get(toId).p,person,.68)) continue
      prev.set(toId,next)
      costs.set(toId,cost)
      open.set(toId,cost+distance(nodes.get(toId).p,nodes.get(end).p))
    }
  }
  return []
}

// Plan a small sidestep around someone on this leg. Traffic is soft on a
// narrow gangplank so nobody can trap the runner or seal off the only route.
export function giveWay(actor,people,ms) {
  if (actor.rethink>0) { actor.rethink-=ms; return }
  const {pos,path}=actor
  for (const p of people) {
    const gap=distance(pos,p)
    if (gap<.69 || gap>2.36 || passes(pos,path[0],p,.65)) continue
    let k=0
    while (k<path.length && distance(path[k],p)<.81) k++
    if (k===path.length) continue
    const dest=path[k]
    // Keep the search local even on an uninterrupted twenty-metre pier.
    const len=distance(pos,dest)
    const short=len>4 && k===0
    const to=short ? pos.map((n,j)=>n+4*(dest[j]-n)/len) : dest
    const around=route(pos,to,p,Math.min(9,len+2.6))
    if (around.length) path.splice(0,short ? 0 : k+1,...around)
    actor.rethink=230
    return
  }
}
