// Original harbor gear, in metres. Work surfaces face +Z. One set of
// fittings travels from its store into a deckhand's hands and onto the job.
import { M, Mesh, tau, matrix, product, mix, sub } from './geometry.js'
import { clamp, towDistance, works } from './terrain.js'

const iron=0x343b43, brass=0xcb8c42, rim=0xe6b365, rope=0xd89547, oak=0xa86538
const white=0xffebc3, steel=0x829298, red=0xd54d32, green=0x29b392
const colors=[0x287a71,0x325c9d]
const signs=[-1,1]
const {sin,cos}=Math

function build(draw) {
  const mesh=new Mesh()
  draw(mesh)
  return mesh.finish()
}

function kit(m,i) {
  if (i===0) {
    // Brass bobbin with a thick hemp line.
    for (let j=-3;j<=3;j++) m.ring([j*.052,0,0],[1,0,0],.162,.031,rope,M.wood)
    m.rod([-.24,0,0],[.24,0,0],.136,oak,M.wood)
    for (const s of signs) {
      m.rod([s*.18,0,0],[s*.21,0,0],.212,brass,M.brass,.212,20)
      m.rod([s*.21,0,0],[s*.255,0,0],.063,iron,M.iron)
    }
  } else if (i===1) {
    m.box(0,0,0,.46,.34,.31,colors[i],M.iron)
    m.box(0,.17,0,.49,.05,.33,iron,M.iron)
    for (const s of signs) {
      m.cylinder(.14*s,.18,0,.04,.055,s===1?red:brass,M.brass)
      m.box(.17*s,0,0,.033,.356,.32,brass,M.brass)
      m.box(0,.013,.157*s,.2,.102,.016,white,M.cloth)
      m.box(0,.013,.17*s,.124,.029,.01,red)
      m.box(0,.013,.17*s,.029,.081,.01,red)
    }
  } else {
    for (let j=0;j<4;j++) m.box(0,(j-1.5)*.084,0,.49,.082,.34,j%2 ? red : white,M.cloth)
    for (const s of signs) {
      m.box(.16*s,0,0,.046,.355,.355,0x67412a,M.wood)
      m.box(.16*s,.176,0,.063,.021,.082,brass,M.brass)
    }
  }
}

function cabinet(m,i) {
  const paint=colors[i]
  m.block(0,.145,0,2.06,.153,.68,0x7d7772,.032,M.stone)
  m.box(0,.48,0,1.96,.68,.53,paint,M.iron)
  for (const s of signs) {
    const x=.61*s
    m.box(.959*s,.5,0,.085,.75,.573,iron,M.iron)
    m.box(x,.49,.28,.62,.48,.041,iron,M.iron)
    for (let k=0;k<4;k++) m.box(x,.36+k*.085,.315,.46,.031,.067,steel,M.iron)
    m.cylinder(x,.84,0,.137,.35,paint,M.iron)
    m.cylinder(x,1.06,0,.173,.06,brass,M.brass)
    m.rod([x,1.19,-.144],[x,1.19,.364],.115,iron,M.iron)
    m.rod([x,1.19,.34],[x,1.19,.42],.078,rim,M.brass)
    m.rod([x,1.19,-.056],[x,1.19,-.103],.194,brass,M.brass,.193,16)
    m.rod([x,1.19,-.105],[x,1.19,-.116],.106,iron,M.iron)
    for (let k=-1;k<=1;k++) m.cylinder(.935*s,.885,k*.203,.032,.03,brass,M.brass,.032,6)
  }
  m.box(0,.847,0,2.07,.103,.645,oak,M.wood)
  m.box(0,.838,.327,2.08,.054,.024,brass,M.brass)
  m.box(0,.93,0,.53,.077,.401,iron,M.iron)
  m.rod([0,.53,.23],[0,.53,.316],.174,brass,M.brass,.169,18)
  m.rod([0,.53,.307],[0,.53,.33],.138,white,M.lime,.138,18)
  m.rod([0,.53,.336],[-.064,.597,.336],.015,red)
  if (i===0) {
    for (const s of signs) {
      m.rod([.92*s,.825,-.17],[.92*s,.88,-.61],.045,iron,M.iron)
      m.rod([.92*s,.88,-.61],[.92*s,-.22,-.61],.037,rope,M.wood)
    }
  } else if (i===1) {
    // Two porcelain insulators and aerials by the tower.
    for (const s of signs) {
      const x=.877*s
      m.cylinder(x,.87,-.25,.072,1.24,iron,M.iron)
      for (let j=0;j<5;j++) m.cylinder(x,1.49+j*.118,-.25,.104,.086,white,M.lime,.067)
      m.cylinder(x,2.04,-.25,.028,.75-.39*s,brass,M.brass,.012,8)
      m.ball([x,2.8-.39*s,-.25],.052,.052,.052,brass,M.brass)
    }
    m.rope([-.877,2.07,-.25],[.877,2.07,-.25],.29,.025,iron)
  }
}

function valve(m) {
  m.ring([0,0,0],[0,0,1],.247,.037,rim,M.brass,28)
  for (let j=0;j<8;j++) {
    const a=tau*j/8
    m.rod([0,0,0],[.237*cos(a),.237*sin(a),0],.023,brass,M.brass,.018,7)
  }
  m.rod([0,0,-.076],[0,0,.047],.079,iron,M.iron)
  m.rod([0,0,.048],[0,0,.076],.048,brass,M.brass,.048,6)
  m.ball([.247,0,.018],.047,.048,.045,white,M.cloth)
}

function gate(m) {
  // Overlapping planks, hung just outside the walkable lip of the causeway.
  for (let i=0;i<5;i++) {
    const x=-6.58+1.88*(i+.5)
    for (let j=0;j<3;j++) m.box(x,-.151-j*.244,-2.36,1.873,.23,.145,j===2?oak:0x366866,M.wood)
    for (const s of signs) {
      m.box(x+s*.841,-.35,-2.36,.097,.76,.201,iron,M.iron)
      for (let j=0;j<3;j++) m.rod([x+s*.841,-.151-j*.244,-2.26],[x+s*.841,-.151-j*.244,-2.224],.038,brass,M.brass,.034,6)
    }
  }
  m.box(-1.88,0,-2.36,9.42,.09,.196,brass,M.brass)
}

function pennant(m) {
  // Red and cream maritime swallowtail.
  for (let j=0;j<12;j++) {
    const edge=(u,s)=>[u*1.58,s*(.47-.058*u),.085*sin(u*8.6)]
    const a=j/12,b=a+1/12
    for (const s of signs) {
      const notch=u=>u<.75?0:s*(u-.75)*1.24
      const lower=u=>[u*1.58,notch(u),.085*sin(u*8.6)]
      m.face([edge(a,s),edge(b,s),lower(b),lower(a)],(j<4||j>7) ? 0xf75132 : white,M.flag)
    }
  }
}

export function buildGear() {
  const parts={}
  // Two identical switch boxes. The lever and porcelain fuses sit above
  // the crate, with a red lens visible on either side when the line trips.
  parts.panel=build(m=>{
    m.block(0,.29,0,.81,.56,.45,0x23505b,.036,M.iron)
    m.box(0,.588,0,.89,.062,.5,brass,M.brass)
    m.box(0,.284,.237,.716,.43,.042,iron,M.iron)
    for (const s of signs) {
      m.box(.282*s,.29,.26,.092,.35,.052,brass,M.brass)
      m.cylinder(.282*s,.29,.29,.035,.23,white,M.lime)
      m.rod([s*.104,.24,.25],[s*.104,.356,.366],.027,rim,M.brass)
      m.cylinder(.301*s,.588,0,.065,.114,iron,M.iron)
    }
    m.rod([-.162,.356,.366],[.162,.356,.366],.039,red,M.iron)
    m.cylinder(0,.632,0,.14,.065,iron,M.iron)
    for (let j=0;j<4;j++) m.box(0,.152+.082*j,-.23,.56,.031,.04,steel,M.iron)
  })
  for (const [name,color] of [['alarm',0xff2511],['safe',0x66e8d2]]) {
    parts[name]=build(m=>m.ball([0,0,0],.103,.151,.103,color,M.fire))
  }
  for (let i=0;i<3;i++) {
    if (i<2) parts['job'+i]=build(m=>cabinet(m,i))
    parts['kit'+i]=build(m=>kit(m,i))
  }
  parts.wheel=build(valve)
  parts.gate=build(gate)
  parts.flag=build(pennant)
  parts.mast=build(m=>{
    m.cylinder(0,.35,0,.094,3.54,oak,M.wood,.05)
    m.ball([0,3.9,0],.105,.105,.105,brass,M.brass)
    m.box(0,3.76,0,.49,.064,.091,white,M.wood)
    for (const s of signs) {
      m.rod([s*.096,.5,0],[s*.096,3.76,0],.019,rope,M.wood)
      m.rod([s*.054,3.42,0],[s*1.74-1.11,.74,0],.013,iron)
    }
    for (let k=0;k<4;k++) m.ring([0,.52+k*.058,0],[0,1,0],.144,.031,rope,M.wood)
    m.cylinder(0,.38,0,.17,.12,brass,M.brass)
  })
  parts.line=build(m=>m.rod([0,0,0],[0,0,1],.031,0xe3aa6a,M.wood,.031,7))
  parts.grip=build(m=>{
    m.rod([-.16,0,0],[.16,0,0],.038,oak,M.wood)
    for (const s of signs) m.rod([s*.136,0,0],[s*.174,0,0],.047,brass,M.brass)
  })
  parts.stool=build(m=>{
    m.box(0,.28,0,.68,.54,.633,oak,M.wood)
    for (const s of signs) {
      m.box(s*.274,.27,0,.054,.55,.65,iron,M.iron)
      m.box(0,.319,s*.315,.685,.082,.029,brass,M.brass)
    }
    m.box(0,.549,0,.748,.073,.697,0xbb8254,M.wood)
  })
  parts.ready=build(m=>m.ball([0,0,0],.073,.073,.059,0xffbb4e,M.fire))
  parts.spark=build(m=>m.ball([0,0,0],.077,.077,.077,0x66eede,M.fire))
  parts.on=build(m=>{
    m.ball([0,0,0],.084,.084,.066,0x47fccc,M.fire)
    for (const s of signs) m.box(s*.57,0,0,.39,.042,.044,green,M.fire)
  })
  parts.bulb=build(m=>{
    m.cylinder(0,0,0,.08,.2,brass,M.brass,.06)
    m.ball([0,.21,0],.098,.097,.099,0x87f6ee,M.fire)
  })
  return parts
}

// Four quarter-turns, with a short reach back to take the next grip.
export function crank(progress) {
  const cycle=progress*4
  const n=Math.floor(cycle), t=cycle-n
  const ease=a=>a*a*(3-2*a)
  const stroke=ease(Math.min(1,t/.72))
  const back=ease(Math.max(0,(t-.72)/.28))
  return {roll:(n+stroke)*tau/4,grip:(stroke-back-.5)*tau/4}
}

// Keep the two lines attached as the hull heaves. When released, a line
// rests on the handrail beside its operator. The flag flies on arrival.
export function signalBoat(draw,hull,crew,player,together,prepared,time,halos) {
  const mate=crew[2], f=mate.progress
  const x=works[2].x+towDistance(f)-1.44
  const frame=matrix(x,-.51+.082*sin(time*1.86),16.17,.063*sin(time*1.06),
    .05*sin(time*1.33),.034*cos(time*1.98))
  hull(frame)
  const at=(u,h,z,yaw=0)=>product(frame,matrix(u,h,z,yaw))
  draw('mast',at(1.11,0,0))
  const lamp=at(1.11,3.99,0)
  draw('ready',lamp)
  halos.push(lamp[12],lamp[13],lamp[14],1.28)
  const raised=clamp((f-.84)/.16,0,1)
  if (raised>0) draw('flag',at(1.19,1.31+raised*1.88,0,-.55+.14*sin(time*2.7)))
  else if (prepared) draw('kit2',at(-1,.673,0))
  for (const sign of [-1,1]) {
    const b=sign>0 ? player : mate
    const anchor=x+1.44+sign*1.16
    const end=together ? [b.x-.16,b.y+1.19,b.z+.377] : [anchor,.54+.048*(anchor+10),14.38]
    draw('grip',matrix(...end))
    const start=at(sign*1.09,.626,-.756).slice(12,15)
    for (let k=0;k<5;k++) {
      const t=(k+1)/5, next=mix(start,end,1/(5-k))
      next[1]-=(1-t)*t*(together?.049:.107)
      const [dx,dy,dz]=sub(next,start),len=Math.hypot(dx,dy,dz)
      const line=matrix(...start,Math.atan2(dx,dz),-Math.asin(dy/len))
      for (let j=8;j<11;j++) line[j]*=len+.012
      draw('line',line)
      for (let j=0;j<3;j++) start[j]=next[j]
    }
  }
}
