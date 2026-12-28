// Centimetres in character space. +Y is up, +Z is the direction of travel.
// Each garment is a loft of rings, attached to a joint in the animated pose.
// The small depth buffer makes self-occlusion independent of travel direction.
const { sin, cos, abs, PI, atan2, max, min, hypot, sqrt } = Math
const turn = PI * 2
const eye = .50 // depression of the camera in radians
const shade = (rgb, factor) => rgb.map(c => c * factor)
const coat = [244, 132, 5], seam = [151, 68, 8]
const wool = [57, 48, 42], rubber = [30, 27, 28], sole = [16, 15, 19]
const hair = [37, 22, 18], skin = [181, 87, 50], cheek = [222, 129, 81]
const leather = [73, 42, 23], brass = [175, 117, 55], bronze = [92, 54, 25]
const glass = [255, 215, 130], gold = [255, 194, 85]

// Local axes and origin. Joint rotations are applied before camera projection.
function pose(x = 0, y = 0, z = 0, pitch = 0, yaw = 0, roll = 0) {
  const a = cos(pitch), b = sin(pitch), c = cos(yaw), d = sin(yaw), e = cos(roll), f = sin(roll)
  return [c*e + b*d*f, a*f, -d*e + b*c*f,
    -c*f + b*d*e, a*e, d*f + b*c*e,
    a*d, -b, a*c,
    x, y, z]
}

function joint(m, x, y, z, pitch, yaw, roll) {
  const n = pose(x, y, z, pitch, yaw, roll)
  for (let i = 0; i < 12; i += 3) {
    const u = n[i], v = n[i+1], w = n[i+2]
    n[i] = m[0]*u + m[3]*v + m[6]*w
    n[i+1] = m[1]*u + m[4]*v + m[7]*w
    n[i+2] = m[2]*u + m[5]*v + m[8]*w
  }
  for (let i = 9; i < 12; i++) n[i] += m[i]
  return n
}

// Ring profiles run from the bottom to the top of a shape. Small displacements
// perpendicular to the surface form cloth folds and the ridges of the boots.
function piece(build) {
  const vertices = [], indices = []
  function surface(color, gloss, sides, rows, point, frame = pose()) {
    const base = vertices.length / 10
    const grid = []
    for (let j = 0; j < rows; ++j) {
      const row = []
      for (let i = 0; i < sides; ++i) row.push(point(turn * i / sides, j, i))
      grid.push(row)
    }
    for (let j = 0; j < rows; ++j) {
      for (let i = 0; i < sides; ++i) {
        const [x,y,z,tint = 1] = grid[j][i]
        const a = grid[j][(i+1) % sides], b = grid[j][(i+sides-1) % sides]
        const c = grid[min(rows-1,j+1)][i], d = grid[max(0,j-1)][i]
        const ax = a[0]-b[0], ay = a[1]-b[1], az = a[2]-b[2]
        const bx = c[0]-d[0], by = c[1]-d[1], bz = c[2]-d[2]
        const nx = ay*bz-az*by, ny = az*bx-ax*bz, nz = ax*by-ay*bx
        const norm = hypot(nx,ny,nz) || 1
        for (let k=0;k<3;k++) vertices.push(frame[k]*x+frame[k+3]*y+frame[k+6]*z+frame[k+9])
        for (let k=0;k<3;k++) vertices.push((frame[k]*nx+frame[k+3]*ny+frame[k+6]*nz)/norm)
        vertices.push(color[0]*tint, color[1]*tint, color[2]*tint, gloss)
        if (j === 0) continue
        const p = base + (j-1)*sides + i
        const q = base + (j-1)*sides + (i+1) % sides
        indices.push(p,q,p+sides, p+sides,q,q+sides)
      }
    }
  }
  function loft(color, profile, gloss=.35, sides=18, frame, crease=0) {
    surface(color, gloss, sides, profile.length, (t,j) => {
      const [y, w, depth=w, offset=0, tint=1] = profile[j]
      const fold = crease * (cos(6*t+y*.09) + .5*sin(9*t-y*.21) + .25*sin(t*4-y*.5))
      return [(w+fold)*sin(t), y, (depth+fold)*cos(t)+offset, tint + fold*.135]
    },frame)
  }
  function oval(color, frame, width, height, depth, gloss=.2, sides=10) {
    const rows = sides/2 + 1
    surface(color,gloss,sides,rows,(t,j) => {
      const angle = (j/(rows-1)-.5)*(PI-.02)
      return [width*sin(t)*cos(angle),height*sin(angle),depth*cos(t)*cos(angle)]
    },frame)
  }
  function ring(color, frame, radius, thickness, sides = 26) {
    surface(color,.9,sides,7,(t,j) => {
      const r = radius+thickness*cos(j*turn/6)
      return [sin(t)*r,thickness*sin(j*turn/6),cos(t)*r]
    },frame)
  }
  build({ loft, oval, ring, surface })
  return { v:new Float32Array(vertices), i:new Uint16Array(indices) }
}

const jacket = piece(({loft,oval,surface}) => {
  loft(coat, [[0,16,12],[4,18,14,0,.7],[8,20,16,0,.96],[10,18,15,0,.8],
    [13,20,16],[22,20,15,0,.95],[29,21,15],[33,22,16,-.5,.95],[43,24,16],
    [52,24,15,1],[57,22,14,0,.95],[60,15,12],[61,9,10]],.62,36,undefined,1.19)
  loft(leather, [[.5,19,14],[1,21,16.5],[6.5,21,16.5],[7,19,14]],.45,30)
  oval(brass,pose(0,4.5,16.2),4,2.4,.85,.7)
  oval(seam,pose(.4,31,15.7,.04),.8,24,.7,.25)
  for (let i=0;i<6;i++) oval(bronze,pose(1,13+i*7,16),1,1,1,.75,8)
  for (const sign of [-1,1]) {
    oval(leather,pose(19*sign,4.5,6),3.2,5,4,.3)
    oval(brass,pose(20.8*sign,5.5,8),1,1,1,.75,6)
    oval(seam,pose(16*sign,18,10,.28,.8*sign,.28*sign),1.6,8,1,.25)
    oval(shade(coat,.85),pose(10.5*sign,39,14.9,0,.3*sign),6,1.9,1.26,.49)
    oval(brass,pose(10.5*sign,39,16.1),.85,.85,.78,.62,6)
    oval(leather,pose(12*sign,4,-13.6,0,-.55*sign),1,3.8,.9,.52)
    oval(brass,pose(12*sign,4,-14.5,0,-.55*sign),.7,.7,.65,.76,6)
  }
  // Patch of dark lining between the collar and neck.
  loft(coat,[[54,13,13],[60,15,13,1],[64,14,12,1],[65,11,10]],.55,26)
  loft(wool,[[63,12.5,11,1],[65.1,13.4,11.8,1],[65.6,.1]],.15,26)
  // Hood drapes over the shoulder blades. The offset lip catches the sky.
  surface(coat,.51,32,8,(t,j) => {
    const [y,w,d,z,k]=[[34,3,2,-14,.45],[39,10,5,-15,.82],[46,16.5,7,-14,1],
      [50,18,8,-14,.81],[52,19,8.5,-13,1],[58,19,13,-8,1.08],[60,19,14,-7,1.13],
      [60.2,17.4,12.5,-7,.88]][j]
    return [w*sin(t), y+(1+cos(t))*3+sin(t*3)*1.6, z+d*cos(t)+sin(5*t), k]
  })
  oval(wool,pose(0,61,-7,.14),18,2,12)
})

const face = (keeper,outfit=0) => piece(({loft,oval}) => {
  const hair = outfit===4 ? [93,84,77] : outfit===5 ? [58,27,17] : outfit===6 ? [86,41,23] : [37,22,18]
  loft(skin,[[-8,7.8,7],[-2,7,7],[12,7,7,2]],.2)
  loft(cheek,[[2,4,5,5,.62],[4,8,9,3,.8],[10,10.4,11,2],[13.5,11,11,2],
    [15,10.8,10.2,2,.77],[19,10.7,11,2],[24,9,10,1],[26,5,6]],.21,22)
  // Angular jaw, beard, bridge of the nose.
  if (!keeper) loft(hair,[[.5,3,4,6],[1.5,6,6,6],[4,9,9,4],[7,10,11,2.5],[8,9,10,2]],.14)
  oval(skin,pose(0,7.6,13),3.6,.76,.95)
  oval(cheek,pose(0,12.9,13,-.54),1.7,3.8,1.55)
  oval(cheek,pose(0,10.9,14.5),2,1.4,1.7)
  for (const s of [-1,1]) {
    oval(skin,pose(10.3*s,11.6,1),2,3.25,2)
    oval(cheek,pose(11*s,12.5,2),1.8,2.8,1.55)
    oval(hair,pose(s*9.4,10,5,-.35,.2*s,.17*s),1.5,5,1.8)
    oval(hair,pose(s*4.6,16.9,11.9,.05,.35*s,.21*s),3.8,1.08,1.25)
    oval([47,25,22],pose(s*4.5,14.9,11.6,0,.35*s),1.8,.85,1.0)
    if (!keeper) oval(hair,pose(2.4*s,8.6,13,.1,.4*s,-.22*s),3.4,1.3,1.1)
  }
  oval(hair,pose(0,17,-2),11.75,11.8,12.2,.34,16)
  oval(hair,pose(0,22.4,7.3),9.35,4.2,6.65,.28,14)
  oval(hair,pose(0,11,-6),10.4,9,7,.18,12)
  // Swept locks and a tie at the nape.
  for (let i=-5;i<=5;i++) {
    const offset=i*1.95
    oval(shade(hair,1.15+.46*sin(6.7*i)),pose(offset,24.5-i*i*.32,-1,.14+.1*sin(i),-.27+i*.049),
      3.17,5.9+cos(i),13.3-i*i*.115,.54)
  }
  if (outfit===7) {
    loft([121,55,33],[[18,14.2,15],[24,14.1,14.6],[27,11,12],[29,2]],.42,24)
    oval([86,41,23],pose(0,20,13,-.12),12.8,1.35,8.35)
    oval([51,32,28],pose(0,2,7,.25),8.9,6,6,.2)
    return
  }
  if (outfit===8) {
    loft([60,81,48],[[15,12.88,14],[21,14.5,15],[23,14.3,14.5]],.28,24)
    for (const sign of [-1,1]) {
      oval([59,42,26],pose(sign*8,24,-8),8,8,7)
      oval([247,184,96],pose(sign*8,23,-8),8.3,1.3,7.3)
      oval([59,42,26],pose(sign*8,26,-8),7,8,7)
    }
    return
  }
  if (outfit===3 || outfit===4) {
    const color=outfit===3 ? [31,57,79] : [229,149,56]
    loft(color,[[18,12.9,14,-.8],[22,14.2,15,-.8],[28,13,14],[33,10.6,11.3],
      [35,7,8],[36,.01]],.37,26)
    if (outfit===3) {
      loft([206,214,199],[[18,13.4,14],[19,14.1,15],[22.3,14.3,15.2],[23.6,13.7,14.9]],.2,26)
      oval(color,pose(0,37,-1),4.6,4.6,4.6)
      oval(hair,pose(0,8,-14,.87),6,10,7,.2,16)
    } else {
      loft(color,[[16,17.8,19,-1],[17.6,18,19.5,-1],[21,13,14,-.5]],.58,28)
      loft([77,53,35],[[20,14.6,15.6],[23,14.8,15.8]],.25,28)
    }
    return
  }
  if (keeper) {
    if (outfit===6) {
      loft([240,227,201],[[18,12.5,13.4],[21,13.4,14],[25,13,14],[30,11,12],[32.5,7.5,8],[33,.12]],.32,24)
      loft([89,56,126],[[18.3,13,14.2],[20.7,13.9,14.7],[22.7,13.6,14.2]],.24,24)
      for (let i=0;i<5;i++) oval(shade(hair,1.05+.28*sin(i)),pose(7+1.6*sin(i*3),13-i*4,-11-i,.56),4.4,5.1,4.2,.31,12)
      oval([228,183,100],pose(7,-3,-16),4,2,4)
      return
    }
    if (outfit===5) {
      loft([255,226,169],[[17.8,12.4,13.1],[21.5,13.3,14],[22,12.6,13.6]],.23,22,pose(0,0,-1,-.12))
      oval(hair,pose(0,27,-16,.6),8.2,10,10,.21,16)
      oval([250,213,147],pose(0,29,-15,.4),8.5,1.2,9.7)
      return
    }
    oval(hair,pose(0,28,-7),8.6,8.5,9,.35,18)
    oval(brass,pose(0,25,-9,.45),9.2,1.3,8.6,.6,12)
    return
  }
  oval(rubber,pose(0,14,-14),5,4,3)
  for(let i=0;i<7;i++) {
    oval(shade(hair,1.08+.3*cos(i)),pose(4*sin(i),13+3*cos(i),-17,.8+sin(i)*.35,i*.19),
      3.3,6.8,3.6,.33,8)
  }
})

const head = face(false), keeperHead = face(true)
const crewHeads = {3:face(true,3),4:face(false,4),5:face(true,5),6:face(true,6),7:face(false,7),8:face(true,8)}
const thigh = piece(({loft}) => {
  loft(wool,[[-50,3],[-47,7.8],[-44,9,9,1],[-39,9.2,10,1],[-37,9.7,10,1,.68],
    [-34,10.9,11,1],[-30,10.7,9],[-22,11,12],[-8,11.2,13],[0,9,9]],.23,18,undefined,.62)
})
const shin = piece(({loft}) => {
  loft(wool,[[-22,6],[-16,9],[-12,10,9],[-9,9.8,9,0,.82],[-7,10.3,10],[-3,9],[1,8],[4,6]],.22,18,undefined,.66)
  loft(rubber,[[-44,6],[-42,7],[-39,7.3],[-36,6.6],[-32,7.2],[-25,8.6,8.7,-1],
    [-18,9,9,-1],[-15,9.2,9,-1],[-14,10,10,-1],[-12,9.8,10,-1]],.47)
  loft(leather,[[-15,10.2,10.1,-1],[-13.8,10.2,10.1,-1]],.22)
})
const boot = piece(({loft}) => {
  loft(sole,[[-8.6,.01,.01,6],[-8.5,5,13,6],[-8,7,15,6],[-6,7.4,15.5,6],[-5,7.5,15,6]],.27)
  loft(leather,[[-6.3,7.5,15.6,6],[-5.65,7.5,15.6,6]],.24)
  loft(rubber,[[-5,7.6,15,6],[-2.2,7.4,15,6],[.5,7.2,14,6],[2,7,11,3],[6,7,7],[9,6,6]],.59)
})
const sleeve = piece(({loft}) => {
  loft(coat,[[-37,2],[-36,6],[-32,8.8],[-28,8.4,8.2,0,.83],[-26,9.3],[-23,8.8],
    [-17,9.3],[-14,10],[-12,9.7],[-7,10],[0,10,10],[5,8.4],[8,5],[9,.4]],.6,28,undefined,.84)
  loft(shade(coat,.81),[[-7.4,10.32],[-6.4,10.45],[-5.65,10.34]],.54,24)
})
const forearm = piece(({loft}) => {
  loft(coat,[[-28,5.8],[-26,6.7],[-23,7.1],[-22,6.4,6.4,0,.7],[-19,8.1],[-17,7.5],
    [-14,8.22],[-11,7.6],[-7,8.2],[-5,7.2,7.2,0,.9],[-3,8.9],[1,8.6],[5,7],[7,3]],.58,24,undefined,.91)
  loft(shade(coat,.6),[[-27,6.6],[-26.2,6.8],[-24,7.3],[-23.5,7.2]],.49)
  loft(wool,[[-29,5],[-27,5.6]],.2)
})
const hand = piece(({oval}) => {
  oval(skin,pose(0,-4,0),3.8,5.4,5)
  for(let i=0;i<4;i++) oval(cheek,pose(.4,-6+i*.5,2.85-i*1.9,-.35),3.4,3.6,1.3,.23,8)
  oval(cheek,pose(0,-2,3,-.74),2.6,4.2,2.2,.16,8)
})

const lamp = piece(({loft,oval,ring}) => {
  loft(bronze,[[-34,.1],[-34,15],[-33,18],[-30,18],[-29,20],[-17,23],[-15,23.5],
    [-14,22],[16,18],[21,13],[23,11],[24,.1]],.8,32)
  loft(glass,[[-14,21],[-10,23],[0,24],[9,23],[14,20],[19,14]],-1,36)
  for(let y=-10;y<18;y+=5) {
    const r = y<10 ? 24.15-y*y*.009 : 24-(y-9)*.77
    ring(brass,pose(0,y),r,.66,32)
  }
  for(let i=0;i<8;i++) {
    const a=turn*i/8
    oval(brass,pose(sin(a)*23.9,-1,cos(a)*23.9,0,a),.75,16,.91,.93)
    oval(brass,pose(sin(a)*19,14,cos(a)*19,-.68,a),.85,9,1.4,.81)
    oval(gold,pose(sin(a)*20,-28,cos(a)*20),1,1,1,.75,6)
  }
  for (const [y,r,d] of [[-33,17,1.6],[-29,19,1],[-16,23.8,1.8],[-13,23.7,.93],
    [3,24.3,1],[19,14,1],[22,12,1.7]]) ring(brass,pose(0,y),r,d,32)
  loft(brass,[[22,7],[25,7],[26,3],[29,2.8]],.9)
  ring(brass,pose(0,32,0,PI/2,.3),4.6,1.1)
})

// Shade vertices with a cool skylight, warm beam and a grazing highlight on wet
// surfaces. Rasterise at a fixed resolution so cost stays bounded on retina.
function renderer(size, scale, baseline) {
  const image = document.createElement('canvas')
  image.width = image.height = size
  const graphics = image.getContext('2d')
  const rgba = graphics.createImageData(size,size)
  const pixels = new Uint32Array(rgba.data.buffer)
  const depth = new Float32Array(size*size)
  let projected = new Float32Array(0)
  let changed = false
  function triangle(a,b,c) {
    const s = projected
    const x0 = s[a], y0 = s[a+1], x1 = s[b], y1 = s[b+1], x2 = s[c], y2 = s[c+1]
    const abx = x1-x0, aby = y1-y0, acx = x2-x0, acy = y2-y0
    const area = abx*acy-aby*acx
    if (area >= -.001) return
    const left = max(0, Math.ceil(min(x0,x1,x2))), right = min(size-1,max(x0,x1,x2))
    const top = max(0, Math.ceil(min(y0,y1,y2))), bottom = min(size-1,max(y0,y1,y2))
    const du = acy / area, dv = -aby / area
    for (let y=top; y<=bottom; y++) {
      let u = (left-x0)*du - (y-y0)*acx/area
      let v = (left-x0)*dv + (y-y0)*abx/area
      let p = y*size + left
      for (let x=left; x<=right; x++,p++,u+=du,v+=dv) {
        const w = 1-u-v
        if (u < 0 || v < 0 || w < 0) continue
        const z = s[a+2]*w + s[b+2]*u + s[c+2]*v
        if (z <= depth[p]) continue
        depth[p] = z
        const r = s[a+3]*w + s[b+3]*u + s[c+3]*v
        const g = s[a+4]*w + s[b+4]*u + s[c+4]*v
        const blue = s[a+5]*w + s[b+5]*u + s[c+5]*v
        pixels[p] = (255<<24) | (min(255,blue)<<16) | (min(255,g)<<8) | min(255,r)
      }
    }
  }
  function model({v,i},m,lit=1) {
    changed = true
    if (projected.length < v.length) projected = new Float32Array(v.length)
    const p = projected
    for (let j=0,k=0; j<v.length; j+=10,k+=6) {
      const x=v[j], y=v[j+1], z=v[j+2]
      p[k] = (m[0]*x + m[3]*y + m[6]*z + m[9])*scale + size*.5
      p[k+1] = baseline - (m[1]*x + m[4]*y + m[7]*z + m[10])*scale
      p[k+2] = m[2]*x + m[5]*y + m[8]*z + m[11]
      const a=v[j+3], b=v[j+4], c=v[j+5]
      const nx = m[0]*a + m[3]*b + m[6]*c
      const ny = m[1]*a + m[4]*b + m[7]*c
      const nz = m[2]*a + m[5]*b + m[8]*c
      const gloss = v[j+9]
      if (gloss < 0) {
        const glow = max(0,nz)**2
        const flare = max(0,.35*nx+.12*ny+.93*nz)**12*102
        p[k+3]=95+v[j+6]*glow*.67+flare
        p[k+4]=83+v[j+7]*glow*.73+flare
        p[k+5]=42+v[j+8]*glow*.79+flare
        continue
      }
      const light = max(0,.61*nx+.78*ny+.15*nz)
      const half = max(0,.40*nx+.52*ny+.753*nz)
      const edge = max(0,1-abs(nz))
      const rim = edge*edge*max(0, .68*ny-.67*nx)*134
      const sun = edge*edge*light*230 + gloss*(248*half**42 + 22*half**7)
      const v0 = .53 + .11*ny + .09*nz + (.4+.39*lit)*light
      p[k+3] = v[j+6]*v0 + rim*.68 + sun
      p[k+4] = v[j+7]*v0 + rim*.86 + sun*.88
      p[k+5] = v[j+8]*(v0+.05) + rim + sun*.72 + 9
    }
    for(let k=0;k<i.length;k+=3) triangle(i[k]*6,i[k+1]*6,i[k+2]*6)
  }
  function clear() {
    depth.fill(-Infinity)
    pixels.fill(0)
  }
  function paint(ctx,x,y,unit) {
    if (changed) {
      graphics.putImageData(rgba,0,0)
      changed = false
    }
    const side = size*unit/scale
    ctx.save()
    ctx.imageSmoothingEnabled=true
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,x-side*.5,y-baseline*unit/scale,side,side)
    ctx.restore()
  }
  return { model, clear, paint }
}

const camera = pose(0,0,0,eye)
let pickup
export function drawLens(ctx,x,y,size) {
  if (!pickup) {
    pickup=renderer(224,2.7,112)
    pickup.clear()
    pickup.model(lamp,pose(0,0,0,.32,.28))
  }
  pickup.paint(ctx,x,y,size/72)
}

// The front hem rides up over the leading thigh, the back billows in the wind.
function tail(t,speed,step,legX,lean) {
  return piece(({surface}) => {
    surface(coat,.48,48,11,(a,j) => {
      const k=j < 3 ? 1-j*.026 : (10-j)/8.5
      const front=cos(a), side=sin(a)
      const wave=sin(9*a+2*k+t*1.6)*.79+cos(6*a-k-t)*1.18 + .52*sin(a*13+t)
      const r=19+legX*k+wave*k + 5.4*sin(k*PI)
      const slope=lean[side>0 ? 1 : 0]
      const drop=39-6*front+2*sin(4*a+t)-min(15,13*max(0,slope))*max(0,front)
      const wind=18*speed*k*k
      const x=side*r
      const y=5-k*drop + .55*wind*(1-.34*front) + k*wave*1.5
      let z=front*(14+11*k+wave*k) - wind*max(0,-front) + k*speed*8*side*step
      const distance=abs(x)-legX
      if (front>0 && y<5 && abs(distance)<14) {
        const knee=-y*slope + hypot(slope,1)*sqrt(196-distance*distance)
        const overlap=knee-z
        z+=(overlap+hypot(overlap,2))*.5
      }
      const trim = j===0 ? .71 : j===1 ? 1.13 : j===2 ? .72 : j===10 ? .58 : .97
      return [x, y, z, trim + .13*wave]
    })
  })
}

export function createRunner() {
  const { model, clear, paint } = renderer(512,2,410)
  let lastIdle
  return function draw(ctx,{x,y,height,dx,dy,phase=0,speed=0,time=0,carrying,lit=1,brace}) {
    // Breathing and small shifts of weight only need 24 poses a second.
    // Keep redrawing the cached figure as the camera and water move around it.
    const idle = speed < .001
      ? [Math.round(time*24), Math.round(dx*200), Math.round(dy*200), carrying, lit, brace].join('/')
      : null
    if (idle && lastIdle === idle) return paint(ctx,x,y,height/168)
    lastIdle = idle
    clear()
    const yaw=atan2(dx,dy/.79)
    const base=joint(camera,0,0,0,0,yaw)
    articulate(model,{base,yaw,phase,speed,time,carrying,lit,brace})
    paint(ctx,x,y,height/168)
  }
}

// The painted crossing and the 3D harbour share this rig. WebGL supplies
// a world-space root and draws each articulated mesh directly on the GPU.
export const lensMesh = lamp
// Solve each sleeve and forearm to a point on a wheel. Project the outside
// elbow direction onto the plane perpendicular to the shoulder-to-hand ray.
function reachFor(model,base,shoulder,sign,x,y,z,lit) {
  const target=joint(base,x,y,z)
  const offset=[0,1,2].map(j=>target[9+j]-shoulder[9+j])
  const length=hypot(...offset)||1, ray=offset.map(v=>v/length)
  const out=[base[0]*sign,-1.2,base[2]*sign]
  const along=ray.reduce((sum,v,i)=>sum+v*out[i],0)
  const bend=out.map((v,i)=>v-ray[i]*along)
  const k=sqrt(max(0,32**2-(length/2)**2))/(hypot(...bend)||1)
  const upper=offset.map((v,i)=>v*.5+k*bend[i])
  const lower=offset.map((v,i)=>v-upper[i])
  const segment=(root,[dx,dy,dz])=>pose(root[9],root[10],root[11],-atan2(hypot(dx,dz),-dy),atan2(dx,dz))
  const arm=segment(shoulder,upper)
  const fore=segment(joint(arm,0,-32,0),lower)
  model(sleeve,arm,lit)
  model(forearm,fore,lit)
  model(hand,joint(fore,0,-27,0),lit)
}

export function articulate(model,{yaw,base=pose(0,0,0,0,yaw),phase=0,speed=0,time,carrying,lit=1,brace,keeper=false,
  footing,outfit,load,grip,scale=.01,working=false,towing=false,motion}) {
  const strike=motion?.strike ? sin(PI*(1-motion.strike/350)) : 0
  const afloat=motion?.wet&&motion.down
  if (afloat) {
    // Float upright inside the ring, gripping it with both hands. The sea
    // hides the legs and the same heave moves the ring and the shoulders.
    base=joint(base,0,-117+4.8*sin(time*2.7),-5,-.035,0,.045*sin(time*2.3))
    speed=0;brace=false
  } else if (motion?.down || motion?.out) {
    const height=motion.lifted ? 143 : 26
    base=joint(base,0,height,-77,-1.47,0,.16)
    speed=0
  } else if (motion?.roll) {
    const k=1-motion.roll/335
    const angle=k*PI*2
    base=joint(joint(base,0,81-15*sin(k*PI),0,angle),0,-80,0)
    brace=true
  }
  const step = cos(phase), bounce = cos(phase*2)
  // Stride phase is proportional to distance. Keep the stance foot anchored
  // even at carrying speed and vary its return height as the player sprints.
  const stride = min(1,speed*2.35)
  const turning=grip!==undefined
  const effort=working ? .5+.5*sin(time*6.7) : 0
  const hipHeight = 93.5 - (brace ? 16 : turning ? 7 : working ? 11+7*effort : 0) - stride*(5.2 + 3*bounce)
  const body = joint(base,0,hipHeight,0)
  const pitch=.085 + .12*speed + (brace ? .22 : turning ? .18 : working ? .26+.15*effort : towing ? .11 : 0)
  const breath = sin(time*2.7)*.84
  const twist = turning ? 0 : (carrying ? -.087 : -.19)*step*speed - (1-stride)*.115 - strike*.61
  const upper=joint(body,0,0,0,pitch,twist, .024*speed*sin(phase))
  const chest = joint(upper,0,breath,0)
  model(jacket,chest,lit)
  const glance = .32*sin(2*yaw) + .16*sin(time*1.6)*(1-stride)
  model(crewHeads[outfit] || (keeper ? keeperHead : head),joint(chest,0,61,3, -pitch*.85-.046+.03*sin(phase)*speed,-twist+glance),lit)
  const spread=9+(brace ? 6 : 2)*(1-stride), lean=[]
  const lampZ=49+pitch*52
  if (load) load(joint(body,0,24+breath,47,-.05,0,.048*step*speed))
  else if (carrying && !keeper) model(lamp,joint(body,0,31+breath,lampZ,-.05,twist,.048*step*speed),lit)
  for (const sign of [-1,1]) {
    const a=phase+(sign>0 ? 0 : PI)
    const lift=max(0,-sin(a))
    const release=max(0,-cos(a-.51))
    const ankleZ=-sign*(brace ? 23 : 12)*(1-stride) + stride*(35*cos(a)-lift*(18-12*cos(a)))
    const legX=sign*spread
    const pad=footing ? footing(legX,ankleZ) : 0
    const ankleY=8+pad+stride*(speed*lift*lift*(19-7*cos(a))+release*release*12)
    const drop=hipHeight-ankleY
    // Two-link inverse kinematics puts the heel on the ground during stance.
    const reach=min(1,hypot(drop,ankleZ)/88)
    const bend=Math.acos(reach)
    const angle=-atan2(ankleZ,drop)
    lean.push(max(-1,min(1.33,Math.tan(bend-angle))))
    model(thigh,joint(body,legX,0,0,angle-bend),lit)
    const kneeY=hipHeight-44*cos(angle-bend), kneeZ=-44*sin(angle-bend)
    model(shin,joint(base,legX,kneeY,kneeZ,angle+bend),lit)
    const bootPitch=stride*(lift*.82*speed+.61*release*release-.15*max(0,cos(a)))
    model(boot,joint(base,legX,ankleY,ankleZ,bootPitch,sign*.1),lit)
    const shoulder = joint(chest,21.5*sign,50,0)
    if (afloat) {
      reachFor(model,base,shoulder,sign,sign*29,132,34,lit)
      continue
    }
    if (strike || motion?.cuffed || motion?.lifting) {
      const lift=motion.lifting?149:motion.cuffed?88:111+strike*16
      reachFor(model,base,shoulder,sign,sign*(motion.cuffed?6:14),lift,
        motion.lifting?5:motion.cuffed?24:33+strike*(sign>0?34:20),lit)
      continue
    }
    if (towing && sign===-1) {
      reachFor(model,base,shoulder,sign,-.377/scale,1.19/scale,-.16/scale,lit)
      continue
    }
    if (turning) {
      reachFor(model,base,shoulder,sign,sign*.247*cos(grip)/scale,
        (1.17-sign*.247*sin(grip))/scale,.496/scale,lit)
      continue
    }
    if (load || working) {
      const height=load ? hipHeight+24+breath : 82+effort*11+sign*5*sin(time*6.7)
      reachFor(model,base,shoulder,sign,sign*(load ? 24 : 15),height,load ? 47 : 49,lit)
      continue
    }
    const swing=cos(a)*speed+.05*sign*sin(2.7*time)
    const upperArm=joint(shoulder,0,0,0,
      carrying ? -.46 - pitch : -.12+.62*swing-.23*sign*(1-stride),0,sign*(carrying ? .13 : .21))
    const elbow=joint(upperArm,0,-32,0)
    model(sleeve,upperArm,lit)
    const bendArm=carrying ? -.91 : -.56-.72*speed-(brace ? .48 : 0)
    const fore=joint(elbow,0,0,0,bendArm,0,-.25*sign)
    model(forearm,fore,lit)
    model(hand,joint(fore,0,-27,0),lit)
  }
  model(tail(time,max(.22,.74*stride+.26*speed),step,spread,lean),body,lit)
}

// The Last Ferry • deck clothes are sewn around the same joints as the
// crossing runner. All rigid sections are shared by the seven seats. Only
// the hem and the scarf move relative to the tailoring.
const indigo=[32,49,66], hide=[99,55,33], rawhide=[166,93,57], canvas=[236,206,149]
const buckle=[230,166,75], tar=[30,34,41]
const twoSides=[-1,1]
const clamp01=x=>max(0,min(1,x))
const lerp=(a,b,t)=>a+(b-a)*t
const ease=x=>clamp01(x)**2*(3-2*clamp01(x))
const sizeJoint=(m,x,y=x,z=x)=>m.map((v,i)=>i<3?v*x:i<6?v*y:i<9?v*z:v)

// A chamfered rectangle follows its own local frame so the stitches,
// webbing and metal fasteners wrap around the body.
function tailoring({surface,loft,oval}) {
  const panel=(c,frame,w,h,d,shine=.29)=>{
    const rim=[[-.86,-1],[.86,-1],[1,-.72],[1,.72],[.86,1],[-.86,1],[-1,.72],[-1,-.72]]
    surface(c,shine,8,6,(_,j,i)=>{
      const [x,z]=rim[i],r=[.01,.92,1,1,.92,.01][j]
      return [x*w*r*.5,h*[-.5,-.5,-.38,.38,.5,.5][j],z*d*r*.5,[.63,.67,.91,1,1.14,1.11][j]]
    },frame)
  }
  const tape=(c,path,w,thick=1)=>{
    surface(c,.23,8,path.length,(t,j)=>{
      const [x,y,z,angle=0]=path[j]
      return [x+cos(angle)*sin(t)*w,y+sin(angle)*sin(t)*w,z+cos(t)*thick,.91+.1*cos(t)]
    })
  }
  const button=(x,y,z,r=1.35)=>{
    oval(bronze,pose(x,y,z),r,r,r*.79,.35,8)
    oval(buckle,pose(x,y+.13,z+.46),r*.78,r*.78,r*.74,.97,8)
  }
  return {panel,tape,button,loft,oval}
}

function stormJacket(parts) {
  const {panel,tape,button,loft,oval}=tailoring(parts)
  // 2 + roughness marks the oilskin dye. Metal, faces and leather have
  // their own colors even when they share the coat's warm tones.
  loft(coat,[[-1,17,14],[4,21,16,0,.64],[8,22,17,0,.85],[10,20,16,0,.73],
    [13,21,16],[18,21.5,15,0,.94],[23,21,15.7],[29,23,16],[37,25,17.2,0,.93],
    [45,26,17.3],[52,25,16],[56,22,14],[60,14,11],[61,9]],2.46,36,undefined,.62)
  loft(indigo,[[.5,18,14],[1,22.3,17.8],[8,22.3,17.8],[8.6,20,16]],.17,30)
  loft(hide,[[1.5,22.6,18.3],[2.5,22.9,18.4],[7,22.7,18.3],[7.5,21,17.9]],.26,30)
  panel(buckle,pose(-2,4.6,18.3),9,7.8,2,.81)
  panel(leather,pose(-2,4.6,19.5),6.1,4.9,1)
  panel(buckle,pose(0,4.8,20.2),3.7,1.5,1,.6)
  // Storm flap, double row of toggles, reinforced pocket.
  tape(shade(coat,.67),[[-4,8,16],[-4,23,15.6],[-4,39,17.6],[-4,54,16]],1.18,1.41)
  for(const s of twoSides) {
    for(let i=0;i<4;i++)button(s*5,14+i*9,16.3+(i>1?1.12:0),1.2)
    const hip=pose(17.6*s,5,11,.05,.79*s,-s*.13)
    panel(leather,hip,12.7,13.4,8)
    panel(hide,joint(hip,0,-1.7,3),11.8,8.6,4)
    panel(rawhide,joint(hip,0,3.8,2.1),12.8,5.6,7)
    oval(buckle,joint(hip,0,2.5,5.7),1.12,1.15,.88,.79,8)
    panel(bronze,pose(12*s,4,-15.86,0,-s*.5),2.7,7.6,1.84)
  }
  panel(shade(coat,.77),pose(14,32,14.18,0,.39),12,11,2.8)
  panel(coat,pose(14,36.8,14.81,0,.39),13.3,4,3.2)
  button(14,36.2,16.55)
  // One continuous satchel sling over the shoulder and around the back.
  const path=[[17,6,12.8],[11,14,15.4],[3,24,17.3],[-4,34,18.4],[-11,43,17.6],[-17,52,13.7],[-19.4,56.9,8.3],[-19.7,58.3,.3]]
  for(const s of twoSides) {
    const points=path.map(([x,y,z])=>[x,y,z*s,.53])
    tape(leather,points,4.28,1.4)
    tape(hide,points.map(([x,y,z,a])=>[x,y,z+s*.91,a]),3.68,1.1)
    for(const side of twoSides)tape(rawhide,points.map(([x,y,z,a])=>[x+side*2.7,y+side*1.71,z+s*1.84,a]),.27,.28)
  }
  panel(buckle,pose(-7,38,20.4,0,-.17,.61),9.44,6.1,1.82,.81)
  panel(leather,pose(-7,38,21.19,0,-.17,.61),6.3,3.7,1)
  panel(buckle,pose(-6.9,38,22.12,0,-.17,.61),6.7,1.21,.8,.82)
  const bag=pose(14.5,4,-15.6,0,-.53,.1)
  panel(leather,bag,22,17,8)
  panel(hide,joint(bag,0,-2,-3),21,13,6)
  panel(rawhide,joint(bag,0,5,-2.4,.15),22.8,8.8,9)
  for(const s of twoSides){
    panel(leather,joint(bag,s*6.45,1.8,-6.29),2.6,12.4,2.1)
    panel(buckle,joint(bag,s*6.45,-1,-7.2),3.9,3.4,1.6,.69)
  }
  // Folded hood. The dark opening and piped lip stay readable at a distance.
  parts.surface(coat,2.37,36,10,(a,j)=>{
    const [y,w,d,z,k]=[[26,3,2,-16,.54],[29,8,5,-16,.75],[34,14,7,-16,1.08],
      [39,19,8,-15,.82],[42,20,9.3,-14,1.03],[46,19,10,-14,.95],[54,21,14,-10,1.12],
      [58,21,15,-9,1.18],[59,20,14.8,-9,.73],[54,17,13,-8,.5]][j]
    return [w*sin(a),y+(1+cos(a))*2.5+sin(a*3)*1.6,z+d*cos(a)+sin(5*a),k]
  })
  oval(indigo,pose(0,55,-10,.13),19,3.6,12,.06,18)
  loft(shade(coat,.82),[[49,17,15],[53,20,17],[61,21,16],[64,17.6,13],[63,16,12]],2.29,30,pose(0,0,0,-.033))
}

function oilskins() {
  const upper=piece(parts=>{
    const {loft,panel}=tailoring(parts)
    loft(coat,[[-37,1],[-35,7],[-32,9.7],[-29,10.1],[-26,9.3,10,0,.73],
      [-23,10.2],[-19,9.8],[-14,10.5],[-10,11.3],[-6,11.8],[1,11.6],[6,10.2],[9,7],[10,.24]],2.43,24,undefined,.61)
    loft(indigo,[[-21,10.82],[-20,11.37],[-14.3,11.68],[-14,11.5]],.23,22)
    loft(canvas,[[-19.4,11.62],[-16.1,11.89]],.35,22)
    loft(shade(coat,.84),[[-7.6,12.1],[-6.3,12.44],[-5,12.32],[-3.4,11.89]],2.3,24)
    panel(indigo,pose(0,-8,11),6.56,6.2,1.42)
    panel(canvas,pose(0,-8,11.84,0,0,.78),3.14,3.14,.91)
  })
  const lower=piece(({loft})=>{
    loft(coat,[[-28,5.8],[-26,7.7],[-21,8.4],[-19,8.1,8.5,0,.75],[-17,9.2],
      [-11,8.3],[-8,9.5],[-5,8,8,0,.81],[-3,9.8],[2,9.6],[6,7],[7,3]],2.46,22,undefined,.74)
    loft(hide,[[-27,8.21],[-25.8,8.64],[-20.6,8.94],[-20.2,8.43]],.21,18)
    loft(rawhide,[[-25,8.85],[-23.6,8.84]],.24)
    loft(indigo,[[-30,5.45],[-28,6.77],[-26,7.4]],.21)
  })
  const glove=piece(({oval,loft})=>{
    loft(leather,[[-10.6,1],[-8,4,4],[-3,5.41,6.3],[-1,5,6],[1.3,4.8,5]],.36,14)
    for(let i=0;i<4;i++)oval(hide,pose(.54,-7+i*.41,3.42-i*2.42,-.22),4.3,3.9,1.79,.24,8)
    oval(rawhide,pose(1,-2,4.5,-.77),3,5,2.8,.18,8)
  })
  const trouser=piece(({loft})=>{
    loft([57,65,75],[[-50,3],[-47,8.3],[-44,9.7,10,1],[-39,10.3,10,1],[-36,10.6,10.3,1,.71],
      [-32,11.7,11,1],[-29,11.3,11],[-20,12,13],[-8,12,14],[0,9,10]],.14,20,undefined,.44)
    loft(hide,[[-32,12.02,11.8,.74],[-28,11.94,11.58,.44]],.16,18)
  })
  const gaiter=piece(parts=>{
    const {loft,panel}=tailoring(parts)
    loft(indigo,[[-22,6],[-16,9],[-11,10.6,10],[-8,10.4,10,0,.85],[-6,11,10.5],[-2,10],[2,9.2],[4,6]],.21,18,undefined,.54)
    panel(tar,pose(0,-4,9.06,.02),13.14,13.1,5.37)
    panel(hide,pose(0,-4,10.81),10.7,9.99,3.82)
    loft(tar,[[-44,7],[-42,8.1],[-39,8.5],[-36,7.6],[-32,8.4],[-26,9.3,9.7,-1],[-19,9.77,10,-1],
      [-16,10.3,10,-1],[-14,10.5,10.7,-1],[-12,10.3,10.5,-1]],.47)
    loft(hide,[[-19,10.3,10.68,-1],[-17,10.59,10.9,-1],[-13.49,11.1,11.43,-1],[-12,10.8,11.2,-1]],.25)
    loft(rawhide,[[-14.72,11.2,11.5,-1],[-13.9,11.23,11.57,-1]],.31)
    for(const s of twoSides)panel(buckle,pose(s*10.74,-15.81,-1,0,s*1.57),4.81,4.12,1.6,.52)
    for(let i=0;i<4;i++)panel(hide,pose(0,-22.3-3.52*i,8.64-.27*i,0,0,.19*(i%2?.8:-1)),8,1.8,1.32)
  })
  return {upper,lower,glove,trouser,gaiter,jacket:piece(stormJacket)}
}

// Caps, hair and colors belong to seats. The same costume is used for
// every draw of the hidden role.
function crewPortrait(id) {
  const beard=id===1||id===4||id===7
  const locks=({4:[128,113,99],5:[63,31,34],6:[119,55,33],7:[56,39,36],8:[86,46,26],9:[46,32,28],10:[162,73,42]})[id]||[52,31,27]
  const knit=({1:[22,57,79],3:[208,98,51],4:[121,51,33],5:[27,78,94],
    6:[54,32,84],7:[154,54,30],8:[52,70,53],9:[13,54,77],10:[151,43,38]})[id]
  const tone=shade([239,155,97],id===3?.79:id===7?.64:id===9?.73:id===6?1.09:1)
  const lip=shade(tone,.64)
  const cream=[247,225,182]
  const scarf=piece(({loft,oval})=>{
    loft(knit,[[51,11,11],[53,15,14,1,.74],[55,17,15,2],[57,17.8,16.3,1,.89],
      [60,17.4,16,1,1.22],[62,17,15.7,1],[64,14.4,13.4,1,.71],[65,11]],.12,24,pose(0,0,1.4,0,0,.036),.4)
    loft(id===1?[46,145,151]:canvas,[[57,18.3,17,1],[58.7,18.3,17,1]],.15,30,pose(0,0,1.4,0,0,.036))
    oval(knit,pose(13.7,60,-11),6.4,6.1,7,.21,10)
  })
  const stream=piece(({surface})=>{
    surface(knit,.16,10,9,(a,j)=>{
      const w=j<3?4.7:5.7
      return [cos(a)*w+2*sin(j*.8),2.2*sin(a),-j*4.4,[.6,1.1,1,.86,1.1,1,1.1,1.4,.74][j]]
    })
    surface(canvas,.15,10,2,(a,j)=>[cos(a)*5.82+2*sin((j+6)*.8),2.3*sin(a),-28.2-j*2.9])
  })
  const head=piece(parts=>{
    const {loft,oval,panel}=tailoring(parts)
    loft(lip,[[-6,8.1],[-1,8.6],[13,8,7.77,2]],.14)
    loft(tone,[[.5,4.6,5,6,.71],[2.5,8,9,4,.86],[7,11,11,3],[11,12.3,12,2.1,1.03],
      [13,12.4,12,2,.94],[15.2,12.4,11.9,2,.87],[18.1,12.3,11.9,2],[22,12.1,12,2],
      [26,10,11,1],[29,5,6]],.1,26)
    if(beard) {
      loft(locks,[[-2,3,4,8,.69],[-.7,6,6,7],[2.4,10,10,5],[6.3,11.5,12,3,.94],[8.2,11.3,12,2]],.08,22,undefined,.31)
      for(let j=-3;j<=3;j++)oval(shade(locks,1.31+.3*cos(j*2.7)),pose(j*2.43,3.8+j*j*.24,13.9-.271*j*j,.17,j*.18,j*.035),1.69,3.79,1.71,.19,8)
    }
    oval(shade(lip,.62),pose(0,6.61,beard?15.02:14.12,0,0,.08),3.7,.64,.64,.07)
    oval(shade(tone,.94),pose(0,13,14.23,-.52),1.91,3.77,1.7,.09)
    oval(tone,pose(0,11.36,15.81),2.27,1.74,2.11,.14)
    for(const s of twoSides) {
      oval(lip,pose(12.13*s,11.96,1.96),2.24,3.9,2.4)
      oval(tone,pose(12.64*s,12.22,2.94),1.92,2.96,1.7)
      if(!beard)parts.ring(buckle,pose(12.79*s,8.23,3.26,1.57),1.63,.65,10)
      oval(locks,pose(s*11.05,11,6,-.39,.2*s,.16*s),1.4,6.1,1.83)
      oval(locks,pose(s*5.25,18.1,13.16,.19,.38*s,.21*s),4.15,1.31,1.13,.09)
      if(beard)oval(shade(locks,.79),pose(3.2*s,8.85,14.43,.04,.34*s,-.23*s),4.21,1.54,1.59,.07)
    }
    // A swept crown with clumps rather than a smooth shell.
    oval(locks,pose(0,17,-2),13.3,13.5,13.1,.19,16)
    oval(locks,pose(0,21.4,7.8),11.75,4.24,7.2,.17,14)
    oval(locks,pose(0,11.7,-6.8),12.32,10.6,8.4,.07,12)
    for(let i=-5;i<=5;i++){
      const side=i*2.14
      oval(shade(locks,1.25+.41*sin(5.43*i)),pose(side,25-i*i*.28,-1,.18+.12*sin(i),-.23+i*.039),
        3.97,5.86+cos(i),14.7-i*i*.122,.27)
      oval(shade(locks,1.34+.3*cos(i)),pose(side,10.52+cos(i)+i*i*.23,-11.87+.28*i*i,.28,.05*i),
        3.24,8.64,4.27,.14,8)
    }
    if(id===1) {
      // The skipper's leather goggles have brass rims and blue glass.
      loft(hide,[[18.62,14.5,15,-.5],[19.1,14.83,15.7,-.5],[23.58,15.1,15.9,-.5],[24.3,14.39,15.3,-.5]],.28,30,pose(0,0,1.1))
      panel(buckle,pose(0,22.2,16),7.6,2.76,2.1,.65)
      for(const s of twoSides) {
        const lens=pose(6.41*s,22.65,14.51,-.39,.41*s)
        oval(leather,lens,6.46,5.93,2.95,.28,14)
        parts.ring(buckle,joint(lens,0,0,2.37,PI*.5),4.67,.9,16)
        oval([34,90,104],joint(lens,0,0,2.84),4.34,4.31,1.04,.91,12)
        oval([125,202,214],joint(lens,1.01,1.54,3.83,0,0,.24),2.04,.87,.41,.8,8)
      }
      for(let i=-3;i<=3;i++)oval(shade(locks,1.6+.47*cos(i)),pose(i*2.41,29.3-.26*i*i,2,.13-.05*i,-.41,.2),4,5.45,12.85-.24*i*i,.25)
    }else if(id===4) {
      // Sou'wester.
      loft([252,182,61],[[17.8,21,22,-2],[19.64,20,20.4,-2],[22,15.92,16.2,-1],[29,14.1,15,-1],
        [34,9,10],[35,1]],.38,30,pose(0,0,1,-.068))
      loft(leather,[[21.3,16.7,17.2],[25,15.8,16.4]],.26,28)
      loft(buckle,[[17.72,21.3,22.56,-2],[19,20.88,22,-2]],.62,26,pose(0,0,1,-.068))
    }else if(id===3||id===6) {
      const cap=id===6?cream:indigo
      loft(cap,[[18.62,14.2,15,-.6],[23,15.6,16.5,-.4],[29,14.4,15.9,-1.7],[34,10.7,12.5,-3],
        [36.2,6,7,-4],[37,.21,.21,-4]],.07,26,undefined,.28)
      loft(shade(cap,.92),[[17.64,14,14.56],[18.43,15.3,16.44],[24.4,16.02,16.93],[25.4,15.27,16.5]],.1,30)
      loft(id===3?cream:knit,[[19.46,15.9,16.77],[21.5,16.03,16.97]],.12,30)
      panel(hide,pose(-7,21.44,15.2,0,-.42),6.77,6.86,1.47)
      panel(buckle,pose(-7,21.76,16.12,0,-.42,.78),3.2,3.2,.9,.42)
      if(id===3)oval([180,69,32],pose(0,37.65,-4),5.41,5.36,5.54,.13,12)
    }else if(id===5){
      loft([255,224,151],[[17.63,14.3,14.5],[20.7,15.6,16.1],[22.3,15.3,16.3]],.14,24,pose(0,0,1.2,-.048))
      oval(locks,pose(0,32.4,-12,.6),10.57,11.49,10.83,.21,16)
      oval(buckle,pose(0,33.44,-11.4,.4),10.97,2.3,11.46,.67)
    }else if(id===7){
      loft([157,57,32],[[18,15.34,16.82],[24,16,17],[29,14,15,-1],[32,2]],.23,24)
      oval([126,58,39],pose(0,20,15,-.16),14.53,1.44,9.79)
      panel(canvas,pose(0,23,17),9.74,5.46,1.13)
      oval(locks,pose(0,2,8,.2),10.5,7.67,7.14,.12)
    }else if(id===9) {
      // Navy watch cap with a headlamp and a raised turquoise watch band.
      loft(knit,[[17,14.4,16],[22,16.3,17.4],[29,14.9,16],[34,10.4,9],[35,2]],.2,28)
      loft([37,181,203],[[20,16.7,18.1],[23,16.8,18.3],[24,16.5,18]],.23,30)
      loft(leather,[[23,16.1,17.65],[27,16.1,17.12]],.32,26)
      panel(hide,pose(0,25.8,17.1),12.8,8.4,3.8,.33)
      parts.ring(buckle,pose(0,26,19,PI*.5),4.6,.9,16)
      oval([255,221,135],pose(0,26,19.5),4.31,4.31,1.66,.92,14)
    }else if(id===10) {
      // A folded scarlet knit cap, cream ribbing and a wool pom.
      const rust=[197,52,37]
      loft(rust,[[17.8,14.9,16],[24,16,17],[29.5,14.7,16],[34.6,11.3,12,-2],[37,3,5,-4]],.17,26)
      loft(knit,[[18.2,16,17],[19,16.7,17.8],[24.8,16.6,17.5],[25.9,15.9,17.1]],.21,26)
      loft(cream,[[20.6,16.82,17.95],[22.3,16.78,17.92]],.28,26)
      oval(cream,pose(0,38,-4),6.1,5.75,6.1,.19,12)
      for(const s of twoSides)oval(locks,pose(s*11.4,6,-6,.43,.12*s),3.7,11,7.5,.22,10)
    }else if(id===8) {
      loft(knit,[[17,14.66,16],[22,15.6,16.7],[24.5,15.5,16.5]],.22,24)
      for(const s of twoSides){
        oval(locks,pose(s*9.41,27.23,-9),8.47,9.77,9.84)
        oval(buckle,pose(s*9.41,29.13,-9),8.73,1.74,9.93)
      }
    }
  })
  const braid=id===6||id===3?piece(({oval})=>{
    for(let j=0;j<7;j++){
      const w=5.96-.42*j
      oval(shade(locks,1.3+.21*sin(j)),pose(1.47*cos(j*3),-3.98*j,-j*.84,.23,0,.44*cos(j*3)),w,5.88,w,.24)
    }
    oval(buckle,pose(0,-23.41,-5),4.1,1.46,4.35,.49)
    oval(locks,pose(0,-28.3,-6,.43),3.87,5.6,4.32,.2)
  }):null
  return {head,braid,scarf,stream}
}

let gear
function sailor(id) {
  if(!gear) {
    gear=oilskins()
    gear.faces={}
    gear.eyes=piece(({oval})=>{
      for(const s of twoSides) {
        const at=pose(5.1*s,0,12.9,0,.36*s)
        oval([49,32,30],at,2.62,1.53,.81,.07,10)
        oval([249,218,180],joint(at,0,.05,.22),2.04,1.09,.73,.11,10)
        oval([32,23,28],joint(at,-.18*s,0,.97),1.18,1.36,.42,.12,8)
        oval([248,234,201],joint(at,-.64*s,.42,1.35),.45,.42,.34,.61,6)
      }
    })
  }
  if(!gear.faces[id]) gear.faces[id]=crewPortrait(id)
  return gear
}

// Inverse kinematics for both work and locomotion. The elbow pole follows
// the body, even when the wrist targets a point in the world.
function armTo(model,kit,root,shoulder,s,target,pole) {
  const offset=[target[9]-shoulder[9],target[10]-shoulder[10],target[11]-shoulder[11]]
  const d=hypot(...offset)||1, ray=offset.map(v=>v/d)
  const out=[0,1,2].map(i=>root[i]*s*pole[0]+root[i+3]*pole[1]+root[i+6]*pole[2])
  const along=ray[0]*out[0]+ray[1]*out[1]+ray[2]*out[2]
  const bend=out.map((v,i)=>v-ray[i]*along)
  const axis=min(31.99,d/2)
  const k=sqrt(32*32-axis*axis)/(hypot(...bend)||1)
  const upper=ray.map((v,i)=>v*axis+k*bend[i])
  const lower=ray.map((v,i)=>v*axis-k*bend[i])
  const link=(p,[x,y,z])=>pose(p[9],p[10],p[11],-atan2(hypot(x,z),-y),atan2(x,z))
  const arm=link(shoulder,upper), fore=link(joint(arm,0,-32,0),lower)
  model(kit.upper,arm)
  model(kit.lower,fore)
  model(kit.glove,joint(fore,0,-27,0))
  return joint(fore,0,-32,0)
}

// From heel strike to toe off the foot travels back at ground speed.
// A cubic with the same end velocities carries it forward under the hip.
// Distances here and in the rest of the tailor's rig are centimetres.
export function footCycle(phase,run,length) {
  const u=(phase/turn%1+1)%1, stance=lerp(.464,.312,run)
  const air=clamp01((u-stance)/(1-stance))
  const rise=sin(PI*air), heel=1-ease(u/.114)
  const push=ease((u-stance+.137)/.137)*(1-ease((air-.13)/.69))
  const pitch=lerp(.42,.78,run)*push-.218*(heel+ease((air-.68)/.31))+.32*run*rise
  const toe=pitch>0?20.5:-8
  const height=8.5*cos(pitch)+toe*sin(pitch)
  const follow=8.5*sin(pitch)+(1-cos(pitch))*toe
  const swing=rise*rise*lerp(11,28,run)*(1+.45*cos(PI*air))
  return {z:(stance*.5-u+ease(air))*length+follow,y:height+swing,pitch}
}

// The cloth shares a fixed index buffer. Bend a reusable grid around the
// two animated thighs instead of allocating a mesh for every painted frame.
function coatHem(m,time,walk,run,beat,feet,slopes) {
  const count=48, rows=11
  if(!m.hem) {
    const mesh=piece(({surface})=>surface(coat,2.34,count,rows,(a,j)=>[sin(a),j,cos(a)]))
    mesh.dynamic=true
    m.hem=mesh
  }
  const v=m.hem.v
  for(let i=0;i<count;i++){
    const a=turn*i/count, side=sin(a), front=cos(a), leg=side>0?1:0
    const slope=slopes[leg], foot=feet[leg]
    for(let j=0;j<rows;j++){
      const n=(j*count+i)*10
      const k=j<3?1-.036*j:(10-j)/8.6
      const wave=sin(a*7-time*2.7+1.5*k)+.69*cos(a*9+time*3.1)
      const wind=(2.3+walk*7.9+run*6.8)*k*k
      const radius=21+(11.5+wave)*k+2.6*sin(k*PI)
      const x=side*radius
      const rise=max(0,front)*min(21,14*max(0,slope))+max(0,-front)*wind*.46
      const y=5.8-k*(39-7.5*front-rise-wave*1.41)
      let z=front*(16+(11.6+wave)*k)-max(0,-front)*wind
        +walk*side*k*beat*4.9
      const edge=abs(x-foot.x)
      if(edge<15.2) {
        const clearance=hypot(slope,1)*sqrt(15.2**2-edge**2)
        const sign=front>0?1:-1
        const push=-y*slope*sign+clearance-z*sign
        z+=sign*(push+hypot(push,2))*.5
      }
      const trim=j===0?.39:j===1?.71:j===2?1.09:j===10?.64:1
      v[n]=x;v[n+1]=y;v[n+2]=z
      for(let c=0;c<3;c++)v[n+6+c]=coat[c]*(trim+.08*wave)
    }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<count;i++) {
    const n=(j*count+i)*10
    const a=i===count-1?n-10*(count-1):n+10, b=i===0?n+10*(count-1):n-10
    const c=j===rows-1?n:n+count*10, d=j===0?n:n-count*10
    const ax=v[a]-v[b],ay=v[a+1]-v[b+1],az=v[a+2]-v[b+2]
    const bx=v[c]-v[d],by=v[c+1]-v[d+1],bz=v[c+2]-v[d+2]
    const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
    const len=hypot(x,y,z)||1
    v[n+3]=x/len;v[n+4]=y/len;v[n+5]=z/len
  }
  return m.hem
}

function deckLegs(model,kit,body,footing,feet) {
  const slopes=[]
  for(const {s,x,y,z,pitch} of feet) {
    const pad=footing?footing(x,z):0
    const down=-y-pad, reach=hypot(down,z)
    const knee=Math.acos(clamp01(reach/88))
    const line=-atan2(z,down)
    const leg=joint(body,x,0,0,line-knee)
    const calf=joint(leg,0,-44,0,2*knee)
    model(kit.trouser,leg)
    model(kit.gaiter,calf)
    model(boot,sizeJoint(joint(calf,0,-44,0,pitch-line-knee,s*.075),1.13,1,1.08))
    slopes.push(max(-1,min(1.33,Math.tan(knee-line))))
  }
  return slopes
}

// The shoulder goes into the roll first. Move the pivot through the
// tucked pose using the head, back, knee and toe clearances as supports.
function tumble(root,k,hip,fold,lean) {
  const spin=turn*ease((k-.053)/.88)
  const p=pose(0,0,0,spin,0,.49*fold)
  const extent=(y,z,r)=>r-p[4]*y-p[7]*z
  const height=max(extent(0,-5,24),extent(39*cos(lean),39*sin(lean)-10,29),
    extent(58*cos(lean)-9,61*sin(lean)+10,19),extent(-23,35,14),extent(-34,-22,13))
  const y=lerp(hip,height+2,fold)
  const z=fold*(-7-15*sin(spin))
  return joint(root,0,y,z,spin,0,.49*fold)
}

export function articulateSailor(model,accessory,options) {
  const {yaw,phase=0,speed=0,scale,time,footing,outfit,movement:m}=options
  const kit=sailor(outfit), face=kit.faces[outfit]
  const idleT=time+outfit*1.381
  const fall=m.fall, floating=m.afloat
  const roll=m.roll, fold=roll?ease(roll/.225)*ease((1-roll)/.243):0
  const engage=1-max(fold,fall,floating)
  const walk=ease(speed/.36)*engage, run=m.run*walk, rest=1-walk
  const work=m.work*engage, low=work*m.low, guard=m.guard*engage
  const shove=m.strike>0?sin(PI*m.strike):0
  const wind=m.wind, hurt=m.hurt
  const beat=cos(phase-.24*PI), shift=sin(phase+.1), bob=cos(2*phase)
  const twist=walk*beat*(.12+.135*run)+rest*.081*sin(idleT*1.87)
    +wind*.7-shove*.83+work*.157*sin(m.effort)+m.bank*.13
  const leaning=.062+.086*walk+.198*run+.328*guard+.35*work+.38*low
    +.092*work*sin(m.effort)+.165*wind+.22*shove-.15*hurt+.208*m.lift
  const pitch=lerp(lerp(leaning,.132,fall),1.359,fold)
  const breath=sin(idleT*2.35)*(.87-.4*walk)+.55*run*sin(2*phase-.79)
  const hip=91.4+breath*.36-walk*(3.52+3.51*bob+run*(2.49+2.7*sin(phase*2)))
    -guard*15-work*12-low*(14+5*sin(m.effort))-.84*wind-5.7*shove-6.1*hurt-5*m.lift
  const side=walk*shift*(2.71-run)+rest*2.32*sin(idleT*1.17)-work*1.61
  const root=pose(0,0,0,0,yaw)
  const prone=fall*(1-floating)
  let body=joint(root,side,hip,0)
  if(roll)body=tumble(root,roll,hip,fold,pitch)
  if(prone>0)body=joint(root,side,lerp(hip,24+116*m.lifted,prone),0,-1.47*prone,0,.31*prone)
  if(floating>0)body=joint(root,side,lerp(hip,-28+5.25*sin(time*2.7),floating),-4,-.067,0,.088*sin(time*2.3))
  const chest=joint(body,0,breath,0,pitch,twist,
    .048*walk*shift+.14*m.bank+.116*hurt+.074*shove+.05*wind)
  model(kit.jacket,chest)
  model(face.scarf,chest)
  const flick=.29*sin(idleT*4.9)+.12*sin(idleT*8.6)
  model(face.stream,joint(chest,14,60,-11,lerp(-1.07,-.24,walk)+.43*flick,
    -.37+.29*flick+.13*shift*walk,.42*flick))
  const glance=(.21*sin(idleT*1.24)+.094*sin(idleT*2.46))*rest*(1-work-guard)
  const gaze=-pitch*.88-.094+.054*walk*sin(2*phase-.3)+.038*sin(idleT*2.59)
    +.392*work+.3*guard-.13*hurt+1.91*fold+.19*fall
  const head=joint(chest,0,60.7,3.54,gaze,glance-.77*twist-m.bank*.34,-.029*shift*walk-.063*hurt)
  model(face.head,head)
  const blink=ease(max(0,(idleT%3.87)-3.676)/.078)*ease((3.87-idleT%3.87)/.088)
  model(kit.eyes,sizeJoint(joint(head,0,15.46,0),1,max(.09,1-blink-.79*fall),1))
  if(face.braid)model(face.braid,joint(head,7.5,12,-14,.27+.38*walk+.147*shift+.09*flick,
    -.33,.29*sin(idleT*2.3)+.2*shift*walk))

  const feet=[]
  const width=lerp(15.1+guard*4.5+work*4.32,10.9,walk)
  for(const s of twoSides) {
    const foot=footCycle(phase+(s>0?0:PI),run,m.strideLength/scale)
    const lift=lerp(8.5,foot.y,walk)
    const idleZ=-s*(10.74+guard*12+work*9.1+wind*13)
    feet.push({s,x:s*width-side*.94,
      y:lerp(lerp(lift-hip,-81+5*s,fall),-33+s*6,fold),
      z:lerp(lerp(idleZ,foot.z,walk),-17+10*s,fold),
      pitch:lerp(foot.pitch*walk,.69,fold)+.27*fall})
  }
  const slopes=deckLegs(model,kit,body,fold||fall||floating?null:footing,feet)
  model(coatHem(m,time,walk,run,beat,feet,slopes),body)

  if(m.fuel)accessory('fuel',joint(chest,0,-12,-36,.015,0,.04*beat*walk))
  if(m.cuffed)accessory('cuffsF',joint(body,0,7.8,29))
  for(const s of twoSides) {
    const shoulder=joint(chest,s*23.56,50.4,0)
    const step=s*cos(phase-.076*PI), reach=sin(m.effort+s*.44)
    const swing=step*walk, power=lerp(1,1.19,run)
    let x=s*(31.5+walk*2.94-6*run)+2.21*rest*sin(idleT*1.58)
    let y=-6+3.2*rest*cos(idleT*2.14+s)+walk*(13+10.7*step*step+run*15.8)-swing*(4+run*5.3)
    let z=13+3.1*s+3.12*rest*sin(idleT*1.84+s)-35*swing*power+17*run
    const to=(a,b,c,k)=>{x=lerp(x,a,k);y=lerp(y,b,k);z=lerp(z,c,k)}
    to(s*24,33+5*s,43,guard)
    to(s*(16.77+5.5*cos(m.effort+s)),m.height-hip+reach*7.7,
      m.distance+s*cos(m.effort)*9.4,work)
    to(s*18+16,46+s*12,32,hurt)
    to(s*18.3,61+6.6*s,9.3,m.lift)
    to(s*7,8,29,m.cuffed)
    const attacking=s===1
    const arc=ease((m.strike-.045)/.64)
    const weight=max(wind,shove>0?ease(m.strike/.128)*ease((1-m.strike)/.29):0)
    if(attacking) {
      if(m.throwing)to(35,51-arc*19,lerp(-21,72,arc),weight)
      else if(m.shot)to(14,47+shove*8,71-shove*11,weight)
      else to(lerp(64,-23,arc),62-arc*37,lerp(7,54,arc)+30*shove,weight)
    }else to(-36,21+13*shove,41-36*shove,weight)
    to(s*38,4+s*8,5+s*2,prone)
    to(s*26,47,37,floating)
    const plant=ease((roll-.09)/.09)*(1-ease((roll-.22)/.17))
    to(s*26,-7+plant*15,31+plant*45,fold)
    const wrist=armTo(model,kit,body,shoulder,s,joint(body,x,y,z),
      [lerp(.44,1,work),-1.42+.54*walk,-.61-.76*run])
    if(attacking && weight>.015 && !m.throwing){
      const tilt=m.shot?-.07-.38*shove:lerp(-.87,.41,arc)
      const grip=pose(wrist[9],wrist[10],wrist[11],tilt,yaw+(m.shot?0:1.04-1.98*arc),-.11)
      accessory(m.shot?'pistolF':'hookF',joint(grip,0,0,m.shot?-4:-12))
    }
  }
}
