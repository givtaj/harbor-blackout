import { Mesh, M, tau, matrix, tint, random } from './geometry.js'
import { surfaces, ground, inside, light, high, house, tower, stand, props, pierZ, pierY, pierWidth, posts, strings } from './terrain.js'
import { lantern, prop, lighthouse, pedestal, frontWall, wall, roof, windowFrame, trawler, searchlight, workboat } from './models.js'

const { PI,cos,sin,abs }=Math
const signs=[-1,1]
const walnut=0x775039, oak=0xa77851, line=0xd4a164, iron=0x3c393a
const stones=[0x93847b,0x927c6a,0x847971,0x817573,0xa3917c,0x897d78,0x968674,0x897974]
const stone=m=>stones[Math.floor(m.random()*stones.length)]

function seaWall(m,length,h,x,z,yaw) {
  m.at(x,h,z,yaw,()=>{
    const n=Math.ceil(length/.64)
    const w=length/n
    for (let i=0;i<n;i++) {
      const px=(i+.5)*w-length/2
      const x0=x+cos(yaw)*px+sin(yaw)*.11
      const z0=z+cos(yaw)*.11-sin(yaw)*px
      const adjacent=ground(x0,z0)
      if (adjacent!=null && adjacent>=h-.27) continue
      m.block(px,.128+m.random()*.018,-.126,w-.009,.254,.32,tint(stone(m),1.23),.034)
      const bottom=adjacent ?? -1.26
      for (let j=0;j<(h-bottom)/.37;j++) {
        const u=(j%2 ? .11 : 0)+px
        m.block(u,-.108-j*.37,-.103,w-.009,.366,.36,stone(m),.027)
      }
    }
  })
}
function stoneQuay(m,a,b,c,d,h) {
  m.box((a+b)*.5,h-2.044,(c+d)*.5,b-a,4,d-c,0x453e39,M.stone)
  // Courses vary in width, edge chips, tint and height. Keep the low road
  // broad enough to read the pool of light even with the camera zoomed out.
  const n=Math.ceil((d-c)/.446)
  const w=(d-c)/n
  for (let j=0;j<n;j++) {
    const z=c+(j+.5)*w
    let x=a
    while (x<b-.0001) {
      let l=Math.min(b-x,.364+m.random()*.57)
      if (b-x-l<.32) l=b-x
      const center=x+l*.5
      if (!(inside(center,z) && z>-2.96 && z<2.96 && center>8 && center<13.2)) {
        const shade=abs(z)<2.5 && center<4.6 && center>-8 ? .78 : .92
        m.block(center,m.random()*.014+h,z,l-.006,.103,w-.006,tint(stone(m),shade),.023+m.random()*.014,M.stone,false)
      }
      x+=l
    }
  }
  seaWall(m,b-a,h,(a+b)*.5,d,0)
  seaWall(m,b-a,h,(a+b)*.5,c,PI)
  seaWall(m,d-c,h,b,(c+d)*.5,PI/2)
  seaWall(m,d-c,h,a,(c+d)*.5,-PI/2)
}

function stairs(m,x,y,z,width,count,length,yaw) {
  m.at(x,y,z,yaw,()=>{
    const run=length/count
    for (let i=0;i<count;i++) {
      const h=(i+1)*.14
      for (let j=0;j<3;j++) m.block((j-1)*width/3,h,run*(i+.5),width/3-.01,h+.37,run+.009,stone(m),.022)
    }
    for (const s of signs) for (let i=0;i<count;i+=2) {
      const h=(i+1)*.14
      m.block((width/2+.011)*s,h+.24,run*(i+1),.19,h+.5,run*2,stone(m),.03)
    }
  })
}

function pier(m,lights,point,length,width,rails,towpath=false) {
  const count=Math.ceil(length/.236), d=length/count
  for (let i=0;i<count;i++) {
    const t=(i+.5)*d
    const [x,y,z,rot]=point(t)
    const w=width+m.random()*.051
    m.at(x,y,z,rot,()=>{
      m.box(0,-.076+m.random()*.012,0,d-.012,.15,w,tint(oak,.68+m.random()*.42),M.wood)
      for (const s of signs) m.cylinder(0,.006,s*(w*.5-.182),.019,.008,iron,M.iron,.019,6)
    })
  }
  const spans=Math.max(2,Math.round(length/2.09))
  for (const s of signs) {
    let last
    for (let i=0;i<=spans;i++) {
      const t=length*(i/spans)
      const [x,y,z,rot]=point(t)
      const at=(u,h)=>[x+sin(rot)*u*s,y+h,z+cos(rot)*u*s]
      const p=at(width*.5-.087,0)
      const ropePoint=at(width*.5-.01,towpath?.54:.72)
      const braced=rails.includes(s)
      const postHeight=braced?(towpath?.61:.878):.06
      m.box(p[0],y+(postHeight-2.36)/2,p[2],.173,postHeight+2.36,.181,walnut,M.wood)
      m.cylinder(p[0],y+postHeight-.064,p[2],.125,.065,iron,M.iron,.125,8)
      if (braced) {
        for (let k=0;k<3;k++) m.cylinder(p[0],y+postHeight-.212+k*.034,p[2],.122,.032,line,M.wood,.122,8)
        if ((i%3===1 || (length>10 && i===spans-1)) && (s===-1 || rails.length===1)) {
          // Short lamps on the towpath leave clearance for the two lines.
          lantern(m,p[0],y+postHeight,p[2],towpath?.61:.91)
          lights.push([p[0],y+(towpath?.77:1.09),p[2],1.28])
        }
      }
      if (last) {
        m.rod(last.rail,at(width*.5-.237,-.226),.144,walnut,M.wood,.144,6)
        m.rod([last.p[0],last.p[1]-1.29,last.p[2]],at(width*.5-.137,-.21),.085,walnut,M.wood,.089,5)
        if (braced) m.rope(last.rope,ropePoint,.164,.035,line,10)
      }
      last={p,rail:at(width*.5-.237,-.226),rope:ropePoint}
    }
  }
}

function rocks(m,x,y,z,r,amount) {
  for (let k=0;k<amount;k++) {
    const px=x+(m.random()-.5)*r*1.9,pz=z+(m.random()-.5)*r*1.67
    if (ground(px,pz)!=null) continue
    const w=r*(.22+.48*m.random()), h=w*(.7+m.random()*.76)
    const count=5+Math.floor(m.random()*3)
    const hue=tint(stone(m),.62+m.random()*.31)
    const layers=[]
    for (let j=0;j<3;j++) {
      const ring=[]
      for (let i=0;i<count;i++) {
        const angle=i*tau/count+.127*j
        const l=w*(1-.24*j)*(.77+m.random()*.47)
        ring.push([px+cos(angle)*l+.17*j*w,y+h*(.48*j+.15*m.random()-.51),pz+sin(angle)*l*.87])
      }
      layers.push(ring)
      if (j) for (let i=0;i<count;i++) {
        const a=layers[j-1],b=ring,l=(i+1)%count
        m.face([a[i],b[i],b[l]],hue,M.rock)
        m.face([a[i],b[l],a[l]],tint(hue,1.08),M.rock)
      }
    }
    m.face(layers.at(-1).reverse(),tint(hue,1.18),M.rock)
  }
}

function post(m,lights,x,z,h=1.65) {
  const y=ground(x,z)??high
  m.box(x,y+h/2,z,.177,h,.186,walnut,M.wood)
  m.cylinder(x,y,z,.219,.24,iron,M.iron,.167,8)
  m.cylinder(x,y+h-.09,z,.184,.095,iron,M.iron,.184,8)
  lantern(m,x,y+h,z,1.17)
  lights.push([x,y+h+.268,z,1.95])
}

function workshop(batch,lights) {
  const [a,b,c,d]=house, w=b-a,depth=d-c, mid=(a+b)*.5
  batch('floor',m=>{
    for (let i=0;i<20;i++) m.box(mid,high-.012,c+(i+.5)*depth/20,w,.09,depth/20-.008,
      tint(oak,.78+m.random()*.38),M.wood)
    for (const z of [-3.23,3.23]) m.box(mid,high+.169,z,w,.3,.28,walnut,M.wood)
    pedestal(m,stand[0],high+.034,stand[1])
    pedestal(m,light[0],high,light[2])
    for (const s of signs) m.box(light[0],high+1.106,light[2]+s*.381,.109,.43,.102,iron,M.iron)
  })
  batch('west',m=>m.at(a,high,0,-PI/2,()=>frontWall(m)))
  batch('east',m=>m.at(b,high,0,PI/2,()=>wall(m,depth,false,true)))
  for (const s of signs) batch(s<0?'north':'south',m=>m.at(mid,high,s*d,s<0?PI:0,()=>wall(m,w,true)))
  batch('roof',m=>m.at(mid,high,0,0,()=>roof(m,w,depth)))
  lights.push([6.91,high+2.34,-.63,2.38],[7.09,high+1.78,-1.89,.94],[7.49,high+1.54,.9,1.84],
    [11.72,high+.77,-1.85,1.71],[10.49,high+1.34,-2.46,1.53],[12.15,high+1.34,2.55,1.7],
    [12.93,high+2,.65,1.16],[9.1,high+2,1.74,1.37])
}

function village(batch,lights) {
  // Bell towers and lit windows continue beyond the playable shore.
  for (const [x,z,width,depth,yaw,base] of [
    [-18.65,-3.38,4.52,5.17,PI/2,0],[-18.85,2.4,4.7,6.12,PI/2,0],
    [20,-10.25,5.95,6,-PI/2,high],[20,-3.88,5.9,6.34,-PI/2,high],
    [20,1.9,5.91,5.16,-PI/2,high],[19.65,13.89,5,6.04,-PI/2,high]
  ]) {
    batch('village',m=>{
      m.box(x,base-1,z,width+.72,2,depth+.36,0x64564d,M.stone)
      m.box(x,base+1.6,z,width,3.2,depth,0xf5dfc2,M.lime)
      m.at(x,base,z,0,()=>roof(m,width,depth,false))
      m.at(x,base,z,yaw,()=>{
        for (const s of signs) windowFrame(m,s*depth*.283,1.77,width*.5,1.06,1.24)
        m.box(0,1.16,width*.5,.99,2.29,.21,0x295174,M.wood)
        m.box(0,2.36,width*.5,1.1,.12,.43,walnut,M.wood)
        lantern(m,0,2.48,width*.5+.17,.78)
      })
    })
    lights.push([x+sin(yaw)*(width*.5+.43),base+2.42,z,2.39])
  }
  const rng=random(1290)
  for (let j=0;j<20;j++) {
    batch('distant',m=>{
      const a=j*tau/20
      m.at(42*cos(a),-1,39*sin(a),-a-PI/2,()=>{
        m.box(0,1,0,15,2,11,0x494341,M.rock)
        for (let i=0;i<5;i++) {
          const x=(i-2)*3.2, h=2+7*rng(), z=1.8*rng()
          m.box(x,1+h*.5,z,3.27,h,5,0xc0ad99,M.lime)
          m.box(x,1.08+h,z,3.38,.165,5.2,0xa85533,M.tile)
          for (let k=0;k<4;k++) {
            if (rng()<.28 || k>1 && h<4.2) continue
            m.box(x+(k%2?-.74:.74),h-.54-Math.floor(k/2)*2.1,z+2.51,.64,1,.04,0xffbb60,M.window)
          }
        }
      })
    })
  }
}

export function buildWorld() {
  const groups=[],lights=[]
  function batch(name,build) {
    const m=new Mesh(332+groups.length*97)
    build(m)
    if (m.size) groups.push({...m.finish(),name})
  }
  for (const [name,a,b,c,d,h,surface,rx=0,rz=0] of surfaces) {
    batch('ground',m=>{
      if (surface==='stone') stoneQuay(m,a,b,c,d,h)
      if (surface==='stairs') {
        if (rx) stairs(m,a,h,(c+d)/2,d-c,6,b-a,PI/2)
        else stairs(m,(a+b)/2,h+rz,d,b-a,8,d-c,PI)
      }
      if (surface==='wood') {
        const alongX=b-a>d-c, length=alongX?b-a:d-c
        const point=t=>alongX ? [a+t,h+t*rx/length,(c+d)*.5,0] : [(a+b)*.5,h+t*rz/length,c+t,-PI/2]
        const rails=['South pier','Old moorings','North jetty'].includes(name) ? [1] : [-1]
        pier(m,lights,point,length,alongX?d-c:b-a,rails,name==='South pier')
      }
    })
  }
  batch('ground',m=>pier(m,lights,t=>[t-8,pierY(t-8),pierZ(t-8),0],12.6,pierWidth,[-1]))
  workshop(batch,lights)
  for (const [type,x,z,w,d] of props) batch('prop',m=>prop(m,type,x,ground(x,z)+(inside(x,z)?.033:0),z,w,d))
  batch('tower',m=>lighthouse(m,tower[0],1.96,tower[1]))
  lights.push([tower[0],4.78,tower[1]+2.1,2.21])
  for (const [x,z,h] of posts) batch('post',m=>post(m,lights,x,z,h))
  for (const [x,z] of [[-12.1,-4.41],[7.8,-7.72],[11.04,15.55]]) lights.push([x,1.95+ground(x,z),z+.75,1.65])
  for (const [x,y,z,r,n] of [
    [4.18,-.34,-3.11,.94,12],[4.31,-.42,-7.52,1.28,13],[4.38,-.3,3.38,.75,12],
    [-2.31,-.58,-4.12,.8,5],[.11,-.54,-2.95,.7,7],[-7.88,-.39,4.91,1.54,10],
    [2.28,-.48,5.02,1.26,10],[-3.89,-.39,4.4,1.2,8],[.13,-.54,3.98,.93,6],
    [-12.1,-.38,-6.47,1.54,11],[-12.6,-.29,6.58,1.73,13],
    [15.85,-.24,-20.3,1.82,21],[14.12,-.31,-14.53,1.21,12],[8.1,-.29,-17.35,1.68,16],
    [12,-.14,-23,2,17],[16.16,-.31,5.86,1.82,15],[7.06,-.34,15.1,1.52,11],
    [-17,-.35,8.52,2.62,20],[-14,-.27,-15,2.26,9],[-8,-.25,-22,2.44,15],
    [-6,-.31,21.8,3.4,23],[6,-.31,-29,2.88,15],[22,-.27,8.2,2.2,12]
  ]) batch('rocks',m=>rocks(m,x,y,z,r,n))
  village(batch,lights)
  const boats=[
    {x:-2.82,z:-8.48,yaw:.031,large:true},
    {x:-12.61,z:-10.69,yaw:1.55,large:false},
    {x:-7.68,z:9.11,yaw:-1.64,large:false},
    {x:9.2,z:8.91,yaw:2.99,large:false},
    {x:-22.41,z:-17.73,yaw:.6,large:true},
    {x:12.32,z:21.31,yaw:-.8,large:true}
  ]
  batch('rigging',m=>{
    m.rope([-.17,.13,-7.72],[.4,1.29,-6.76],.265,.032,line)
    m.rope([-5.51,.24,-7.89],[-6.02,.92,pierZ(-6.02)-.92],.32,.035,line)
    m.rope([-12.5,.42,6.16],[-13.06,.02,6.98],.22,.024,line)
    for (const [x,z] of strings) {
      const y=ground(x,z)
      for (const n of signs) m.cylinder(x,y,z+n*3,.067,3.5,walnut,M.wood)
      const a=[x,y+3.46,z-3],b=[x,y+3.46,z+3]
      m.rope(a,b,.58,.019,iron)
      for (let j=0;j<12;j++) {
        const t=(j+.5)/12,h=y+3.46-2.32*t*(1-t)
        m.ball([x,h-.055,z-3+6*t],.049,.067,.049,j%3===0?0xff9f33:0xffe6aa,M.fire,6)
      }
    }
  })
  lights.push([4.75,1.71,7.23,1.22])
  return {groups,lights,boats,large:trawler(),small:trawler(true),lamp:searchlight(),ferry:workboat()}
}
