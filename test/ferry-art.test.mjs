import test from 'node:test'
import assert from 'node:assert/strict'
import {renderBudget} from '../public/harbor/renderer.js'
import {Camera} from '../public/harbor/camera.js'
import {footCycle,articulateSailor} from '../public/crossing/runner.js'
import {scenery} from '../public/ferry/scenery.js'

test('throttled lobby, tab changes and results cannot lower rendering quality',()=>{
  const screen=1440*900
  for(const mobile of [false,true]) {
    const budget=renderBudget(mobile)
    const full=budget.ratio(screen,2)
    const step=(active,dt,n)=>{for(let i=0;i<n;i++)budget.update(active,dt,full*full*screen)}
    step(false,.05,480)
    step(true,.5,20)
    step(true,1/60,300)
    assert.equal(budget.ratio(screen,2),full)
    assert.equal(budget.antialias,!mobile)
    step(true,.05,155)
    const lowered=budget.ratio(screen,2)
    assert.ok(lowered<full)
    step(false,.05,650)
    assert.equal(budget.ratio(screen,2),lowered)
    step(true,1/60,3200)
    assert.equal(budget.ratio(screen,2),full)
    assert.equal(budget.antialias,!mobile)
  }
})

test('stance slides back exactly the distance travelled and the cycle closes',()=>{
  for(const [run,length] of [[0,188],[1,245]]) {
    const foot=t=>footCycle(t*2*Math.PI,run,length)
    const heel=foot(0),last=foot(1)
    assert.deepEqual(heel,last)
    const from=foot(.12),to=foot(.17)
    assert.equal(from.pitch,0)
    assert.equal(to.pitch,0)
    assert.ok(Math.abs(from.z-to.z-length*.05)<.001)
    assert.ok(Math.abs(from.y-8.5)<.001)
    assert.ok(foot(.67).y>from.y+9)
  }
})

const scene=()=>({zone:'quay',phase:'playing',x:5.1,y:.84,z:1.04,id:0,dx:1,dz:0,speed:.58,stride:0,
  wave:0,crew:[],effects:[],shots:[],loot:[],sampleAge:0,level:0})
test('all nine outfits sustain poses, keep a single cloth mesh and attach the gear to joints',()=>{
  assert.equal(new Set(scenery.outfits).size,9)
  const checked=new Set()
  for(const outfit of scenery.outfits) {
    const s=scene(),p={...s,yaw:0}
    let hem
    for(const [i,pose] of [{load:'fuel'},{fixing:true},{roll:272},{roll:146},{wind:415},{strike:133},
      {pain:318},{down:1000},{down:725,wet:true},{cuffed:true},{lifting:true}].entries()) {
      const time=i/10
      const a={...s,...pose}
      scenery.animate(p,a,a,.1,time)
      const props=[]
      const finite=t=>assert.ok(t.length===12&&t.every(Number.isFinite))
      function draw(mesh,transform){
        finite(transform)
        if(mesh.dynamic) {
          if(hem)assert.equal(mesh,hem)
          hem=mesh
        }
        if(!checked.has(mesh)||mesh.dynamic){
          assert.ok(mesh.v.every(Number.isFinite))
          assert.ok(mesh.i.every(n=>n<mesh.v.length/10))
          checked.add(mesh)
        }
      }
      articulateSailor(draw,(name,t)=>{props.push(name);finite(t)},
        {...p,time,phase:i*1.71,outfit,scale:.01})
      if(pose.load)assert.ok(props.includes('fuel'))
      if(pose.wind||pose.strike)assert.ok(props.includes('hookF'))
    }
    assert.ok(hem)
  }
})

test('the deck stays accessible while the launch is interruptible',()=>{
  const player={},s={zone:'ship',phase:'playing',departure:1}
  scenery.departure(player,s,{},.06,false)
  assert.ok(player.boat.engine>.9)
  assert.equal(player.boat.raise,0)
  assert.equal(player.boat.distance,0)
  s.departure=0
  scenery.departure(player,s,{},.06,false)
  assert.equal(player.boat.engine,0)
  assert.equal(player.boat.raise,0)
  s.phase='lost'
  scenery.departure(player,s,{},.06,false)
  assert.equal(player.boat.distance,0)
})

test('room lamps and model indices are valid across camera changes',()=>{
  for(const id of ['ship','drain','store','house']){
    const lamps=scenery.lightPlan(id)
    assert.ok(lamps.length>=4&&lamps.length<=56)
    for(const a of lamps)assert.ok(a.length===4&&a.every(Number.isFinite)&&a[3]>0)
  }
  for(const [name,mesh] of Object.entries(scenery.meshes())) {
    assert.ok(mesh.v.every(Number.isFinite),name)
    assert.ok(mesh.i.every(n=>n<mesh.v.length/12),name)
  }
})

test('deck checks share a work pose until the leak is public',()=>{
  const state={...scene(),zone:'ship',x:4.42,z:.22,speed:0,id:scenery.capacity+1,fixing:true}
  function pose(a){
    const p={x:a.x,z:a.z,yaw:0}
    scenery.animate(p,a,state,.016,4)
    return p.movement
  }
  const check=pose(state)
  // Vary hypothetical private fields without changing the displayed action.
  assert.deepEqual(check,pose({...state,role:'traitor',job:{kind:'sabotage'}}))
  assert.equal(check.work,1)
  assert.equal(check.low,1)
  for(let id=0;id<scenery.capacity;id++){
    const lines=pose({...state,id})
    assert.equal(lines.low,0)
    assert.notEqual(lines.yaw,check.yaw)
  }
  for(let id=scenery.capacity;id<scenery.outfits.length;id++)assert.equal(pose({...state,id}).low,1)
})

test('the gangway rises after a win, reduced motion settles and replay clears the boat',()=>{
  const s={...scene(),zone:'ship',phase:'won',primed:true,speed:1,roll:117,fixing:true}
  const camera={width:1280,goal:{}},p={...s,yaw:0}
  scenery.animate(p,s,s,.016,4)
  assert.equal(p.speed,0)
  assert.equal(p.movement.roll,0)
  assert.equal(p.movement.work,0)
  const follow=scenery.departure(p,s,camera,.05,false)
  assert.ok(follow.x<0)
  assert.ok(p.boat.raise>0&&p.boat.raise<1)
  assert.equal(p.boat.distance,0)
  for(let i=0;i<120;i++)scenery.departure(p,s,camera,.05,false)
  assert.equal(p.boat.raise,1)
  assert.ok(p.boat.distance>10)
  const phone=new Camera()
  phone.update(p,.05,390,844,false)
  const framing=scenery.departure(p,s,phone,.05,true)
  phone.update(framing,.05,390,844,false)
  for(const tip of [[-8.26,1,0],[6.1,1,3.2],[6.1,1,-3.2]]){
    const [x,y]=phone.project(tip)
    assert.ok(x>0&&x<390&&y>65&&y<360)
  }
  assert.equal(p.boat.finished,true)
  const fixed=p.boat.distance
  scenery.departure(p,s,phone,.05,true)
  assert.equal(p.boat.distance,fixed)
  scenery.departure(p,{zone:'quay',phase:'waiting'},camera,.05,false)
  assert.equal(p.boat,null)
})
