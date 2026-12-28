import {Mesh,M,product,matrix,tau,tint} from '../harbor/geometry.js'
import {lantern,prop,windowFrame} from '../harbor/models.js'
import {clamp,distance,ground} from '../harbor/terrain.js'
import {turn} from '../harbor/camera.js'
import {rooms,step,bridges,doors,floor,HOME,TOWER,TANK,landing,PORT,STARBOARD,surf,capacity} from './chart.js'

const {PI,sin,cos}=Math
const signs=[-1,1]
const blue=0x215974,navy=0x112f40,teal=0x149a94,oak=0xab6b43,walnut=0x653724
const iron=0x46454a,brass=0xb77836,rope=0xefbc73,cream=0xffe6bc,red=0xe5432c
const yellow=0xf5bd55,white=0xfdeac9,green=0x69ffd3,cyan=0x75eaff

function mesh(build) {
  const m=new Mesh()
  build(m)
  return m.finish()
}
function can(m) {
  m.block(0,.61,0,.43,.58,.29,0xe55726,.054,M.iron)
  for(const s of signs) {
    for(const k of signs)m.rod([-.145,.134,s*.15],[.145,.134+k*.31+.31,s*.15],.018,0xab381f,M.iron)
    m.box(0,.37,s*.156,.134,.112,.016,yellow,M.cloth)
    m.cylinder(.15*s,.59,0,.037,.134,brass,M.iron)
  }
  m.rod([-.161,.71,0],[.161,.71,0],.038,iron,M.iron)
  m.cylinder(-.152,.612,.065,.066,.059,navy,M.iron)
}
function caseModel(m) {
  m.block(0,.411,0,.91,.389,.605,0x19555d,.045,M.iron)
  m.box(0,.412,0,.819,.022,.512,0x152634,M.iron)
  for(const s of signs) {
    m.box(.336*s,.221,0,.061,.356,.644,0x2d3e40,M.iron)
    m.box(.336*s,.333,.343,.084,.144,.04,brass,M.brass)
    m.box(0,.322,s*.317,.336,.063,.029,green,M.fire)
    m.box(.47*s,.243,0,.052,.095,.257,iron,M.iron)
    for(const z of signs)m.box(.438*s,.093,.297*z,.071,.139,.07,brass,M.brass)
  }
}
function caseLid(m) {
  m.block(0,.134,.319,.95,.131,.636,teal,.021,M.iron)
  m.box(0,.142,.32,.283,.027,.123,cream,M.cloth)
  for(let i=0;i<3;i++)m.box(-.08+.05*i,.16,.32,.015,.006,.09,teal)
  for(const s of signs) {
    m.box(.336*s,.079,.318,.061,.151,.654,0x2d3e40,M.iron)
    m.rod([.33*s,0,0],[.19*s,0,0],.045,brass,M.brass)
    m.box(.336*s,.041,.656,.077,.091,.044,brass,M.brass)
  }
}
function kit(m,item) {
  const c={tools:yellow,cell:blue,aid:cream,food:teal,flare:red}[item]
  m.block(0,.414,0,.54,.39,.33,c,.045,M.iron)
  m.box(0,.408,0,.57,.055,.34,iron,M.iron)
  for(const s of signs) {
    m.box(.21*s,.224,0,.042,.394,.354,brass,M.brass)
    if(item==='aid') {
      m.box(0,.216,s*.171,.243,.069,.021,red)
      m.box(0,.216,s*.171,.071,.232,.021,red)
    }else m.box(0,.251,s*.171,.194,.073,.018,item==='cell'?cyan:cream,M.fire)
    if(item==='cell')m.cylinder(s*.151,.419,0,.049,.078,s>0?red:iron,M.iron)
    else m.cylinder(s*.104,.444,0,.017,.08,brass,M.brass)
  }
  if(item!=='cell')m.rod([-.12,.534,0],[.12,.534,0],.027,iron,M.iron)
}
function binding(m) {
  for(const i of [-1,0,1])m.ring([0,.058+.042*i,0],[0,1,0],.42+.04*i,.028,rope,M.wood)
  for(let i=0;i<7;i++) {
    m.at(0,0,0,tau*i/7,()=>m.rod([0,.053,.364],[0,.137,.49],.041,iron,M.iron,.006))
  }
}
function rack(m) {
  for(const s of signs)m.rod([s*.91,0,0],[s*.91,1.34,0],.071,walnut,M.wood)
  for(const s of signs)m.rod([-.99,.73+s*.4,0],[.99,.73-s*.4,0],.112,oak,M.wood,.111,5)
  for(const s of signs) {
    m.box(.83*s,.96,0,.23,.09,.19,red,M.iron)
    m.ball([s*.91,1.37,0],.088,.095,.088,red,M.fire)
  }
  m.rope([-.96,.94,0],[.96,1.15,0],.37,.038,rope)
}
function winch(m) {
  m.cylinder(0,0,0,.49,.15,iron,M.iron)
  m.cylinder(0,.14,0,.25,.71,brass,M.brass)
  for(let j=0;j<7;j++)m.ring([0,.24+j*.075,0],[0,1,0],.27,.039,rope,M.wood)
  m.cylinder(0,.154,0,.338,.076,navy,M.iron)
  m.cylinder(0,.75,0,.339,.099,brass,M.brass)
  for(let j=0;j<8;j++){
    m.cylinder(.401*cos(j*PI/4),.15,.401*sin(j*PI/4),.042,.059,brass,M.brass,.036,6)
  }
}
function cistern(m) {
  for(const s of signs)m.box(s*.71,.272,0,.213,.527,.98,iron,M.iron)
  m.rod([-.949,.785,0],[.949,.785,0],.544,0xb5492a,M.iron,.548,18)
  for(const s of signs) {
    m.rod([s*.69,.785,0],[s*.76,.785,0],.568,iron,M.iron,.573,18)
    m.rod([s*.944,.785,0],[s*.995,.785,0],.424,brass,M.iron,.412,18)
    m.box(0,.794,.542*s,.56,.154,.052,cream,M.iron)
  }
  m.cylinder(.341,1.275,0,.142,.094,iron,M.iron)
  m.rod([-.31,1.243,0],[-.31,1.435,0],.028,iron,M.iron)
  m.ring([-.31,1.452,0],[0,1,0],.167,.036,red,M.iron)
  m.rope([.77,1.08,.21],[1.18,.794,-.113],.784,.053,navy)
}
function animal(m) {
  // Deep chest, narrow tuck, shoulders and rough russet ruff.
  const fur=0x6a4637,dark=0x332d31,tan=0xb06a44
  m.ball([0,.086,-.142],.199,.181,.476,fur,M.cloth,12)
  m.ball([0,.14,.181],.222,.297,.316,dark,M.cloth,12)
  m.ball([0,.075,-.438],.214,.216,.224,fur,M.cloth,12)
  m.rod([0,.075,.186],[0,.32,.412],.242,tan,M.cloth,.167,12)
  m.rod([0,.253,.352],[0,.312,.401],.215,0xa63620,M.cloth,.209,14)
  m.ring([0,.116,.494],[0,0,1],.049,.016,brass,M.brass,10)
  m.ball([0,.086,.402],.136,.206,.113,0xd3a06a,M.cloth)
  for(const s of signs) {
    for(let i=0;i<5;i++){
      const y=.326-.066*i
      m.rod([s*.143,y,.271],[s*(.226+.016*sin(i)),y-.13,.131],.094,
        i%2?fur:0x8c5741,M.cloth,.01,6)
    }
    m.ball([s*.143,.076,.209],.127,.254,.187,dark,M.cloth,12)
  }
}
function houndHead(m) {
  const dark=0x332832,tan=0xb2734a,cream=0xeed6aa
  m.ball([0,.018,.06],.196,.195,.211,dark,M.cloth,14)
  m.ball([0,-.013,.191],.147,.117,.164,tan,M.cloth,12)
  m.ball([0,-.063,.249],.125,.081,.166,cream,M.cloth,10)
  m.ball([0,-.023,.391],.087,.058,.068,0x211c23,M.iron)
  m.ball([0,-.113,.254],.118,.039,.126,0x291e24,M.cloth)
  for(const s of signs) {
    m.ball([s*.122,-.034,.112],.074,.12,.143,0x854431,M.cloth)
    m.ball([s*.101,.057,.242],.032,.027,.02,0xffac2a,M.fire)
    m.rod([s*.061,.082,.211],[s*.165,.119,.162],.038,tan,M.cloth,.026,7)
    m.rod([s*.088,-.086,.319],[s*.089,-.171,.322],.019,white,M.lime,.003,6)
  }
}
function houndParts() {
  return {
    hound:mesh(animal),houndHead:mesh(houndHead),
    earF:mesh(m=>{
      m.rod([0,0,0],[0,.246,-.076],.095,0x392631,M.cloth,.012,5)
      m.face([[-.064,.027,.081],[.06,.027,.081],[0,.219,-.049]],0x985e46,M.cloth)
    }),
    jawF:mesh(m=>{
      m.ball([0,-.022,.114],.108,.049,.156,0x9f6242,M.cloth)
      m.ball([0,.014,.134],.081,.021,.153,0xac4937,M.cloth)
    }),
    haunchF:mesh(m=>{
      m.ball([0,-.047,0],.115,.162,.137,0x785040,M.cloth)
      m.rod([0,-.057,0],[0,-.295,0],.101,0x633f31,M.cloth,.061)
    }),
    shankF:mesh(m=>{
      m.rod([0,0,0],[0,-.31,0],.062,0xb6754c,M.cloth,.038)
      m.ball([0,-.006,0],.067,.071,.074,0x9d613d,M.cloth)
      m.rod([0,-.221,0],[0,-.291,0],.046,0xdbb282,M.cloth,.044)
    }),
    paw:mesh(m=>{
      m.ball([0,0,.033],.066,.054,.099,0xeabe89,M.cloth)
      for(const i of [-1,0,1])m.ball([i*.036,-.018,.092],.027,.026,.057,0xb68460,M.cloth,6)
    }),
    tailF:mesh(m=>{
      m.rod([0,0,0],[0,.042,-.16],.062,0x553735,M.cloth,.074)
      m.rod([0,.042,-.16],[0,-.059,-.352],.074,0x442d27,M.cloth,.054)
      m.rod([0,-.059,-.352],[0,-.173,-.477],.054,0xe4c693,M.cloth,.018)
    })
  }
}
// Rescue boat. Keep the port and stern controls on their charted positions.
// The tapered bow and the rubbing strakes sit outside the walkable deck.
function hawser(m,x,y,z,r,n=5) {
  const turns=Array.from({length:18*n+1},(_,j)=>{
    const angle=j*tau/18,rad=r*(1-.69*j/(n*18))
    return [x+rad*cos(angle),y+.033+.0027*j/n,z+rad*sin(angle)]
  })
  m.tube(turns,.034,rope,M.wood,6)
}
function floatRing(m,x,y,z) {
  m.ring([x,y,z],[0,0,1],.307,.087,red,M.cloth,28)
  m.ring([x,y,z-.033],[0,0,1],.432,.018,rope,M.wood,24)
  for(const s of signs)for(const e of signs) {
    const a=PI*.25*s+(e<0?PI:0)
    m.local(matrix(x+.218*s*e,y+.218*e,z,0,0,-a),()=>{
      m.box(0,0,0,.117,.18,.163,cream,M.cloth)
      m.box(0,.097,0,.081,.099,.085,cream,M.wood)
    })
  }
}
function hull(m) {
  const outline=[[-8.26,0],[-7.95,1.24],[-7.3,2.24],[-6.35,2.97],[-5.48,3.32],
    [-4.48,3.32],[-3.4,3.32],[-2.25,3.32],[-1.09,3.32],[0,3.32],
    [1.09,3.32],[2.25,3.32],[3.4,3.32],[4.48,3.32],[5.49,3.32],[6.04,3.04],
    [6.25,2.3],[6.25,1.15],[6.25,0]]
  const levels=[[-1.44,.81,navy],[-.35,.96,red],[-.21,.97,0x183f50],[.12,.988,white],
    [.23,1,0x146469],[.36,1,walnut],[.48,1.01,brass]]
  for(const s of signs) {
    const edge=(i,k)=>{
      const [x,z]=outline[i], [y,f]=levels[k]
      return [x*f,y+Math.max(0,-x-5.8)**2*.038,z*s*f]
    }
    const rail=(i,h)=>{const [x,y,z]=edge(i,6);return [x,y+h,z]}
    for(let i=1;i<outline.length;i++) {
      for(let j=0;j<levels.length-1;j++) {
        const c=tint(levels[j][2],.924+.14*m.random())
        m.face([edge(i-1,j),edge(i,j),edge(i,j+1),edge(i-1,j+1)],c,j===5?M.wood:M.iron)
      }
      const a=edge(i-1,5),b=edge(i,5)
      m.face([a,b,[0,.348,0]],tint(oak,.69+.26*m.random()),M.wood,[0,2])
      m.rod(edge(i-1,3),edge(i,3),.038,cream,M.iron)
      const gap=s>0&&(i===9||i===10)
      if(!gap) {
        m.rod(rail(i-1,.026),rail(i,.026),.089,walnut,M.wood)
        m.rod(rail(i-1,.856),rail(i,.856),.059,oak,M.wood)
        m.rod(rail(i-1,.81),rail(i,.81),.024,brass,M.brass)
        m.rope(rail(i-1,.503),rail(i,.503),.058,.026,rope,7)
      }
      if(!(s>0&&i===9)) {
        m.rod(rail(i,0),rail(i,.858),.044,cream,M.iron)
        m.rod(rail(i,0),rail(i,.172),.09,navy,M.iron,.06)
        m.rod(rail(i,.722),rail(i,.843),.071,brass,M.brass)
      }
    }
    // Midship fenders and belaying pins.
    for(const x of [-4.91,-2.62,2.38,4.92]) {
      m.ring([x,.024,s*3.415],[0,0,1],.366,.122,0x22252c,M.iron,22)
      m.ring([x,.024,s*3.496],[0,0,1],.366,.034,0x394147,M.iron,22)
      for(const h of [-.092,0,.092])m.rope([x+h,.359,s*3.51],[x+h,.89,s*3.29],.018,.032,rope)
    }
    for(const end of signs) {
      const px=5.39*s,pz=end*2.83
      m.cylinder(px,.37,pz,.16,1.096,walnut,M.wood,.143,9)
      m.cylinder(px,1.288,pz,.175,.166,brass,M.brass)
      m.cylinder(px,.47,pz,.205,.117,iron,M.iron)
      lantern(m,px,1.455,pz,1.16)
    }
    // Clean caulk, plugs and splices in the deck at staggered intervals.
    for(let j=0;j<9;j++) {
      const z=s*(.166+.3326*j), offset=j%3-1
      for(const x of [-3.34+offset,1.29+offset,4.81+.55*offset]){
        m.box(x,.381,z,.017,.007,.329,0x422f23)
        for(const e of signs)m.cylinder(x+e*.072,.378,z,.021,.006,0x574432,M.iron,.021,6)
      }
    }
  }
  m.cylinder(-8.26,-.32,0,.105,1.9,cream,M.iron)
  m.cylinder(-7.3,.57,0,.246,.801,navy,M.iron)
  m.cylinder(-7.3,1.361,0,.358,.096,brass,M.brass)
  for(let i=0;i<5;i++)m.ring([-7.3,.67+i*.086,0],[0,1,0],.272,.05,rope,M.wood)
  m.rope([-7.3,1.06,0],[-8.26,1.57,0],.12,.052,rope)
  hawser(m,-6.43,.414,0,.57,6)
  hawser(m,-4.99,.387,-2.12,.439)
  hawser(m,4.62,.39,2.61,.426)

}

function wheelhouse(m) {
  m.at(-.9,.38,-2.57,0,()=>{
    m.block(0,.91,0,4.63,.917,1.26,navy,.052,M.iron)
    m.box(0,.932,0,4.66,.13,1.32,0x21818b,M.iron)
    m.box(0,1.54,0,4.52,1.144,1.23,cream,M.lime)
    m.box(0,2.01,0,4.69,.166,1.34,walnut,M.wood)
    m.box(0,2.138,0,4.91,.123,1.53,red,M.iron)
    m.box(0,2.243,0,4.99,.104,1.69,navy,M.iron)
    for(let j=0;j<6;j++)m.box(0,2.305,(j-2.5)*.251,4.81,.035,.23,tint(0xbc4531,.8+.32*m.random()),M.iron)
    for(const s of signs) {
      for(const end of signs){
        const x=2.2*end
        m.box(x,1.51,s*.644,.118,1.076,.13,walnut,M.wood)
        m.box(x,.532,s*.64,.112,.996,.087,brass,M.brass)
      }
      m.at(0,0,0,s===1?0:PI,()=>{
        for(let j=-2;j<=2;j++) {
          const x=j*.817
          m.box(x,1.46,.63,.818,.928,.088,walnut,M.wood)
          m.box(x,1.468,.691,.704,.784,.074,tint(0xfaa04b,1-.08*(j%2)),M.window)
          m.box(x,1.821,.733,.711,.069,.038,0xd66a35,M.window)
          m.box(x,1.643,.749,.717,.037,.036,iron,M.iron)
          m.rod([x-.297,1.18,.754],[x+.106,1.683,.754],.018,navy,M.iron)
          m.rod([x-.012,1.43,.754],[x+.21,1.827,.754],.018,iron,M.iron)
        }
        m.box(0,1.001,.708,4.57,.087,.211,oak,M.wood)
        m.box(0,.113,.701,4.66,.183,.126,oak,M.wood)
        for(let i=0;i<18;i++)m.ball([-2.117+i*.25,.827,.658],.023,.024,.021,brass,M.brass,6)
        for(const e of signs) {
          floatRing(m,1.537*e,.579,.777)
          m.rod([2.045*e,1.92,.687],[2.045*e,1.92,1.01],.045,iron,M.iron)
          m.box(2.045*e,1.595,.774,.314,.048,.367,brass,M.brass)
          lantern(m,2.045*e,1.622,.876,.946)
        }
        m.box(0,.529,.658,1.56,.461,.096,brass,M.brass)
        m.box(0,.529,.731,1.501,.393,.065,navy,M.iron)
        // BRUMA, painted as five compact brass letterforms.
        const strokes=[[[0,0],[0,6],[3,6],[4,5],[4,4],[3,3],[0,3],[3,3],[4,2],[4,1],[3,0],[0,0]],
          [[0,0],[0,6],[3,6],[4,5],[4,4],[3,3],[0,3],[2,3],[4,0]],
          [[0,6],[0,1],[1,0],[3,0],[4,1],[4,6]],[[0,0],[0,6],[2,3],[4,6],[4,0]],
          [[0,0],[0,4],[2,6],[4,4],[4,0],[4,3],[0,3]]]
        for(const [i,path] of strokes.entries()){
          const points=path.map(([x,y])=>[(i-2)*.272+(x-2)*.044,.412+y*.043,.774])
          for(let j=1;j<points.length;j++)m.rod(points[j-1],points[j],.021,cream,M.brass,.021,5)
        }
      })
      const x=2.289*s
      m.box(x,1.086,0,.083,1.88,.914,walnut,M.wood)
      m.box(x+s*.061,1.086,0,.062,1.77,.784,blue,M.iron)
      m.rod([x+.068*s,1.427,0],[x+.114*s,1.427,0],.246,0xffb344,M.window)
      m.ring([x+.119*s,1.427,0],[1,0,0],.264,.038,brass,M.brass)
      m.rod([x+s*.125,.946,.126],[x+s*.125,.946,.328],.042,brass,M.brass)
    }
    // Smokestack, steam whistle and navigation light.
    m.cylinder(1.46,2.27,0,.372,1.27,navy,M.iron,.302,20)
    m.cylinder(1.46,2.61,0,.361,.233,red,M.iron,.344,20)
    m.cylinder(1.46,3.34,0,.361,.121,iron,M.iron,.348,20)
    m.cylinder(1.46,3.455,0,.34,.087,0x191c23,M.iron,.34,20)
    m.cylinder(-.155,2.27,0,.055,.526,brass,M.brass)
    for(const x of [-.155,.044])m.rod([x,2.781,.054],[x-.344,2.802,.25],.056,brass,M.brass,.133)
    m.cylinder(-1.28,2.283,0,.072,2.39,walnut,M.wood,.054)
    m.rod([-1.97,3.63,0],[-.59,3.63,0],.041,brass,M.brass)
    m.cylinder(-1.28,4.51,0,.14,.121,brass,M.brass)
    lantern(m,-1.28,4.61,0,.88)
    for(const s of signs){
      m.rope([-1.28,4.09,0],[s*2.413,2.37,0],.12,.016,iron)
      m.ball([s*.69-1.28,3.69,0],.085,.091,.087,s<0?red:green,M.fire)
    }
  })
}

// Nested leaves slide past one another before the inner one pivots up.
// The outer panel's reinforcing bars and paint face the quay when stowed.
function gangway(m,outer=false) {
  const edge=outer?.744:.85,y=outer?-.119:0
  for(let i=0;i<6;i++)m.box(0,y+.004,.082+i*.195,2*edge,.072,.186,tint(oak,.79+m.random()*.38),M.wood)
  for(const s of signs){
    m.box(edge*s,y,.568,.073,.118,1.197,brass,M.brass)
    const z=outer?1.118:.024
    m.cylinder(edge*s,y+.04,z,.037,.664,iron,M.iron)
    m.ball([edge*s,y+.692,z],.05,.05,.05,brass,M.brass)
    if(!outer)m.rod([.696*s,.064,0],[1.08*s,.064,0],.082,iron,M.iron)
    else {
      m.box(s*.637,y-.061,.58,.077,.062,1.16,navy,M.iron)
      m.box(0,y-.061,.58+s*.491,1.34,.062,.105,navy,M.iron)
      m.rod([s*.64,y-.078,.976],[s*.14,y-.078,.248],.036,brass,M.brass)
      for(let j=0;j<3;j++)m.box(s*(.139+.239*j),y-.107,1.069,.237,.044,.089,j===1?cream:red,M.iron)
    }
  }
}
function pier(m) {
  for(let i=0;i<43;i++){
    const x=(i-21)*.312
    m.box(x,.193,6.311,.305,.186,2.4,tint(oak,.72+.45*m.random()),M.wood)
    for(const s of signs)m.cylinder(x,.283,6.331+s*.992,.027,.014,iron,M.iron,.027,6)
  }
  for(const s of signs){
    m.box(0,.02,6.31+s*.97,13.4,.267,.218,walnut,M.wood)
    for(let i=-3;i<=3;i++){
      const x=i*2.08,z=6.31+s*1.35
      if(s<0&&i===0)continue
      m.cylinder(x,-1.46,z,.139,2.43,walnut,M.wood)
      m.cylinder(x,.891,z,.152,.096,iron,M.iron)
      if(s<0&&Math.abs(i)===2) {
        m.cylinder(x,.894,z,.213,.088,iron,M.iron)
        for(let j=0;j<3;j++)m.ring([x,.722+.064*j,z],[0,1,0],.16,.038,rope,M.wood)
      }
      if(s>0&&i<3)m.rope([x,.795,z],[x+2.08,.795,z],.314,.031,rope)
      if((s===1&&i===0)||Math.abs(i)===3)lantern(m,x,.987,z)
    }
  }
  prop(m,'crate',5.51,.286,6.71,.89)
  prop(m,'barrel',-5.62,.286,6.57,.432)
  hawser(m,-3.85,.29,5.84,.439)
}
function capstanHandle(m) {
  m.cylinder(0,.86,0,.356,.072,blue,M.iron)
  m.ring([0,.933,0],[0,1,0],.22,.037,cyan,M.fire)
  m.rod([-.33,1.01,0],[.33,1.01,0],.031,brass,M.brass)
  m.cylinder(0,.868,0,.047,.165,iron)
  m.cylinder(.33,1,0,.051,.23,red,M.iron)
  m.cylinder(-.33,.931,0,.06,.142,brass,M.brass)
}
function mooring(m) {
  m.rope([0,0,0],[.589,-.11,.04],.028,.038,rope)
  m.rope([.589,-.11,.04],[.675,.051,3.54],.142,.038,rope)
  m.rope([.675,.051,3.54],[.26,-.37,5.28],.059,.038,rope)
}
// Dressing hugs the existing walls and furniture so the clear paths still
// match the collision map. Each section leaves with its cutaway wall.
function fisherWall(m,id,span) {
  const drain=id==='drain'
  const color=id==='house'?blue:teal
  for(const s of signs) {
    const x=(span-1.72)*s
    if(!drain) {
      m.box(x,1.53,.168,.168,3.04,.245,walnut,M.wood)
      m.rod([x,2.44,.252],[x-s*.58,2.97,.252],.078,oak,M.wood,.078,5)
      m.box(0,.693,.217,span-.1,.077,.088,oak,M.wood)
      m.box(0,2.73,.143,span,.088,.072,color,M.wood)
    }else{
      // Tie the damp masonry together with iron straps and a header pipe.
      for(let j=0;j<3;j++){
        const px=s*(1.64+2.56*j)
        m.box(px,1.43,.2,.24,2.9,.158,0x41494b,M.iron)
        for(const y of [.23,1.87,2.51]) {
          m.box(px,y,.241,.46,.212,.149,iron,M.iron)
          for(const d of signs)m.ball([px+.127*d,y,.32],.042,.042,.034,brass,M.brass,6)
        }
      }
      m.rod([0,2.34,.274],[s*span,2.34,.274],.134,0x6a4834,M.iron)
      for(let j=0;j<7;j++)m.ring([s*(j*1.24+.38),2.34,.274],[1,0,0],.139,.025,iron,M.iron)
      for(const center of [3.18,7.44]){
        const x=s*center
        m.box(x,1.121,.189,1.013,1.073,.076,navy,M.iron)
        m.rod([x,1.65,.142],[x,1.65,.241],.49,navy,M.iron,.49,18)
        m.ring([x,1.65,.228],[0,0,1],.526,.077,0x665c4e,M.stone)
        for(let i=-2;i<=2;i++)m.rod([x+i*.181,.61,.267],[x+i*.181,2.16-i*i*.032,.267],.033,0x383537,M.iron)
        m.box(x,1.28,.287,1.09,.075,.062,brass,M.iron)
      }
    }
  }
  if(drain)return
  // Weights, cork floats and the netmaker's working seine.
  const width=id==='house'?2.64:3.88
  const p=(u,v)=>[width*u,2.53-1.12*v-.57*(1-u*u)+v*.077*sin(13*u),.327+.069*cos(8*u-1.4*v)]
  for(let i=0;i<27;i++) {
    const u=i/13-1
    const a=Array.from({length:10},(_,j)=>p(u,j/9))
    m.tube(a,.012,rope,M.wood,4)
    if(i%3===0)m.ball(p(u,0),.097,.132,.089,i%2?red:cream,M.wood,8)
    if(i%4===0)m.ball(p(u,1),.043,.061,.043,iron,M.iron,6)
  }
  for(let j=0;j<=9;j++){
    const a=Array.from({length:27},(_,i)=>p(i/13-1,j/9))
    m.tube(a,j===0||j===9?.028:.012,rope,M.wood,4)
  }
  for(const sign of signs) {
    const x=sign*(span-1.11)
    m.box(x,1.053,.218,.776,.079,.436,walnut,M.wood)
    for(let i=0;i<3;i++) {
      const px=x-.213+.215*i,c=[0x33695e,0x945a32,0x293f4d][i]
      m.cylinder(px,1.08,.285,.079,.283+i*.048,c,M.iron)
      m.cylinder(px,1.354+i*.048,.285,.06,.148,c,M.iron,.035)
      m.cylinder(px,1.169,.285,.084,.093,i===1?red:cream,M.lime)
    }
  }
}

function cottage(m) {
  // A carved cot, woven coverlet and firewood under the black iron flue.
  for(const s of signs) {
    const x=3.32+1.25*s
    m.box(x,1.16,2.1,.089,.42+.25*s,1.33,oak,M.wood)
    for(const z of [1.476,2.725]){
      m.cylinder(x,.377,z,.071,1.04+.125*s,walnut,M.wood)
      m.ball([x,1.417+.125*s,z],.086,.092,.086,brass,M.brass)
    }
    for(let j=0;j<12;j++) {
      const t=(j-5.5)*.274
      m.at(-1.85+t,.436,.94+s*1.54,PI/4,()=>m.box(0,0,0,.117,.012,.117,j%2?rope:cream,M.cloth))
      m.at(-1.85+s*1.59,.437,.94+t,PI/4,()=>m.box(0,0,0,.118,.012,.118,j%2?rope:cream,M.cloth))
      m.box(-1.85+t,.417,.94+1.942*s,.091,.012,.126,rope,M.cloth)
    }
  }
  m.box(2.97,1.232,2.1,1.62,.043,1.293,blue,M.cloth)
  for(const z of [1.454,2.747]){
    m.box(2.97,1.049,z,1.63,.412,.042,blue,M.cloth)
    for(let i=0;i<7;i++)m.box(2.3+i*.2,.805,z,.083,.101,.038,cream,M.cloth)
  }
  for(const x of [2.41,2.53,3.47,3.58])m.box(x,1.257,2.1,.044,.017,1.31,cream,M.cloth)
  m.block(1.22,.442,-1.33,1.67,.074,1.879,iron,.047,M.iron)
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++) {
    const x=1.86+(i+j*.5-1)*.142,y=.512+j*.137
    m.rod([x,y,-1.63],[x,y,-.979],.085,walnut,M.wood,.086,7)
    m.rod([x,y,-.984],[x,y,-.964],.064,rope,M.wood,.065,7)
  }
  for(const y of [1.75,2.68,3.34])m.cylinder(1.22,y,-1.46,.186,.089,brass,M.brass)
  m.cylinder(1.22,3.921,-1.46,.138,.016,0x1d1e23,M.iron)
  m.cylinder(1.09,1.718,-1.075,.13,.193,0x7d4134,M.iron)
  m.ring([1.09,1.914,-1.075],[0,0,1],.108,.019,iron,M.iron)
  // Compass points on the chart.
  m.ring([-1.73,1.509,.982],[0,1,0],.145,.011,walnut,M.wood,12)
  for(const a of signs)m.rod([-1.73,1.517,.982],[-1.73+a*.117,1.517,.982+a*.088],.032,a>0?red:blue,M.iron,.001)
}

function cisternPier(m,x,z,w,d) {
  const n=6
  m.box(x,1.32,z,w*2-.037,1.887,d*2-.03,0x353942,M.stone)
  for(let j=0;j<n;j++){
    m.block(x,.38+(j+1)*1.892/n,z,w*2,.312,d*2,tint(0x736c5c,.73+.42*m.random()),.032,M.stone)
  }
  m.block(x,.582,z,w*2+.145,.211,d*2+.117,0x736759,.037,M.stone)
  for(const k of [.659,1.955])m.box(x,k,z,w*2+.078,.087,d*2+.055,iron,M.iron)
  for(const s of signs) {
    m.cylinder(x+w*s,.513,z,.087,1.742,0x935231,M.iron)
    for(const k of [.794,1.672,2.11])m.cylinder(x+w*s,k,z,.124,.081,brass,M.brass)
    m.rod([x+w*s,1.344,z],[x+(w+.142)*s,1.344,z],.076,iron,M.iron)
    m.ring([x+(w+.139)*s,1.344,z],[1,0,0],.22,.03,red,M.iron)
    for(let i=0;i<5;i++)m.rod([x+(w+.139)*s,1.344,z],[x+(w+.139)*s,1.344+.19*cos(i*tau/5),z+.19*sin(i*tau/5)],.018,brass,M.brass)
  }
  m.box(x,2.257,z,w*2+.145,.176,d*2+.129,0x796c56,M.stone)
}
function roomBase(m,id) {
  const {w,d,blocks}=rooms[id]
  const timber=id==='house'||id==='ship'
  if(id==='ship')hull(m)
  else m.box(0,.031,0,w*2+.44,.48,d*2+.44,iron,M.iron)
  if(timber) {
    const n=Math.ceil(d*6)
    for(let i=0;i<n;i++)m.box(0,.321,-d+(i+.5)*2*d/n,w*2,.115,d*2/n-.008,
      tint(id==='house'?oak:0xb27948,.74+.42*m.random()),M.wood)
  }else{
    const nx=Math.ceil(w*2),nz=Math.ceil(d*2.71)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)m.block((i+.5)*2*w/nx-w,.38,(j+.5)*2*d/nz-d,2*w/nx,.133,2*d/nz,
      tint(id==='store'?0x95816f:0x69736e,.81+.32*m.random()),.021,M.stone)
  }
  if(id==='house') {
    m.box(-1.85,.401,.94,4.04,.04,3.83,0x832e27,M.cloth)
    for(const s of signs)for(const e of [0,.16]) {
      m.box(-1.85+s*(1.9-e),.424,.94,.055,.018,3.72-e*2,0xe8a955,M.cloth)
      m.box(-1.85,.424,.94+s*(1.79-e),3.81-e*2,.018,.052,0xe8a955,M.cloth)
    }
    prop(m,'bench',-1.85,.42,.94,1.15,.624)
    prop(m,'stove',1.22,.382,-1.33,.68)
    m.box(3.32,.741,2.1,2.56,.731,1.3,walnut,M.wood)
    m.block(3.32,1.223,2.1,2.53,.252,1.27,0xd18c52,.072,M.cloth)
    m.block(4.14,1.393,2.1,.58,.214,1.03,cream,.075,M.cloth)
    cottage(m)
    lantern(m,-2.32,1.369,1.13,1.16)
  }
  if(id==='store')for(const [x,z,r,s] of blocks) {
    for(let j=0;j<2;j++) {
      prop(m,'crate',x,.387,z+(j-.5)*s,r*.8)
      if(j===0)prop(m,'crate',x,1.59,z-.5*s,r*.72)
    }
    const top=.421+1.48*r
    lantern(m,x,top,z+s*.5)
    for(const e of signs) {
      m.box(x+e*.406,.436,z,.19,.104,s*2+.12,walnut,M.wood)
      m.box(x+e*.342,top+.639,z-.5*s,.078,1.267,1.241,rope,M.wood)
    }
    hawser(m,x,1.624+r*1.332,z-.5*s,.473)
  }
  if(id==='drain') {
    for(const [x,z,r,s] of blocks) {
      cisternPier(m,x,z,r,s)
      lantern(m,x,2.42,z,1.24)
    }
    for(const s of signs)for(let k=0;k<2;k++){
      m.rod([-w,.54+k*.23,s*(d-.11)],[w,.54+k*.23,s*(d-.11)],.1,0x954c2b,M.iron)
      for(let i=-7;i<=7;i++)m.ring([1.13*i,.54+k*.23,s*(d-.11)],[1,0,0],.115,.02,brass,M.brass)
    }
    m.box(0,.387,0,w*2,.022,.48,navy,M.iron)
    for(let i=-64;i<=64;i++)m.box(i*.13,.406,0,.047,.034,.53,iron,M.iron)
    for(const s of signs)m.box(0,.405,.274*s,w*2,.053,.066,brass,M.iron)
  }
  if(id==='ship') {
    for(let j=0;j<3;j++)prop(m,'barrel',.931+j*.91,.38,2.61,.39)
    for(const side of [PORT,STARBOARD]){
      m.at(side[0],.38,side[1]-.54,0,()=>winch(m))
      const x=Math.sign(side[0])*3.83
      m.cylinder(x,.38,-.28,.074,.59,iron,M.iron)
      m.cylinder(x,.938,-.28,.112,.129,brass,M.brass)
    }
    // The intake and flywheel sit against the stern rail, within reach of
    // the starboard capstan. Water goes overboard when the pump is primed.
    m.block(5.47,1.14,-.94,.76,.76,1.36,teal,.08,M.iron)
    m.box(5.47,.5,-.94,.84,.21,1.43,navy,M.iron)
    m.tube([[5.47,.63,-.35],[5.47,1.26,-.35],[5.47,1.45,-.58],[5.94,1.45,-.58],[6.06,1.3,-.58]],.084,brass,M.brass)
    for(let i=0;i<5;i++)m.box(5.47,1.151,-.82-.124*i,.54,.04,.055,iron,M.iron)
    m.rod([5.1,.91,-1.03],[4.92,.91,-1.03],.087,brass,M.brass)
    // Couplings on the near face. The hose between them separates at the
    // elbow once everybody can see a leak, never during the work animation.
    for(const x of [5.21,5.72]){
      m.rod([x,.92,-.34],[x,.92,-.136],.087,brass,M.brass)
      m.ring([x,.92,-.159],[0,0,1],.083,.022,yellow,M.brass,14)
    }
  }
  for(const d of doors.filter(d=>d.zone===id)) {
    const [x,z]=d.back
    m.box(x,.414,z,1.18,.041,1.57,0x285365,M.iron)
    for(let j=-4;j<=4;j++)m.box(x,.438,z+j*.119,1.047,.015,.077,navy,M.iron)
    for(const k of signs) {
      m.box(x+.54*k,.451,z,.066,.054,1.37,brass,M.brass)
      for(const p of signs)m.cylinder(x+.521*k,.476,z+p*.622,.039,.034,iron,M.iron)
    }
    for(const s of signs)m.box(x,.448,z+s*.62,1.08,.034,.064,yellow,M.fire)
  }
}


function wall(m,id,side) {
  const {w,d}=rooms[id]
  const end=side%2,span=end?d:w
  const door=doors.some(p=>p.zone===id&&end&&p.side===(side===1?1:-1))
  m.at(end?side===1?w:-w:0,.38,end?0:side===0?-d:d,-side*PI/2,()=>{
    if(!end)fisherWall(m,id,span)
    const stone=id==='drain',color=stone?0x626058:id==='house'?0xeac690:0x9ca5a1
    for(const s of signs) {
      const gap=door?.82:0
      if(stone) {
        const n=Math.ceil(span-gap)
        for(let i=0;i<n;i++)for(let j=0;j<6;j++)m.block(s*(gap+(i+.5)*(span-gap)/n),.476*(j+1),0,(span-gap)/n,.482,.33,tint(color,.92+m.random()*.25),.031,M.stone)
      }else {
        m.box(s*(span+gap)*.5,1.49,0,span-gap,2.98,.253,color,M.lime)
        m.box(s*(span+gap)*.5,.336,.134,span-gap,.673,.102,id==='house'?blue:teal,M.wood)
        if(span-gap>2.9)windowFrame(m,s*(span+gap)*.5,1.735,.181,1.15,1.38)
      }
      m.box(s*(span-.11),1.5,.129,.19,3.04,.302,walnut,M.wood)
      if(!end)lantern(m,s*(span-.69),1.9,.26,1.06)
      if(door)m.box(s*.84,1.244,.053,.18,2.473,.31,walnut,M.wood)
    }
    if(door) {
      m.box(0,2.717,0,1.73,.638,.363,walnut,M.wood)
      m.box(0,1.198,0,1.53,2.398,.13,navy,M.wood)
      m.box(.51,1.144,.109,.177,.084,.144,brass,M.brass)
    }
    m.box(0,3.021,0,span*2+.21,.146,.35,oak,M.wood)
  })
}
const strips=8,span=surf.half*2/strips
function breaker(m,i) {
  // A curling profile with an overhanging lip, broken foam and a taper at
  // both ends. Adjacent sections share the edge samples and texture space.
  const row=x=>{
    const u=x+span*(i-(strips-1)*.5)
    const shape=1-.94*(u/surf.half)**6
    const chop=sin(u*3.1)+.67*sin(u*8.46)+.34*sin(u*16.2)
    const h=shape*(.59+.066*chop+.024*cos(u*34))
    const surge=.066*chop+.056*sin(u*10.38)
    return [[-1.42-.26*chop,-.102],[-1.03,.095],[-.784,.28],[-.48,.61],
      [-.23,.9],[.017,1],[.19,.914],[.238,.722],[.126,.416],[.31,.123],[.556+.064*chop,-.096]]
      .map(([z,y])=>[x,h*y,z+surge])
  }
  const colors=[0x33677c,0x235361,0x2a6679,0x56b2bd,0xb7e6ea,0xeaffff,0xd3f5ff,0x369bad,0x0b5b67,0x5ab6c7]
  let prev=row(-span*.5)
  for(let k=1;k<=8;k++) {
    const q=row(span*(k/8-.5))
    for(let n=0;n<colors.length;n++) {
      m.face([prev[n],prev[n+1],q[n+1],q[n]],colors[n],M.breaker,[0,2],span*i)
    }
    prev=q
  }
}
function meshes() {
  const parts={
    crateF:mesh(caseModel),lidF:mesh(caseLid),fuel:mesh(can),ties:mesh(binding),winch:mesh(winch),tank:mesh(cistern),
    rails:mesh(rack),...houndParts(),wheelhouse:mesh(wheelhouse),
    pierF:mesh(pier),gangwayF:mesh(gangway),plankF:mesh(m=>gangway(m,true)),
    railF:mesh(m=>m.rope([0,0,0],[-.106,-.119,1],.169,.031,rope)),
    capstan:mesh(capstanHandle),mooring:mesh(mooring),
    wreck:mesh(m=>{
      for(const s of signs)for(let k=-2;k<=2;k++) {
        const x=s*(.88+.09*m.random())
        m.local(matrix(x,-.139,k*.35,0,0,s*(.42+.41*m.random())),()=>{
          m.box(0,0,0,.679,.097,.326,tint(oak,.76+m.random()*.32),M.wood)
          m.box(s*.288,.047,0,.055,.017,.106,iron,M.iron)
        })
      }
      m.rope([-.98,.19,.61],[.97,.119,.64],.623,.044,rope)
      for(const s of signs)m.cylinder(.96*s,-.65,-.625,.078,.79,walnut,M.wood)
    }),
    buoy:mesh(m=>{
      m.ring([0,0,0],[0,1,0],.403,.077,0xfc5025,M.cloth)
      for(const s of signs) m.box(.4*s,.022,0,.153,.106,.127,cream,M.cloth)
    }),
    tell:mesh(m=>{
      for(const s of signs)m.rod([.13*s,0,.22],[.48*s,0,2.23],.029,red,M.fire)
      for(let i=0;i<5;i++)m.rod([-.394+i*.177,.01,2.17],[i*.177-.294,.01,2.17],.038,red,M.fire)
    }),
    hatch:mesh(m=>{
      for(let i=-1;i<=1;i++)m.box(0,.033,i*.49,1.53,.066,.473,navy,M.wood)
      for(const s of signs){
        m.box(.745*s,.104,0,.064,.11,1.54,brass,M.brass)
        m.box(.495*s,.079,0,.072,.062,.86,cyan,M.fire)
      }
      for(let j=0;j<5;j++)m.box(0,.078,.164*(j-2),.947,.064,.04,brass,M.brass)
    }),
    ringF:mesh(m=>m.ring([0,.045,0],[0,1,0],.44,.023,green,M.fire,28)),
    hoseF:mesh(m=>m.tube([[5.21,.92,-.14],[5.21,.92,.065],[5.31,.84,.186],
      [5.45,.78,.228],[5.61,.84,.18],[5.72,.92,.066],[5.72,.92,-.14]],.068,red,M.cloth,9)),
    severedF:mesh(m=>{
      m.tube([[5.21,.92,-.14],[5.21,.92,.065],[5.29,1.02,.16]],.068,red,M.cloth,9)
      m.tube([[5.72,.92,-.14],[5.72,.92,.09],[5.65,.807,.211],[5.6,.54,.238]],.068,red,M.cloth,9)
      m.ring([5.29,1.02,.16],[.27,.83,.48],.062,.019,iron,M.iron,12)
    }),
    pumpF:mesh(m=>{
      m.ring([0,0,0],[1,0,0],.27,.048,red,M.iron)
      for(let j=0;j<5;j++)m.rod([0,0,0],[0,.26*cos(j*tau/5),.26*sin(j*tau/5)],.022,yellow,M.brass)
    }),
    dashF:mesh(m=>m.box(0,.026,0,.063,.034,.45,red,M.fire)),
    spindrift:mesh(m=>m.ball([0,0,0],.024,.039,.025,0xbbefff,M.fire,5)),
    sparkF:mesh(m=>m.ball([0,0,0],.077,.077,.077,0xff6532,M.fire)),
    sprayF:mesh(m=>m.rod([0,0,0],[0,0,1],.035,cyan,M.fire,.003,6)),
    cinderF:mesh(m=>m.rod([0,0,0],[0,0,1],.025,0xff9638,M.fire,.002,6)),
    cableF:mesh(m=>m.rod([0,0,0],[0,0,1],.024,rope,M.cloth)),
    cuffsF:mesh(m=>{
      for(const s of signs)for(const y of [-.018,.018])m.ring([s*.066,y,0],[0,0,1],.067,.014,rope,M.wood,12)
    }),
    pistolF:mesh(m=>{
      m.block(0,.134,.082,.084,.093,.26,red,.014,M.iron)
      m.box(0,.036,.009,.071,.156,.085,walnut,M.wood)
      m.rod([0,.086,.16],[0,.086,.269],.053,brass,M.brass)
    }),
    hookF:mesh(m=>{
      m.rod([0,0,0],[0,.01,1.12],.039,oak,M.wood)
      m.tube([[0,0,1.04],[0,.015,1.24],[0,.14,1.32],[0,.21,1.21]],.034,cream,M.iron,8)
    }),
    arcF:mesh(m=>m.rod([0,0,0],[0,0,1],.017,0xffd995,M.fire,.009,5))
  }
  for(let i=0;i<strips;i++)parts['crest'+i]=mesh(m=>breaker(m,i))
  for(const id of ['tools','cell','food','aid','flare'])parts[id]=mesh(m=>kit(m,id))
  for(const zone of ['house','store','drain','ship']) {
    parts[zone]=mesh(m=>roomBase(m,zone))
    if(zone!=='ship')for(let i=0;i<4;i++)parts[zone+i]=mesh(m=>wall(m,zone,i))
  }
  return parts
}
// Observe public work poses and nearby equipment only. The same motions
// cover work and sabotage. No animation depends on a role or a bot's plan.
function station(a,s) {
  const pos=[a.x,a.z]
  for(const other of [s,...(s.teammates??[]),...s.crew])if(other&&!other.hidden&&other!==a&&other.down&&
      distance(pos,[other.x,other.z])<1.73)return [other.x,other.z,.45]
  if(s.zone==='ship') {
    // Deckhands check the pump. The players take the mooring lines.
    if(a.id>=capacity&&distance(pos,STARBOARD)<1.9)return [5.21,.06,.56]
    for(const p of [PORT,STARBOARD])if(distance(pos,p)<1.9)return [p[0],p[1]-.54,.81]
  }
  if(s.zone==='quay') {
    if(distance(pos,TANK)<1.96)return [TANK[0],TANK[1]-.92,1.25]
    if(distance(pos,TOWER)<1.96)return [14.17,-16.95,1.21]
  }
  let near,range=1.86
  for(const item of s.loot) {
    const d=distance(pos,item.pos)
    if(d<range){near=[...item.pos,.52,item.id];range=d}
  }
  return near
}

// Convert packet clocks into a continuous pose. All interpolation is
// presentation only. The server owns hits, movement, timing and outcomes.
function animate(p,a,s,dt,time) {
  const age=s.phase==='playing'?(s.sampleAge??0):0
  const m=p.movement??={}
  const approach=(key,to,rate=16)=>{
    m[key]=m[key]==null?to:to+(m[key]-to)*Math.exp(-rate*dt)
  }
  const stopped=s.phase==='won'||s.phase==='lost'
  if(stopped)p.speed=0
  const action=!stopped&&a.fixing&&!a.wind
  const work=action?station(a,s):null
  m.caseID=work?.[3]
  let facing=p.yaw
  if(work) {
    const [x,z,height]=work
    facing=Math.atan2(x-p.x,z-p.z)
    m.distance=clamp(Math.hypot(x-p.x,z-p.z)*100-(height<.7?19:14),37,80)
    m.height=height*100
  }
  m.height??=93
  m.distance??=54
  m.yaw=turn(m.yaw??facing,facing,action?16:31,dt)
  const delta=p.yaw-(m.heading??p.yaw)
  approach('bank',clamp(Math.atan2(sin(delta),cos(delta))/Math.max(.001,dt)*.099,-1,1),10)
  m.heading=p.yaw
  approach('run',clamp((a.speed-.605)/.359,0,1),15)
  if(a.speed||!m.strideLength)approach('strideLength',a.speed*5.85>4?2.45:1.88,27)
  approach('work',action?1:0)
  approach('low',action&&m.height<70?1:0,14)
  approach('guard',a.stunned||a.wet||s.wave>.6&&a.speed<.15&&s.zone==='quay'&&Math.abs(a.z)<2.4&&a.x<3&&a.x>-7?1:0,13)
  approach('lift',a.lifting?1:0)
  approach('lifted',a.lifted?1:0,10)
  approach('cuffed',a.cuffed?1:0)
  approach('afloat',a.wet&&a.down?1:0,12)
  approach('fall',a.down||a.out?1:0,a.down?13:8)
  m.fuel=a.load==='fuel'&&!a.down
  m.roll=a.roll&&!stopped?clamp(1-(a.roll-age)/335,0,1):0
  m.hurt=a.pain&&!stopped?sin(PI*Math.sqrt(clamp(1-(a.pain-age)/480,0,1))):0
  m.wind=a.wind&&!stopped?clamp(1-(a.wind-age)/1150,0,1):0
  m.effort=time*7.26+(a.id||0)*.62
  const strike=a.strike&&!stopped?clamp(1-(a.strike-age)/350,0,1):0
  if(strike && (!m.strike||strike<m.strike)) {
    const near=([x,z])=>Math.hypot(x-a.x,z-a.z)
    m.shot=s.effects.some(e=>e.kind==='shot'&&near(e.pos)<1.8)
    m.throwing=s.shots.some(e=>e.item&&near(e.pos)<1.81)
  }
  // An interrupted wind-up has no follow-through. A landed blow leaves
  // a visible swing at the victim's position for a fraction of a second.
  if(!a.wind&&m.wound) {
    if(s.effects.some(e=>e.kind==='swing'&&e.age<135&&distance(e.pos,[a.x,a.z])<2.32)) {
      m.follow=time;m.shot=m.throwing=false
    }
  }
  m.wound=!!a.wind
  m.strike=strike||(time-m.follow<.31?.164+(time-m.follow)*2.65:0)
}

function pack(draw,player,s,time,dt,at,glow) {
  // Track only visible dogs. Drop the pose immediately when sight is lost.
  const last=player.pack, seen=player.pack=new Map()
  for(const d of s.dogs) {
    const yaw=Math.atan2(...d.dir)
    const age=s.phase==='playing'?(s.sampleAge??0):0
    const travel=age*.001*(d.leap?9.4:d.speed*5.85)
    const [x,z]=step(s.zone,d.pos,travel*d.dir[0],travel*d.dir[1])
    const b=last?.get(d.id)??{x,z,yaw,phase:d.stride,run:d.speed,stun:0,wind:0,leap:0}
    seen.set(d.id,b)
    const chase=(key,to,rate=26)=>b[key]=to+(b[key]-to)*Math.exp(-rate*dt)
    b.yaw=turn(b.yaw,yaw,24,dt)
    chase('x',x,35);chase('z',z,35)
    const wind=chase('wind',d.wind?1:0,19)
    const leap=chase('leap',d.leap?1:0,24)
    const stun=chase('stun',d.stun?1:0,19)
    const run=chase('run',clamp(d.speed*1.52,0,1),16)*(1-wind)*(1-stun)
    const gait=chase('phase',d.stride+travel*tau/(d.leap?2.45:1.88),35)
    const height=floor(s.zone,b.x,b.z)+.49+.046*sin(gait*2-.45)*run+.015*cos(time*3.1)
      -.16*wind+.254*leap-.246*stun
    const pitch=.047*cos(gait*2)*run+.126*wind-.24*leap
    const root=matrix(b.x,height,b.z,b.yaw,pitch,.78*stun)
    const pose=(name,frame)=>draw(name,frame,true)
    pose('hound',root)
    const tilt=.095*sin(time*2.7+d.id)+.111*run*cos(gait*2)+.18*wind-.147*leap
    const head=product(root,matrix(0,.334,.387,.17*sin(time*1.18)*(.97-run),tilt))
    pose('houndHead',head)
    pose('jawF',product(head,matrix(0,-.103,.104,0,.099+.4*wind+.44*leap+.067*sin(time*16))))
    for(const s of signs)pose('earF',product(head,matrix(s*.119,.112,.024,0,
      -.96*wind-.535*leap+.21*run*sin(gait*2+s),-.24*s)))
    pose('tailF',product(root,matrix(0,.15,-.524,.316*cos(time*5.2),.39*run+.25*cos(gait+time*3.6))))
    for(const side of signs)for(const fore of signs){
      // Diagonal paws touch together in a trot. Front elbows bend back,
      // hind knees bend forward and the paws stay level on the ground.
      const a=gait+(side===fore?0:PI), phase=(a/tau)%1
      const lift=clamp((phase-.324)/.676,0,1)
      const reach=(.162-phase+lift*lift*(3-2*lift))*1.88
      const pivot=product(root,matrix(side*.142,.066,fore*.312-.08))
      const x=pivot[12],z=pivot[14]
      const along=run*reach*(1-leap)+fore*(.046+.083*wind+.35*leap)+.15*stun
      const pad=floor(s.zone,x+along*sin(b.yaw),z+along*cos(b.yaw))
      const liftY=.055+run*.13*sin(PI*lift)**2+.342*leap
      const down=pivot[13]-pad-liftY
      const bend=Math.acos(clamp(Math.hypot(down,along)/.6,0,1))
      const angle=Math.atan2(-along,down)
      const leg=matrix(x,pivot[13],z,b.yaw,angle+fore*bend)
      pose('haunchF',leg)
      const shin=product(leg,matrix(0,-.3,0,0,-2*fore*bend))
      pose('shankF',shin)
      pose('paw',product(shin,matrix(0,-.3,0,0,-angle+fore*bend+.29*leap)))
    }
    if(d.wind) {
      draw('tell',at(d.pos,.052,yaw))
      glow(d.pos,.52,1.02+.27*sin(time*21))
    }
  }
}

// The last eight seconds are playable. Engines churn and the ropes drop,
// but the gangway stays down until the server actually calls the outcome.
function departure(player,s,camera,dt,reduced) {
  if(s.zone!=='ship'){player.boat=null;return}
  const b=player.boat??={lines:[0,0],elapsed:0,turns:[0,0]}
  const won=s.phase==='won'
  b.elapsed=won?Math.min(11,reduced?5:b.elapsed+dt):0
  b.finished=reduced||b.elapsed>=11
  b.leak=!!s.breach
  b.pumping=!!s.primed
  b.away=Math.max(0,b.elapsed-.9)
  b.raise=clamp(b.elapsed/1.53,0,1)
  b.distance=1.38*b.away**1.49
  b.engine=won?1:s.departure?1-clamp(s.departure/8200,0,1):0
  if(won) {
    const portrait=camera.width<=660&&camera.height>camera.width
    camera.goal.distance=portrait?clamp(7.52*camera.fx,31,59):29.2
    camera.goal.yaw=.35-.018*b.elapsed
    camera.goal.pitch=portrait?.69:.49
    if(reduced) {
      camera.yaw=camera.goal.yaw
      camera.pitch=camera.goal.pitch
      camera.look=null
    }
    // On a phone the result is below the picture. Keep the whole deck
    // above the text as the camera turns, including both capstans.
    if(portrait) {
      const offset=camera.goal.distance*.276
      return {...player,x:-.86-offset*sin(camera.goal.yaw),y:.1,z:offset*cos(camera.goal.yaw)}
    }
    // Leave room for the story on the left of the desktop result screen.
    const wide=camera.width>830
    return {...player,x:wide?-3.36:0,y:wide?.58:.1,z:wide?-.36:1.04}
  }
}
function drawBoat(draw,b,s,crew,time,dt,halos,base,camera,hero) {
  const local=(name,...args)=>draw(name,product(base,matrix(...args)))
  const spill=(x,y,z,amount)=>{
    const p=product(base,matrix(x,y,z))
    halos.push(p[12],p[13],p[14],amount)
  }
  const hideCabin=b&&camera.obstructed([-.9,2.38,-2.57],[2.43,2.1,.91],hero)
  if(b)b.exhaust=!hideCabin&&b.engine>.025
  if(!hideCabin){
    draw('wheelhouse',base,true)
    local('flag',-2.18,4.496,-2.57,.14+.051*sin(time*1.12))
    spill(-2.18,5.13,-2.57,1.48)
    for(const s of signs)spill(-.9+2.045*s,2.221,-1.69,1.16)
  }
  const progress=b?b.raise:0
  const ease=t=>t*t*(3-2*t)
  const reach=1.071*(1-ease(Math.min(1,progress*1.72)))
  const angle=Math.max(0,(progress-.23)/.77)
  const hinge=product(base,matrix(0,.39,3.126,0,-.013-1.541*ease(angle)))
  draw('gangwayF',hinge)
  draw('plankF',product(hinge,matrix(0,0,reach)))
  for(const sign of signs){
    const line=matrix(.85*sign,.692,.024)
    line[0]=sign
    line[10]=reach+1.094
    draw('railF',product(hinge,line))
  }
  if(b) {
    local('pierF',b.distance,.052*sin(time*1.37),0,0,.009*sin(time*1.92))
    if(b.distance<16)for(const x of [-6.24,6.24])spill(x+b.distance,1.2,4.96,.97)
  }
  for(const [i,p] of [PORT,STARBOARD].entries()) {
    const x=p[0],z=p[1]-.54,side=i*2-1
    let yaw=0
    if(b) {
      const loose=s.lines[i]||s.phase==='won'
      const working=crew.some(a=>a.x!=null&&a.movement?.work>.21&&Math.hypot(a.x-x,a.z-z)<1.86)
      b.lines[i]=clamp(b.lines[i]+dt*(loose?1.6:-1.9),0,1)
      if(working||loose&&b.lines[i]<1)b.turns[i]+=dt*(working?6.31:8.4)
      yaw=b.turns[i]*side
      const k=b.lines[i]
      if(k<1) {
        const rope=matrix(x,1.14,z,0,.11*k)
        // The free end falls clear of the gunwale and reels back in.
        rope[0]*=-side
        for(let j=8;j<11;j++)rope[j]*=1-k*k
        draw('mooring',rope)
      }
    }
    local('capstan',x,.38,z,yaw)
    for(const h of signs)spill(5.39*side,1.72,2.83*h,1.33)
  }
}
function draw({drawGear:draw,halos,time,dt,player,partners,crew,state:s,camera}) {
  const zone=s.zone
  const y=p=>floor(zone,...p)+.025
  const at=(p,h=0,yaw=0)=>matrix(p[0],y(p)+h,p[1],yaw)
  const glow=(p,h,r)=>halos.push(p[0],y(p)+h,p[1],r)
  if(zone!=='quay') {
    draw(zone,matrix())
    if(zone!=='ship')for(let i=0;i<4;i++) {
      const side=[-camera.back[2],camera.back[0],camera.back[2],-camera.back[0]][i]
      if(side<.001)draw(zone+i,matrix())
    }
    if(zone==='house')glow([-2.32,1.13],1.28,1.9)
    if(zone==='drain')for(const [x,z] of rooms.drain.blocks)glow([x,z],2.31,1.69)
    for(const d of doors)if(d.zone===zone){
      glow(d.back,.24,-1.34)
      if(s.locked.includes(zone))draw('rails',at(d.back,0,PI/2))
    }
    if(zone==='ship') {
      drawBoat(draw,player.boat,s,[player,...partners],time,dt,halos,matrix(),camera,[player.x,player.y,player.z])
      for(const [i,p] of [PORT,STARBOARD].entries())glow(p,.81,s.lines[i]?-1.72:1.55)
      draw('pumpF',matrix(4.94,.91,-1.03,0,s.primed?time*4:0))
      if(s.security)draw('cell',matrix(5.41,1.19,-1.21))
      draw(s.breach?'severedF':'hoseF',matrix())
      if(s.breach)glow([5.29,.16],.68,1.58+.39*sin(time*11))
    }
  }else{
    draw('job0',matrix(-.4,0,-1.85))
    draw('job1',matrix(14.17,1.96,-17.39))
    for(const side of signs) {
      draw('wheel',matrix(-.4+side*.61,1.19,-1.41))
      draw('wheel',matrix(14.17+side*.61,3.15,-16.95))
    }
    if(s.light) {
      glow(TOWER,1.69,-2.61)
      draw('cell',matrix(14.17,3.21,-17.39))
    }
    draw('tank',at([TANK[0],TANK[1]-.92]))
    for(let i=0;i<s.fuel;i++)draw('fuel',at([TANK[0]+(i-.5)*.51,TANK[1]-.96],1.325))
    for(const p of [HOME,TANK,TOWER])glow(p,.14,-.96)
    for(const d of doors) {
      if(d.zone==='drain')draw('hatch',at(d.pos))
      if(d.id!=='ship'||s.level===4)glow(d.id==='ship'?landing(s.north):d.pos,.245,-1.23)
      if(s.locked.includes(d.zone))draw('rails',at(d.pos,0,PI/2))
    }
    if(s.door)draw('rails',at([7.54,.9],.012,PI/2))
    for(const i of s.broken)draw('wreck',at(bridges[i].pos,0,i===3?PI/2:0))
    if(s.storm>455000) {
      const [x,b]=landing(s.north),z=b+(s.north?-1:1)*(4.46+17*clamp((480000-s.storm)/25000,0,1))
      const base=matrix(x,.044+.094*sin(time*1.62),z,s.north?0:PI,.023*cos(time*1.47),.02*sin(time))
      draw('ship',base)
      drawBoat(draw,null,s,[],time,dt,halos,base,camera)
    }
    if(s.front) {
      const {dir:[dx,dz],pos:[x,z],age}=s.front,yaw=Math.atan2(dx,dz)
      const head=surf.run*((age+(s.sampleAge||0)-surf.delay)/surf.duration-.5)
      const point=(u,w)=>[x+dx*u+dz*w,z+dz*u-dx*w]
      for(const side of signs)for(let i=-5;i<=5;i++) {
        const p=point(i,surf.half*side)
        if(i>head&&ground(...p)!=null)draw('dashF',at(p,.092,yaw))
      }
      if(head>=-5&&head<6.45) {
        const height=w=>(ground(...point(head,w))??-.42)+.026
        let left=height(-surf.half)
        for(let i=0;i<strips;i++) {
          const w=-surf.half+span*(i+.5),p=point(head,w)
          const right=height(w+span*.5)
          const model=matrix(p[0],(right+left)*.5,p[1],yaw)
          model[1]=(right-left)/span
          model[5]=clamp((6.45-head)*.72,0,1)
          draw('crest'+i,model)
          left=right
        }
        for(let i=0;i<22;i++) {
          const k=(time*(1.9+(i%4)*.17)+i*.618)%1
          const w=(i/21-.5)*4.46+.085*sin(i*7+k*4)
          const p=point(head+.59*k-.19,w)
          const h=(.53+(.85+.55*sin(i))*k-1.36*k*k)*(1-.55*(w/surf.half)**4)
          draw('spindrift',matrix(p[0],height(w)+h,p[1]))
        }
      }
    }
  }
  for(const l of s.loot) {
    const p=l.pos
    if(!camera.visible([p[0],y(p)+.4,p[1]],[1,1,1]))continue
    const frame=at(p,l.item?.075+.046*sin(time*2.7+l.id):.016,(l.id*2.391)%PI)
    draw(l.item||'crateF',frame,true)
    if(!l.item) {
      const by=[player,...partners,...crew].find(b=>b.x!=null&&b.movement?.caseID===l.id)
      const lift=by?clamp((by.movement.work-.59)*2.56,0,.86):0
      draw('lidF',product(frame,matrix(0,.411,-.319,0,-lift)),true)
    }
    glow(p,.458,l.item?-.78:-.57)
  }
  for(const pos of s.traps)draw('ties',at(pos))
  for(const m of s.marks)if(m.zone===zone) {
    if(m.name===s.name&&s.down)continue
    draw('ringF',at(m.pos))
    glow(m.pos,.42,-(1.37+.39*sin(time*5)))
  }
  pack(draw,player,s,time,dt,at,glow)
  for(const [a,b] of [[s,player],...s.teammates.map(p=>[p,partners[p.id]]),...s.crew.map((a,i)=>[a,crew[i]])]) {
    if(!a||a.hidden||a.out||!a.online||b.x==null)continue
    const base=matrix(b.x,b.y,b.z,b.yaw)
    if(a.id>=capacity&&a.name===s.nearby?.name)draw('ringF',base)
    if(a.wind)draw('tell',base)
    if(a.wet) {
      draw('buoy',matrix(b.x,-.245+.048*sin(time*2.7),b.z,0,.076*cos(time)))
      glow([b.x,b.z],.11,-.79)
    }
  }
  for(const p of s.shots) {
    const h=p.item?1.02+.89*sin(p.k*PI)-.83*p.k:1.13-.66*p.k
    draw(p.item||'sparkF',at(p.pos,h,p.k*6))
    if(!p.item)glow(p.pos,h,1.79)
  }
  for(const e of s.effects) {
    const p=e.pos
    if(e.kind==='fire') {
      draw('sparkF',at(p,.145))
      glow(p,.38,2.97+.39*cos(time*22))
    }
    if(e.kind==='rope'&&e.end) {
      const delta=e.end.map((n,i)=>n-p[i])
      const r=distance(p,e.end),slope=(zone==='quay'?-.185:y(e.end)+.38)-y(p)-.76
      const model=matrix(p[0],y(p)+.76,p[1],Math.atan2(...delta),-Math.atan2(slope,r))
      for(let j=8;j<=10;j++)model[j]*=Math.hypot(r,slope)
      draw('cableF',model)
    }
    if(zone==='ship'&&e.kind==='cut'&&s.breach)continue
    if(['cut','smash','impact','hit','scatter','splash','recover','shot','dash'].includes(e.kind)) {
      const k=e.age/(e.age+e.left),cool=['splash','recover','dash'].includes(e.kind)
      for(let i=0;i<8;i++) {
        const angle=i*2.39+e.id
        const reach=(i%2?.85:1.1)*k
        const rise=sin(i)+1.57
        const trail=matrix(p[0]+cos(angle)*reach,y(p)+.57+(rise-1.54*k)*k,p[1]+sin(angle)*reach,
          PI*1.5-angle,Math.atan2(rise-3.08*k,1))
        for(let q=0;q<3;q++){
          trail[q]*=1-k;trail[4+q]*=1-k;trail[8+q]*=(.23-.13*k)*(1-k)
        }
        draw(cool?'sprayF':'cinderF',trail)
      }
      glow(p,.84,(1-k)*(cool?-1.4:1.4))
    }
  }
}
// Interior maps overlap the quay in local coordinates. Each uses the
// lights on its own walls, work surfaces and deck.
function lightPlan(zone) {
  if(zone==='ship') return [
    [-2.94,2.25,-1.7,2.36],[1.16,2.25,-1.7,2.36],
    [-.9,1.76,-1.78,1.54],[-5.37,1.72,2.86,1.93],[5.37,1.72,2.86,1.93],
    [5.39,1.72,-2.83,1.95],[-5.39,1.72,-2.83,1.95]
  ]
  const {w,d,blocks}=rooms[zone]
  const lights=[]
  for(const x of signs)for(const z of signs)lights.push([x*(w-.69),2.49,z*(d-.35),2.13])
  if(zone==='house')lights.push([-2.32,1.63,1.13,2.08],[1.22,1.06,-.34,2.28])
  if(zone==='store')for(const [x,z,,s] of blocks)lights.push([x,1.88,z+s*.5,2.64])
  if(zone==='drain')for(const [x,z] of blocks)lights.push([x,2.69,z,3.54])
  return lights
}
export const scenery={meshes,draw,lightPlan,animate,departure,step,seats:5,capacity,outfits:[1,6,9,10,3,4,5,7,8],bridges}

