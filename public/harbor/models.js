import { M, Mesh, add, mix, tint, matrix, tau } from './geometry.js'

const iron=0x443c38, dark=0x2d2726, brass=0xb97832, copper=0xb15b30
const oak=0x925434, drift=0xb07848, rope=0xd6a361, night=0x1d3853, blue=0x25619a
const { sin, cos, PI }=Math
const signs=[-1,1]

export function lantern(m,x,y,z,size=1) {
  m.at(x,y,z,0,()=>{
    const r=size*.132
    for (const [h,w,d,w2,c,mat] of [
      [0,1.22,.045,1.18,dark,M.iron],[.045,1.18,.042,.86,brass,M.brass],
      [.08,.95,.275,.88,0xffdb79,M.fire],[.35,1.12,.04,1.26,dark,M.iron],
      [.39,1.36,.092,.48,copper,M.brass],[.48,.55,.04,.47,iron,M.iron]
    ]) m.cylinder(0,h*size,0,r*w,d*size,c,mat,r*w2,10)
    for (let i=0;i<6;i++) {
      const px=sin(i*PI/3)*r,pz=cos(i*PI/3)*r
      m.cylinder(px,.063*size,pz,.011*size,.29*size,iron,M.iron,.011*size,5)
    }
    m.ring([0,.209*size,0],[0,1,0],r,.012*size,dark,M.iron,12)
    m.ring([0,.526*size,0],[0,0,1],.059*size,.012*size,brass,M.brass,10)
  })
}

function coil(m,x,y,z,r,loops=4) {
  const points=[]
  for (let i=0;i<=loops*20;i++) {
    const t=i*tau/20,f=i/(loops*20),w=r*(.75+.25*cos(f*tau)+.04*sin(t*3))
    points.push([x+w*sin(t),y+.036+f*loops*.054+.013*cos(t*2),z+w*.91*cos(t)])
  }
  m.tube(points,.032,rope,M.wood)
  m.rope([x,y+.035,z+r],[x+r*1.6,y+.032,z+.09],-.02,.029,rope)
}
function barrel(m,r) {
  const h=r*2.7
  const n=14
  for (let i=0;i<n;i++) {
    const a=tau*i/n,b=a+tau*.964/n
    const c=tint(oak,.78+m.random()*.55)
    for (const [u,v,w,d] of [[0,.5,.84,1],[.5,1,1,.84]]) {
      m.face([[r*w*sin(a),h*u,r*w*cos(a)],[r*w*sin(b),h*u,r*w*cos(b)],
        [r*d*sin(b),h*v,r*d*cos(b)],[r*d*sin(a),h*v,r*d*cos(a)]],c,M.wood,[1,i%4<2?0:2],i)
    }
  }
  for (const f of [.06,.26,.74,.94]) {
    const radius=r*(1.027-.32*Math.abs(f-.5))
    m.cylinder(0,h*(f-.034),0,radius,.06*h,iron,M.iron,radius,n)
  }
  m.cylinder(0,h-.039,0,r*.86,.027,drift,M.wood,r*.86,n)
  m.ring([0,h,0],[0,1,0],r*.833,.017,oak,M.wood,n)
  if (m.random()>.48) coil(m,0,h,0,r*.77,3)
}
function crate(m,r) {
  const h=r*1.85
  m.box(0,h*.5,0,r*1.9,h,r*1.9,oak,M.wood)
  for (const s of signs) {
    for (const k of signs) m.box(s*r*.925,h*.5,k*r*.925,.1,h+.05,.1,drift,M.wood)
    for (const y of [.07,h-.07]) {
      m.box(0,y,r*s,2*r,.116,.067,drift,M.wood)
      m.box(r*s,y,0,.067,.116,2*r,drift,M.wood)
    }
    m.rod([-r*.82,.115,r*s],[r*.82,h-.115,r*s],.062,drift,M.wood,.062,5)
    m.rod([r*s,.115,-r*.82],[r*s,h-.115,r*.82],.062,drift,M.wood,.062,5)
    for (let i=-1;i<=1;i++) {
      m.box(i*r*.45,h*.5,s*r*.954,.014,h-.22,.012,dark)
      m.box(s*r*.954,h*.5,i*r*.45,.012,h-.22,.014,dark)
    }
  }
  for (let i=-2;i<=2;i++) m.box(0,h+.012,i*r*.39,r*1.85,.044,r*.373,drift,M.wood)
}
function urn(m,r,potted) {
  const profile=[[0,.48],[.13,.68],[.83,1],[1.44,.91],[1.77,.57],[2,.45],[2.12,.56],[2.22,.55]]
  const hue=potted ? 0xb96945 : 0xba6a37
  for (let i=1;i<profile.length;i++) {
    const [y,a]=profile[i-1],[t,b]=profile[i]
    m.cylinder(0,r*y,0,a*r,(t-y)*r,hue,M.tile,b*r,16)
  }
  m.cylinder(0,2.218*r,0,r*.43,.01,0x331e19,M.plain)
  for (const s of signs) m.ring([s*r*.7,r*1.61,0],[0,0,1],r*.23,.037,hue,M.tile,11)
  if (!potted) return
  for (let i=0;i<37;i++) {
    const a=i*2.4,h=.3+m.random()*.8,b=.14+m.random()*.67
    const leaf=[[0,2*r+.05,0],[b*.55*sin(a),2*r+h*.74,b*.55*cos(a)],[b*sin(a),2*r+h,b*cos(a)]]
    const w=scale=>[scale*cos(a),0,-scale*sin(a)]
    const c=tint(i%3 ? 0x658032 : 0x2d6241,.7+m.random()*.7)
    for (const s of signs) m.face([leaf[0],add(leaf[1],w(s*.116)),leaf[2],leaf[1]],c,M.cloth)
    if (i%4===0) m.ball(leaf[2],.067,.056,.067,0xd94741,M.cloth,5)
  }
}
function trap(m,y) {
  const point=(x,t)=>[x,y+.04+.53*sin(t*PI),.48*cos(t*PI)]
  for (let i=0;i<=12;i++) {
    const x=-.77+i*1.54/12
    const arc=Array.from({length:11},(_,j)=>point(x,j/10))
    const rib=i%4===0
    m.tube(arc,rib?.037:.008,rib?drift:rope,M.wood)
  }
  for (let i=0;i<=10;i++) {
    const p=point(-.8,i/10),q=point(.8,i/10)
    const rib=i%5===0,r=rib?.032:.009
    m.rod(p,q,r,rib?oak:rope,M.wood,r,5,false)
  }
  for (const s of signs) {
    for (let j=0;j<=9;j++) m.rod(point(s*.77,j/9),[s*.77,y+.1,0],.011,rope,M.wood,.011,4,false)
  }
}
function bench(m,w,z,market) {
  const h=.98
  for (const s of signs) for (const k of signs) m.box(s*(w-.08),h/2,k*(z-.085),.094,h,.095,oak,M.wood)
  for (const y of [.24,h]) for (let i=0;i<4;i++) m.box(0,y,(i-1.5)*z/2,w*2,.09,z*.48,drift,M.wood)
  if (market) {
    for (const s of signs) {
      m.box(s*w,1.13,0,.07,.29,z*2,oak,M.wood)
      m.box(0,1.13,s*z,2*w,.24,.062,oak,M.wood)
    }
    m.box(0,1.13,0,.08,.28,z*2,oak,M.wood)
    for (let j=0;j<5;j++) for (let i=0;i<10;i++) {
      const x=w*((i+.5)/5-1),pz=z*((j+.5)/2.5-1)
      m.ball([x,1.19+m.random()*.09,pz],.114,.105,.114,tint(i<5?0xff9324:0xd54d29,.82+m.random()*.25),M.plain,6)
    }
    for (const s of signs) {
      m.cylinder(s*w,0,-z,.05,2.61,oak,M.wood)
      m.rod([s*w,2.4,-z],[s*w,2.15,1.02],.042,oak,M.wood)
    }
    for (let i=0;i<12;i++) {
      const x=(i-6)*w/6, b=x+w/6
      const c=i%2 ? 0x963735 : 0xf6d598
      m.face([[x,2.61,-z],[x,2.28,1],[b,2.28,1],[b,2.61,-z]],c,M.cloth)
      m.face([[x,2.28,1],[x,2.08,1.08],[(x+b)/2,2.04,1.09],[b,2.08,1.08],[b,2.28,1]],c,M.cloth)
    }
  } else {
    m.box(.1,h+.056,0,.88,.015,.59,0xffdda1,M.lime)
    m.box(.16,h+.067,.13,.43,.01,.03,0x653428,M.wood)
    m.box(-.85,h+.28,0,.46,.49,.35,0x4d4647,M.iron)
    for (let j=-2;j<=2;j++) m.rod([-.85+j*.056,1.12,.19],[-.85+j*.056,1.4,.19],.012,brass,M.brass)
    lantern(m,w-.19,1.04,0,.91)
    coil(m,.39,.278,0,.32,4)
  }
}

export function prop(m,type,x,y,z,w,d) {
  const angle=['bench','cart','mooring'].includes(type) ? 0 : (m.random()-.5)*.24
  m.at(x,y,z,angle,()=>{
    switch (type) {
      case 'mooring':
        for (const [h,r,l] of [[0,.223,.09],[.09,.149,.27],[.355,.204,.062]]) m.cylinder(0,h,0,r,l,iron,M.iron,r,12)
        if (m.random()>.64) for (let j=0;j<3;j++) m.ring([0,.13+j*.055,0],[0,1,0],.17,.029,rope,M.wood,12)
        break
      case 'barrel': barrel(m,w); break
      case 'crate': crate(m,w); break
      case 'net':
        trap(m,0)
        if (m.random()>.45) trap(m,.58)
        break
      case 'urn': case 'planter': case 'pot': urn(m,w,type!=='urn'); break
      case 'stove':
        m.box(0,.66,0,.79,1.18,.76,iron,M.iron)
        m.box(0,.65,.417,.64,.59,.12,brass,M.brass)
        m.box(0,.65,.49,.54,.49,.04,0xff8e27,M.fire)
        for (let i=-2;i<=2;i++) m.box(i*.101,.65,.524,.033,.54,.051,dark,M.iron)
        m.box(0,1.27,0,.96,.08,.88,dark,M.iron)
        m.cylinder(0,1.29,-.13,.156,2.35,iron,M.iron)
        break
      case 'cart': case 'bench': bench(m,w,d,type==='cart'); break
    }
  })
}

export function pedestal(m,x,y,z) {
  m.at(x,y,z,0,()=>{
    m.box(0,.085,0,.95,.17,.95,iron,M.iron)
    m.box(0,.185,0,.84,.06,.84,brass,M.brass)
    for (const s of signs) for (const k of signs) m.cylinder(s*.37,.21,k*.37,.041,.055,iron,M.iron,.047,6)
    for (const [h,r,l,v,c] of [[.2,.37,.09,.38,iron],[.29,.34,.47,.21,iron],[.74,.26,.088,.27,brass],
      [.82,.22,.11,.21,iron],[.91,.3,.04,.3,brass],[.95,.3,.084,.33,iron],[1.034,.34,.036,.34,brass]]) {
      m.cylinder(0,h,0,r,l,c,c===iron?M.iron:M.brass,v,16)
    }
    for (let i=0;i<6;i++) {
      const a=i*PI/3
      m.rod([.348*sin(a),.28,.348*cos(a)],[.213*sin(a),.76,.213*cos(a)],.023,brass,M.brass)
    }
    m.cylinder(0,1.07,0,.285,.009,dark,M.iron)
  })
}

export function searchlight() {
  const m=new Mesh()
  for (const [z,r,d,r2,c] of [[-.48,.16,.17,.32,iron],[-.31,.32,.49,.375,iron],[.18,.375,.29,.315,0x705038],
    [.47,.33,.071,.32,brass],[.54,.276,.016,.274,0xffedb5]]) {
    m.rod([0,0,z],[0,0,z+d],r,c,c===0xffedb5?M.fire:M.brass,r2,24)
  }
  for (const z of [-.3,-.24,.15,.19,.42,.49]) m.ring([0,0,z],[0,0,1],z<0?.323:z>.25?.333:.376,.022,brass,M.brass,24)
  m.rod([-.411,0,0],[.411,0,0],.083,iron,M.iron)
  for (const s of signs) {
    m.ring([s*.407,0,-.139],[1,0,0],.25,.025,iron,M.iron)
    for (let j=0;j<4;j++) m.rod([s*.407,0,-.139],[s*.407,.23*sin(j*PI/2),-.139+.23*cos(j*PI/2)],.014,brass,M.brass)
  }
  return m.finish()
}

// Lapped strakes follow the changing beam and sheer of the fishing boats.
// Local waterline is y=0. The whole boat heaves and rolls about its centre.
export function trawler(small=false) {
  const m=new Mesh(113)
  const length=small?4.22:7.07, width=small?.9:1.29
  const curve=t=>width*(.026+.974*Math.pow(Math.max(.0001,sin(PI*t)),.57))*(1.09-.22*t)
  const rise=t=>.31*Math.pow(t*2-1,4)+.19*t
  const hull=(t,h,r,s)=>[(t-.5)*length*(.92+.08*r),h+rise(t)*r,s*r*curve(t)]
  const levels=small ? [[-.6,.51],[.01,.88],[.22,.96],[.41,1],[.51,1.04]]:
    [[-.7,.45],[-.04,.81],[.205,.9],[.404,.959],[.615,1],[.79,1.01],[.941,1.032]]
  const paint=small ? [0x6f3022,0xce5431,0xeee2be,0x32756f] :
    [0x613326,0x9e2c21,0xe6cfb0,0xe6d6c6,0xe2cbae,blue]
  const last=levels.at(-1), deck=small?.2:.64
  for (let i=0;i<24;i++) {
    const a=i/24,b=(i+1)/24
    for (const s of signs) {
      for (let j=0;j<levels.length-1;j++) {
        const [h,r]=levels[j],[h2,r2]=levels[j+1]
        m.face([hull(a,h,r,s),hull(b,h,r,s),hull(b,h2,r2,s),hull(a,h2,r2,s)],tint(paint[j],.96+m.random()*.09),M.wood,[0,1])
        m.rod(hull(a,h2,r2,s),hull(b,h2,r2,s),j===levels.length-2?.047:.011,
          j===levels.length-2?night:tint(paint[j],.61),M.wood,undefined,5,false)
      }
      if (i%3===0) m.rod(hull(a,deck,.93,s),hull(a,last[0]+.12,1,s),.045,drift,M.wood)
    }
    m.face([hull(a,deck,.97,-1),hull(a,deck,.97,1),hull(b,deck,.97,1),hull(b,deck,.97,-1)],tint(oak,.92+m.random()*.18),M.wood,[2,0])
  }
  for (const t of [0,1]) m.rod(hull(t,-.6,.44,0),hull(t,last[0]+.19,1,0),.088,blue,M.wood)
  if (small) {
    for (const x of [-1,0,1]) m.box(x,.467,0,.29,.066,curve(x/length+.5)*1.955,drift,M.wood)
    m.rod([-1.66,.58,-.59],[1.17,.71,.44],.036,oak,M.wood)
    return m.finish()
  }
  const cab=.55
  m.box(cab,1.527,0,1.88,1.72,1.52,0xe6d2b5,M.wood)
  m.box(cab,.966,0,1.91,.54,1.565,0x347194,M.wood)
  m.box(cab,2.4,0,2.12,.15,1.79,blue,M.wood)
  for (const s of signs) {
    for (let i=0;i<2;i++) {
      const x=cab+(i-.5)*.81
      m.box(x,1.93,s*.765,.636,.65,.057,oak,M.wood)
      m.box(x,1.93,s*.8,.54,.547,.051,0xffbb4a,M.window)
      m.box(x,1.93,s*.84,.034,.59,.056,dark,M.iron)
    }
    for (const t of signs) {
      m.box(cab+s*.95,1.92,t*.35,.05,.611,.583,iron,M.wood)
      m.box(cab+s*.982,1.92,t*.35,.051,.502,.45,0xfccb70,M.window)
    }
    const p=hull(.72,.93,1.02,s)
    m.rod(p,add(p,[0,-.372,s*.174]),.02,rope,M.wood)
    m.ball(add(p,[0,-.42,s*.153]),.207,.26,.207,0xd34025,M.iron,12)
  }
  m.cylinder(.14,2.41,0,.166,.49,iron,M.iron)
  m.cylinder(.14,2.82,0,.209,.073,dark,M.iron)
  m.box(.85,2.55,0,.55,.175,.44,0xc0ad8a,M.wood)
  m.rod([1.37,2.5,0],[1.37,3.8,0],.022,iron,M.iron)
  lantern(m,1.37,3.34,0,.64)
  m.cylinder(-1.37,.7,0,.102,4.35,oak,M.wood,.066,9)
  m.rod([-1.37,4.61,-1.34],[-1.37,4.61,1.34],.045,drift,M.wood)
  m.cylinder(-1.37,4.82,0,.108,.056,brass,M.brass)
  for (const s of signs) {
    for (const t of [.09,.84]) m.rope([-1.37,4.61,s*1.15],hull(t,.96,1,s),.139,.018,dark)
    m.rope([-1.37,4.82,0],[-1.37,1.16,s*1.26],.15,.016,rope)
  }
  m.rope([-1.37,4.88,0],[1.37,3.72,0],.32,.014,dark)
  m.face([[-1.36,5,0],[-2.2,4.92,.17],[-2.29,4.58,.08],[-1.36,4.71,0]],0xd84b31,M.cloth)
  for (const s of signs) m.box(2.16,1.04,.47*s,.1,.76,.14,iron,M.iron)
  m.rod([2.17,1.37,-.58],[2.17,1.37,.58],.214,oak,M.wood)
  for (let i=-6;i<=6;i++) m.ring([2.17,1.37,i*.065],[0,0,1],.223,.031,i%6===0?iron:rope,M.wood,12)
  m.at(-2.01,.7,0,.23,()=>crate(m,.45))
  coil(m,.62,.65,.95,.27)
  // A net draped over the port gunwale, with a loose lower edge.
  const net=(u,v)=>{
    const x=-1.24+(u-.5)*(1.73-.48*v)
    const p=curve(x/length+.5)
    return [x,1.38-.99*v+.15*sin(u*PI*3)-.19*sin(u*PI)*v,
      p*(.7+.47*sin(1.89*v))+.05*sin(6*u)]
  }
  for (let i=0;i<=12;i++) {
    const n=i/12,r=i%12===0?.025:.011
    m.tube(Array.from({length:11},(_,j)=>net(n,j/10)),r,rope,M.wood,4)
    m.tube(Array.from({length:14},(_,j)=>net(j/13,n)),r,rope,M.wood,4)
  }
  return m.finish()
}

export function lighthouse(m,x,y,z) {
  m.at(x,y,z,0,()=>{
    for (const [h,b,t,r,c] of [[0,2.04,.33,1.98,0x82766c],[.33,1.88,2.04,1.65,0xe7d9bb],
      [2.37,1.65,1.75,1.46,0xb63d26],[4.12,1.46,2,1.22,0xe5dac0],[6.12,1.22,1.53,1.07,0xbc4524],
      [7.65,1.15,.39,1.69,iron],[8.04,1.81,.17,1.79,dark],[8.21,1,.28,1,iron],
      [8.49,.89,1.37,.89,0xffd877],[9.86,1.1,.19,1.1,dark],[10.05,1.17,.91,.08,0xbf4f2e]]) {
      m.cylinder(0,h,0,b,t,c,c===0xffd877?M.fire:h<.1?M.stone:h<7.6?M.lime:M.iron,r,24)
    }
    for (let i=0;i<16;i++) {
      const t=i*tau/16
      m.cylinder(1.62*sin(t),8.2,1.62*cos(t),.037,.89,iron,M.iron)
      if (i%2===0) m.cylinder(.92*sin(t),8.42,.92*cos(t),.046,1.45,iron,M.iron)
    }
    for (const h of [8.53,9.08]) m.ring([0,h,0],[0,1,0],1.62,.052,iron,M.iron,32)
    m.box(0,1.31,1.72,1.21,2.24,.39,night,M.wood)
    for (let i=-2;i<=2;i++) m.box(.215*i,1.31,1.94,.195,2.13,.09,blue,M.wood)
    m.box(0,2.51,1.82,1.46,.17,.48,0xb9a68c,M.stone)
    for (const s of signs) m.box(.657*s,1.29,1.85,.137,2.3,.27,0xdccda8,M.stone)
    lantern(m,0,2.6,1.84,1.2)
    for (const s of signs) m.at(0,0,0,PI*s*.57,()=>{
      m.box(0,3.66,1.53,.61,1.05,.17,night,M.wood)
      m.box(0,3.69,1.62,.46,.88,.031,0xffc167,M.window)
    })
  })
}

export function windowFrame(m,x,y,z,w=1.27,h=1.36,shutters=true) {
  m.at(x,y,z,0,()=>{
    m.box(0,0,0,w+.26,h+.25,.13,0x927966,M.stone)
    m.box(0,0,.074,w+.055,h+.08,.11,night,M.wood)
    m.box(0,0,.139,w-.1,h-.14,.052,0xffbd56,M.window)
    for (let i=-1;i<=1;i++) m.box(w*i*.245,0,.19,.05,h,.055,dark,M.wood)
    m.box(0,0,.194,w,.067,.068,dark,M.wood)
    m.box(0,-h/2-.078,.086,w+.39,.125,.324,0xb7a18b,M.stone)
    m.box(0,h/2+.116,.062,w+.33,.15,.23,0xa69783,M.stone)
    if (shutters) for (const s of signs) {
      m.at((w*.73+.079)*s,0,.171,-s*.13,()=>{
        for (let j=-1;j<=1;j++) m.box(j*w*.144,0,0,w*.135,h+.09,.112,tint(blue,.89+m.random()*.23),M.wood)
        for (const k of signs) {
          m.box(0,h*.36*k,.084,w*.44,.119,.078,night,M.wood)
          m.rod([-.16,h*.36*k,.11],[.16,h*.36*k,.11],.03,iron,M.iron)
        }
      })
    }
  })
}
export function frontWall(m) {
  const cream=0xf5dfc2
  // Local facade faces positive Z. The lintel and stone surrounds leave
  // a proper opening centred on the doorstep, from both sides of the wall.
  m.box(-1.705,1.61,0,3.29,3.22,.259,cream,M.lime)
  m.box(2.605,1.61,0,1.49,3.22,.259,cream,M.lime)
  windowFrame(m,-1.79,1.71,.12,1.21,1.41)
  const rim=(i,r,z)=>[.9+cos(i*PI/12)*(.96+r),2.02+sin(i*PI/12)*(.63+r),z]
  for (let i=0;i<12;i++) {
    for (const s of signs) {
      const z=s*.13
      const a=rim(i,0,z),b=rim(i+1,0,z)
      m.face([a,b,[b[0],3.23,z],[a[0],3.23,z]],cream,M.lime)
      m.face([rim(i,0,z*1.35),rim(i+1,0,z*1.35),rim(i+1,.17,z*1.35),rim(i,.17,z*1.35)],
        tint(0xb7a08a,.82+m.random()*.24),M.stone)
    }
    m.face([rim(i,0,.17),rim(i+1,0,.17),rim(i+1,0,-.17),rim(i,0,-.17)],0x786052,M.stone)
  }
  for (const s of signs) {
    for (let i=0;i<5;i++) m.box(.9+1.044*s,.199+i*.405,0,.172,.39,.39,tint(0xb3a28c,.9+m.random()*.2),M.stone)
    m.at(.9+1.065*s,0,.24,-s*.36,()=>{
      for (let i=0;i<5;i++) m.box(s*(.087+i*.162),1.01,0,.156,2.025,.112,tint(blue,.79+m.random()*.33),M.wood)
      for (const h of [.31,1.7]) {
        m.box(.394*s,h,.058,.805,.104,.082,iron,M.iron)
        for (const x of [.083,.65]) m.ball([s*x,h,.11],.03,.03,.021,brass,M.brass,6)
      }
      m.ring([s*.61,1.01,.108],[0,0,1],.079,.014,brass,M.brass,12)
    })
  }
  for (const [x,w] of [[-1.715,3.28],[2.655,1.382]]) {
    for (let j=0;j<4;j++) m.box(x-w*.375+w*.25*j,.116,.14,w*.245,.232,.15,0x9d8b72,M.stone)
  }
  m.box(.9,.026,0,1.94,.052,.52,0xcdb89e,M.stone)
  m.rod([-.63,2.7,.117],[-.63,2.7,.576],.047,iron,M.iron)
  lantern(m,-.63,2.116,.526,1.08)
}
export function wall(m,w,side,back=false) {
  m.box(0,1.61,0,w,3.22,.26,0xf5e2c7,M.lime)
  for (let i=0;i<8;i++) m.box((i-3.5)*w/8,.156,.13,w/8-.012,.32,.147,0x998779,M.stone)
  for (const s of signs) m.box((w/2-.07)*s,1.68,-.16,.19,3.32,.19,oak,M.wood)
  m.box(0,2.975,-.18,w,.26,.27,drift,M.wood)
  if (back) {
    m.at(-.78,1.83,-.15,PI,()=>{
      windowFrame(m,0,0,0,1.97,1.91,false)
      for (let i=-3;i<=3;i++) m.box(i*.258,0,.183,.034,1.88,.059,oak,M.wood)
    })
    for (const s of signs) windowFrame(m,1.61*s,1.69,.13,1.21,1.46)
  } else {
    for (const s of signs) windowFrame(m,1.61*s,1.69,.13,1,1.34)
    for (let i=0;i<2;i++) m.ring([i*1.64-.79,1.92,-.315],[0,0,1],.363,.062,rope,M.wood)
    for (let j=0;j<3;j++) m.box(.05,1.43+j*.55,-.27,1.05,.08,.23,oak,M.wood)
    for (let j=0;j<6;j++) {
      const x=-.338+(j%3)*.361
      m.cylinder(x,1.47+.55*Math.floor(j/3),-.26,.098,.26,j%2?0x315347:0xab6434,M.iron,.065,8)
    }
  }
  if (side) {
    for (const s of signs) m.box((w*.5-.13)*s,1.64,.148,.22,3.28,.17,0xad9784,M.stone)
  }
}
export function roof(m,w,d,detail=true) {
  const slope=.419, rise=w*.5*Math.tan(slope), h=3.22+rise
  for (const s of signs) {
    m.face([[-w/2,3.2,d*.5*s],[w/2,3.2,d*.5*s],[0,h,d*.5*s]],0xe7d2b9,M.lime)
    const length=(w*.5+.37)/cos(slope)
    m.local(matrix(0,h,0,0,0,-s*slope),()=>{
      m.box(s*length*.5,0,0,length,.19,d+.65,0x8c4128,M.tile)
      m.box(s*length,-.097,0,.135,.21,d+.73,oak,M.wood)
      if (!detail) return
      const n=Math.floor((d+.65)/.254)
      const rows=Math.floor(length/.452)
      for (let j=0;j<n;j++) {
        const z=(j-(n-1)/2)*(d+.65)/n
        for (let i=0;i<rows;i++) {
          const r=.113+m.random()*.019
          const color=tint(0xc15b33,.76+m.random()*.44)
          const a=s*length*i/rows, b=s*(length*(i+1)/rows+.036)
          m.rod([a,.079,z],[b,.097,z],r*.84,color,M.tile,r,7,true,false)
        }
      }
    })
  }
  m.rod([0,h+.075,-d/2-.41],[0,h+.075,d/2+.41],.182,0xbb5530,M.tile,.182,10)
  m.box(.96,h+.02,-d*.29,.61,1.37,.68,0xe6caaf,M.lime)
  m.box(.96,h+.74,-d*.29,.81,.19,.814,0x9b472e,M.tile)
  m.cylinder(.96,h+.8,-d*.29,.189,.29,iron,M.iron)
}


// Atalaya is tied between the lobster dock and south pier. The bow cabin,
// open waist and stern notch line up with the two walk-on gangplanks.
export function workboat() {
  const m=new Mesh(347)
  const red=0x9c3827, cream=0xf5dfb9, green=0x2a6662
  const lines=[[-3.97,.024,.41],[-3.74,.884,.289],[-3.36,1.29,.17],[-2.89,1.51,.075],
    [-2.26,1.532,0],[-.93,1.532,0],[.57,1.532,0],[2.5,1.532,0],[3.13,1.463,0]]
  const levels=[[-1.42,.61],[-.74,.87],[-.41,.94],[-.184,.968],[.023,1],[.224,1],[.398,1.024]]
  for (let j=0;j<lines.length-1;j++) {
    const [z,w,h]=lines[j],[z2,w2,h2]=lines[j+1]
    m.face([[-w,h,z],[-w2,h2,z2],[w2,h2,z2],[w,h,z]],walnutColor(),M.wood)
    for (const s of signs) {
      function p(i,k) {
        const [y,ratio]=levels[k]
        const [pz,pw,ph]=lines[i]
        return [s*pw*ratio,y+ph,pz]
      }
      const gate=j===5 && s<0
      for (let k=0;k<(gate?4:6);k++) {
        const c=[0x5d352d,red,red,cream,red,green][k]
        m.face([p(j,k),p(j+1,k),p(j+1,k+1),p(j,k+1)],c,M.wood,[2,1])
        m.rod(p(j,k+1),p(j+1,k+1),k===5?.052:.017,tint(c,.73),M.wood)
      }
      if (!gate) m.rod(p(j,3),p(j,5),.045,drift,M.wood)
    }
  }
  function walnutColor(){ return tint(oak,.83+m.random()*.25) }
  for (let i=0;i<22;i++) {
    const z=-2.774+i*.274
    m.box(0,.01,z,2.966,.044,.268,walnutColor(),M.wood)
  }
  m.box(0,-.653,3.126,2.83,1.3,.092,red,M.wood)
  for (const s of signs) {
    m.box(s*1.127,.222,3.126,.679,.41,.13,green,M.wood)
    m.box(s*1.127,.064,3.13,.679,.116,.147,cream,M.wood)
    m.box(s*1.127,.417,3.13,.715,.068,.19,drift,M.wood)
  }
  // Painted wheelhouse and navigation lights.
  m.box(.115,.835,-2.047,1.52,1.64,1.68,cream,M.wood)
  m.box(.115,.312,-2.047,1.57,.553,1.72,green,M.wood)
  m.box(.115,1.72,-2.047,1.8,.191,1.95,red,M.wood)
  for (const s of signs) {
    m.box(.115+s*.79,1.145,-2.047,.09,.657,1.41,dark,M.wood)
    for (const k of signs) {
      m.box(.115+s*.85,1.145,-2.047+k*.337,.034,.53,.586,0xffac37,M.window)
      m.box(.115+k*.365,1.145,-2.047+s*.86,.657,.644,.079,dark,M.wood)
      m.box(.115+k*.365,1.145,-2.047+s*.91,.555,.537,.035,0xf9bd67,M.window)
    }
    for (const z of [-1.52,1.3,2.46]) {
      m.ring([s*1.61,-.216,z],[1,0,0],.24,.104,dark,M.iron,16)
      m.rope([s*1.48,.42,z],[s*1.61,.046,z],.05,.023,rope)
    }
  }
  m.cylinder(.43,1.8,-2.52,.092,.52,iron,M.iron)
  m.cylinder(-.524,1.8,-2.54,.034,1.29,oak,M.wood)
  lantern(m,-.524,2.98,-2.54,.67)
  m.at(1.13,.038,1.19,0,()=>crate(m,.376))
  coil(m,-.837,.038,2.62,.365,5)
  m.ring([-.077,.68,-1.082],[0,0,1],.265,.079,0xe05324,M.cloth)
  for (const s of signs) for (const k of signs) {
    m.ball([-.077+s*.184,.68+k*.184,-1.086],.082,.084,.085,cream,M.cloth,9)
  }
  return m.finish()
}

export function gangplank(length,width) {
  const m=new Mesh(945)
  const n=8
  for (let i=0;i<n;i++) {
    m.box(length*(i+.5)/n,-.048,0,length/n-.009,.107,width,tint(drift,.81+m.random()*.32),M.wood)
    if (i%2===1) m.box(length*(i+.5)/n,.021,0,.068,.035,width,oak,M.wood)
  }
  for (const s of signs) {
    m.box(length*.5,-.106,s*(width*.5-.096),length,.136,.14,oak,M.wood)
    for (const x of [.12,length-.12]) m.box(x,.321,s*(width*.5-.052),.077,.793,.089,drift,M.wood)
    m.rope([.12,.694,s*(width*.5-.052)],[length-.12,.694,s*(width*.5-.052)],.093,.025,rope)
  }
  return m.finish()
}
