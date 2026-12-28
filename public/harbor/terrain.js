// Public harbour survey, in metres. The renderer and simulation share every
// walkable edge and obstacle. Heights are relative to the flooded causeway.
export const high = .84
export const light = [5.24,high+1.29,-.65]
export const stand = [12.49,.78]
export const door = [7.54,.9]
export const house = [7.54,13.8,-3.35,3.35]
export const tower = [11.8,-19.2]
export const ferry = [4.67,.51,7.99]
export const onDeck = (x,z) => x>=3.24 && x<=6.1 && z>=5.1 && z<=11.12
export const start = [-.79,.83]
export const lensStart = [-5.13,.91]
// Mounted on existing dock crates. The sign points out from the panel.
export const panels = [
  {name:'Fish market',x:-9.85,z:-2.96,side:1},
  {name:'Keeper’s quay',x:5.14,z:3.86,side:-1}
]
export function panelSpot(i,offset=0) {
  const {x,z,side}=panels[i]
  return [x+offset,z+side*1.04]
}
// The two wheel stations are fixed. The tow points move with the skiff
// along a straight section of South pier, clear of the railing and ramps.
export const works = [
  {id:'gate',name:'Floodgate',mate:'Inés',x:-.4,z:-1.85,store:[-3.23,-1.89,.59],part:'cable'},
  {id:'relay',name:'North relay',mate:'Nico',x:14.17,z:-17.39,store:[5.28,-7.12,.85],part:'battery'},
  {id:'flag',name:'Signal boat',mate:'Luz',x:-6.23,z:13.77,store:[-8.88,3.49,.87],part:'flags'}
]
export const towDistance = progress => 11.2*Math.min(1,progress/.84)
export const workSpot = (site,side,progress=0) => site.id==='flag'
  ? [site.x+towDistance(progress)-side*1.16,site.z]
  : [site.x+side*.61,site.z+.97]
export const clamp = (x,a,b) => Math.max(a,Math.min(x,b))
export const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1])
export const inside = (x,z) => x>house[0] && x<house[1] && z>house[2] && z<house[3]
export const flooded = (x,z) => x>-6.7 && x<2.8 && z>=-2.25 && z<=2.4

// [name, west, east, north, south, height, surface, rise in X, rise in Z]
export const surfaces = [
  ['Steps',3,4.6,.15,2.4,0,'stairs',high],
  ['The crossing',-8,4.6,-2.25,2.4,0,'stone'],
  ['Fish market',-16,-8,-6,6,0,'stone'],
  ['Keeper’s quay',4.6,17,-13,4.65,high,'stone'],
  ['North jetty',-10.6,-8.4,-13,-6,0,'wood'],
  ['Trawler wharf',-8.4,4.6,-13,-11.05,0,'wood',high],
  ['Tower steps',10.5,13.2,-15,-13,1.96,'stairs',0,-1.12],
  ['North light',8,15.75,-22,-15,1.96,'stone'],
  ['Slipway',13,15.25,4.65,11,high,'wood'],
  ['The shipyard',7.5,17,11,16.9,high,'stone'],
  ['South pier',-10,7.5,12.15,14.4,0,'wood',high],
  ['Potting shed',-3.85,1.8,4.65,9.3,.51,'stone'],
  ['Lobster dock',-2.2,-.05,9.3,12.15,.51,'wood',0,-.084],
  ['Gangplank',1.8,3.24,7.06,8.56,.51,'plank'],
  ['Atalaya',3.24,6.1,5.1,11.12,.51,'deck'],
  ['Stern ramp',3.89,5.45,11.12,12.15,.51,'plank',0,.194],
  ['Old moorings',-12.4,-10,6,14.4,0,'wood']
]
export const pierZ = x => -5.8+.028*(x-.35)**2
export const pierY = x => high*(x+8)/12.6
export const pierWidth = 1.94

export function ground(x,z) {
  if (x>=-8 && x<=4.6 && Math.abs(z-pierZ(x))<=pierWidth/2) return pierY(x)
  for (let i=0;i<surfaces.length;i++) {
    const [,left,right,top,bottom,h,,rx=0,rz=0] = surfaces[i]
    if (x>=left && x<=right && z>=top && z<=bottom) {
      return h+rx*(x-left)/(right-left)+rz*(z-top)/(bottom-top)
    }
  }
  return null
}

export function region(x,z) {
  if (inside(x,z)) return ['The boathouse','wood']
  const surface = surfaces.find(([,a,b,c,d])=> x>=a && x<=b && z>=c && z<=d)
  return surface ? [surface[0],surface[6]==='stone' || surface[6]==='stairs' ? 'stone' : 'wood'] : ['High pier','wood']
}

export const posts = [[-8.28,5.68],[-8.26,-2.62],[-15.72,-5.64],[-15.72,5.74],
  [4.85,-12.68],[4.83,4.42],[16.77,4.39],[16.67,-12.67],
  [8.26,-15.36],[15.47,-15.32],[-3.61,4.89,1.2],[1.51,9.05],
  [7.73,11.27],[16.77,16.59],[7.75,16.66]]
export const strings = [[-13.43,-.54],[15.7,-9.41],[15.81,14]]

// Static furniture is also a collision manifest. Props use their actual
// footprint so the runner can pass between the barrels, walls and lamp.
export const props = [
  ['barrel',6.93,-2.72,.38],['barrel',6.25,-2.96,.32],
  ['urn',7.06,2.86,.34],['pot',6.6,2.52,.23],
  ['crate',5.28,-7.12,.44],['crate',6.23,-7.1,.42],['barrel',5.14,-4.21,.32],
  ['mooring',4.97,-8,.22],['mooring',4.97,-10.65,.22],
  ['barrel',8.75,-11.94,.39],['crate',9.43,-12.1,.42],
  ['planter',14.58,-5.34,.59],['pot',15.8,-11.71,.38],['cart',7.8,-7.72,1.2,.62],
  ['crate',13.79,-12.26,.46],['barrel',14.49,-12.38,.33],
  ['planter',14.65,2.93,.48],['crate',5.14,3.86,.41],['barrel',8.81,4.36,.27],
  ['barrel',8.78,-16.08,.41],['crate',9.55,-16.03,.43],
  ['urn',15.03,-20.71,.38],['pot',14.49,-21.45,.29],
  ['cart',-12.1,-4.49,1.1,.62],['barrel',-9,-5.16,.38],
  ['crate',-9.85,-2.96,.5],['barrel',-15.06,-3.65,.4],
  ['planter',-14.94,.3,.64],['urn',-15.12,2.56,.39],
  ['barrel',-13.98,5.08,.38],['net',-9.3,4.93,.83,.57],
  ['crate',-8.88,3.49,.45],['barrel',-9.68,3.46,.38],
  ['net',.4,5.54,.83,.57],['net',-1.42,5.54,.82,.57],['barrel',-3.07,5.39,.4],
  ['crate',1.09,8.52,.43],['barrel',.33,8.57,.37],
  ['net',8.79,11.98,.83,.57],['barrel',9.9,11.7,.36],['crate',16.15,13,.44],
  ['barrel',8.62,16.1,.35],['urn',14.67,16.07,.42],['cart',11.04,15.55,1.12,.62],
  ['stove',11.72,-2.46,.5],['bench',9.43,-2.65,1.22,.47],
  ['bench',11.17,2.65,1.22,.47],['barrel',8.37,2.65,.35],
  ['barrel',13.14,-2.78,.32]
]
for (const x of [-7.65,-4.95,-1.72,1.26,3.88]) {
  props.push(['mooring',x,-2.12,.19])
  if (x<3) props.push(['mooring',x,2.31,.19])
}

const solids = [
  ...works.filter(w=>w.id!=='flag').map(({x,z})=>[x-1.04,x+1.04,z-.32,z+.41]),
  [-3.61,-2.85,-2.23,-1.52],
  [7.54,7.54,-3.35,-.06],[7.54,7.54,1.86,3.35],[13.8,13.8,-3.35,3.35],
  [7.54,13.8,-3.35,-3.35],[7.54,13.8,3.35,3.35],
  [4.02,5.55,5.1,6.79],[5.49,6.1,8.88,9.87],
  // The sides of the hull and the end of the ramp are separate rails.
  [3.19,3.27,5.1,7.06],[3.19,3.27,8.56,11.12],
  [3.24,3.89,11.07,11.15],[5.45,6.1,11.07,11.15],
  // Riser along the side of the steps, where the stone parapet stands.
  [3.1,4.57,-.04,.12]
]
const circles = [[...tower,1.92],[light[0],light[2],.54],[6,-.65,.36],[...stand,.48]]
for (const [x,z] of posts) circles.push([x,z,.15])
for (const [x,z] of strings) for (const sign of [-1,1]) circles.push([x,z+sign*3,.088])
for (const [type,x,z,w,d] of props) {
  if (d || type==='crate') solids.push([x-w,x+w,z-(d||w),z+(d||w)])
  else circles.push([x,z,w])
}
const radius = .236
const buckets = new Map()
const cell = (x,z) => Math.floor(x)*100+Math.floor(z)
function register(shape,x1,x2,z1,z2) {
  for (let x=Math.floor(x1-radius); x<=x2+radius; x++) {
    for (let z=Math.floor(z1-radius); z<=z2+radius; z++) {
      const key = cell(x,z)
      if (!buckets.has(key)) buckets.set(key,[])
      buckets.get(key).push(shape)
    }
  }
}
for (const r of solids) register(r,...r)
for (const c of circles) register(c,c[0]-c[2],c[0]+c[2],c[1]-c[2],c[1]+c[2])

export function walkable(x,z) {
  const h = ground(x,z)
  if (h===null) return false
  for (const [dx,dz] of edges) {
    const y = ground(x+dx,z+dz)
    if (y===null || Math.abs(y-h)>.19) return false
  }
  const bucket = buckets.get(cell(x,z))
  if (bucket) for (const b of bucket) {
    const circle = b.length===3
    const dx = x-(circle ? b[0] : clamp(x,b[0],b[1]))
    const dz = z-(circle ? b[1] : clamp(z,b[2],b[3]))
    const r = radius+(circle ? b[2] : 0)
    if (dx*dx+dz*dz < r*r) return false
  }
  return true
}
const edges = [[radius,0],[0,radius],[-radius,0],[0,-radius]]

// A short step slides along a wall instead of cancelling diagonal movement.
export function slide([x,z],dx,dz) {
  if (walkable(x+dx,z+dz)) return [x+dx,z+dz]
  const alongX = dx && walkable(x+dx,z)
  const alongZ = dz && walkable(x,z+dz)
  if (alongX && (!alongZ || Math.abs(dx)>Math.abs(dz))) return [x+dx,z]
  if (alongZ) return [x,z+dz]
  // When sliding along the quay edge the outward component is already
  // blocked. Follow the inboard tangent of a mooring instead of snagging it.
  if (dx && x>-8 && x<4.6 && Math.abs(z)>1.62 && Math.abs(z)<2.41) {
    const bucket=buckets.get(cell(x+dx,z+dz))
    if (bucket) for (const [cx,cz,r] of bucket) {
      if (r!==.19 || Math.hypot(x+dx-cx,z+dz-cz)>=radius+r) continue
      const rx=x-cx,rz=z-cz, t=dx/Math.hypot(rx,rz)*Math.sign(rz)
      const q=[x+rz*t,z-rx*t]
      if (walkable(...q)) return q
    }
  }
  if (dx && x>=-8 && x<=4.6 && z<-2.4) {
    const curve = pierZ(x+dx)-pierZ(x)
    if (walkable(x+dx,z+curve)) return [x+dx,z+curve]
  }
  return [x,z]
}
