import test from 'node:test'
import assert from 'node:assert/strict'
import { GameError } from '../engine.mjs'
import { createHarbor, harborCommand, harborView } from '../harbor/engine.mjs'
import { ground, high, walkable, distance, start } from '../public/harbor/terrain.js'
import { Camera } from '../public/harbor/camera.js'
import { buildWorld } from '../public/harbor/world.js'

function run() {
  let now=25000
  const g=createHarbor(now)
  const read=(ms=0)=>harborView(g,now+=ms)
  const send=message=>{
    harborCommand(g,typeof message==='string'?{type:message}:message,now)
    return read()
  }
  const move=(x,z,run=false)=>send({type:'move',x,z,run})
  function walk(x,z,visit) {
    let v=send({type:'go',x,z})
    assert.ok(v.destination,'Expected a route to '+[x,z])
    const deadline=now+30000
    while (v.destination && now<deadline) {
      const prev=v
      v=read(41)
      assert.ok(walkable(v.x,v.z),'Left the walkable surface')
      assert.equal(v.y,ground(v.x,v.z))
      assert.ok(Math.abs(v.y-prev.y)<.2,'Unexpected step in height')
      assert.ok(distance([v.x,v.z],[prev.x,prev.z])<.15,'Movement discontinuity')
      visit?.(v)
    }
    assert.ok(distance([x,z],[v.x,v.z])<.04,'Stopped short of '+[x,z]+' at '+[v.x,v.z])
    return v
  }
  return {read,send,move,walk}
}

test('the entire waterfront loop is connected, including both gangplanks, the high pier and lighthouse stairs',()=>{
  const {walk,read,send}=run()
  const areas=new Set()
  const points=[[-11,1],[-11,11],[-3,13.3],[-1.32,7.4],[4.67,8.35],[4.67,13.2],[11.3,13.8],
    [14.2,6],[15.6,1],[9.8,-5.24],[11.9,-16.2],[9.38,-19.2],[7.2,-10.48],
    [-2.4,-12.1],[-9.87,-5.1],[.15,-5.64],[8.99,.9],[0,.8]]
  for (const p of points) walk(...p,v=>areas.add(v.area))
  for (const area of ['Fish market','South pier','Gangplank','Atalaya','Stern ramp','Slipway',
    'North light','Tower steps','Trawler wharf','High pier','The boathouse','Steps']) {
    assert.ok(areas.has(area),'Skipped '+area)
  }
  assert.equal(read(800000).phase,'roam')
  assert.equal(read().remaining,75000)
  assert.equal(send('pause').phase,'paused')
  assert.equal(send('resume').phase,'roam')
})

test('camera follows after translation, projects ramps, preserves screen-relative controls and limits zoom',()=>{
  const camera=new Camera()
  for (const yaw of [.68,-2.62,1.8,Math.PI/2]) {
    camera.goal.yaw=camera.yaw=yaw
    const a={x:3.85,z:1.55,y:ground(3.85,1.55)}
    camera.update(a,1,1280,720,false)
    const p=camera.project([a.x,a.y,a.z])
    assert.ok(Math.abs(p[0]-640)<1)
    assert.ok(p[1]>360 && p[1]<500)
    assert.ok(distance(camera.hit(p[0],p[1]),[a.x,a.z])<.2)
    const [dx,dz]=camera.movement(1,0)
    const [px,py]=camera.project([a.x+dx,a.y,a.z+dz])
    assert.ok(px>p[0] && Math.abs(py-p[1])<.1)
    const before=[...camera.eye]
    camera.update({...a,x:4.85},1,1280,720,false)
    assert.ok(Math.abs(camera.eye[0]-before[0]-1)<.01)
  }
  camera.zoom(.001)
  assert.ok(camera.goal.distance>=9)
  camera.zoom(500)
  assert.ok(camera.goal.distance<=32)
  camera.home()
  assert.ok(camera.goal.distance>10 && camera.goal.distance<28)
})
test('continuous walking respects sea edges, wall height, furniture and stale movement expiry',()=>{
  const {move,read,walk,send}=run()
  const v=send({type:'go',x:0,z:-8})
  assert.equal(v.event,'blocked')
  move(1,0,true)
  const one=read(900)
  assert.ok(one.x>start[0]+1 && one.x<start[0]+2)
  assert.equal(read(500).x,one.x)
  assert.equal(one.speed,0)
  for (let i=0;i<8;i++) { move(0,-1,true); read(200) }
  assert.ok(read().z< -1.65 && read().z> -2.25)
  for (let i=0;i<8;i++) { move(1,0,true); read(200) }
  assert.ok(read().x<4.6)
  assert.equal(read().y,0)
  const inside=walk(10.21,.86)
  assert.equal(inside.indoors,true)
  assert.equal(inside.y,high)
  assert.equal(send('call').event,'outOfSight')
  assert.equal(read().tracking,0)
  for (let i=0;i<8;i++) { move(1,0,true); read(200) }
  assert.ok(read().x<12)
})

for (const path of ['causeway','pier']) {
  test('the runner and keeper can restore the beacon via the '+path+' and keep exploring',()=>{
    const {send,read,walk}=run()
    const ready=read()
    assert.equal(walk(...ready.lens).nearby,'pickup')
    assert.equal(read(83000).remaining,75000)
    assert.equal(send('use').carrying,true)
    assert.equal(read().phase,'playing')
    send('call')
    assert.equal(read(500).signaled,false)
    assert.equal(send('call').tracking,5500)
    const focused=read(2200)
    assert.equal(focused.signaled,true)
    assert.equal(focused.lit,true)
    let up=false
    if (path==='pier') {
      const pier=walk(-1,-5.72)
      assert.equal(pier.wood,true)
      assert.ok(!pier.exposed)
      up=!!pier.y
    }
    const finish=walk(11.45,.78,v=>{
      if (path==='pier') assert.ok(!v.exposed)
      else if (v.y>0 && v.y<high) up=true
    })
    assert.ok(up)
    assert.equal(finish.indoors,true)
    assert.equal(finish.nearby,'install')
    assert.equal(send('use').phase,'won')
    assert.equal(read(100000).phase,'won')
    assert.equal(send('resume').phase,'roam')
    assert.equal(walk(5.78,1.15).restored,true)
    assert.deepEqual(send('restart'),ready)
  })
}

test('whistling while moving requires a stop, and a breaking wave costs the lens unless braced',()=>{
  const {send,read,move}=run()
  send('seek')
  const pickup=read(1500)
  assert.ok(pickup.carrying)
  read(pickup.timeToWave-300)
  move(-1,0)
  const hit=read(300)
  assert.equal(hit.losses,1)
  assert.equal(hit.event,'hit')
  assert.ok(hit.stunned && !hit.carrying)
  assert.deepEqual(hit.lens,[hit.x,hit.z])
  assert.equal(send('use').carrying,false)
  read(950)
  assert.equal(send('use').carrying,true)
  const braced=read(read().timeToWave)
  assert.equal(braced.losses,1)
  send('call')
  for (let i=0;i<10;i++) {move(1,0); read(200)}
  assert.equal(read().signaled,false)
  move(0,0)
  assert.equal(read(1600).signaled,true)
})

test('pausing freezes the active storm and resuming can reach an exact timed loss',()=>{
  const {send,read}=run()
  send('seek')
  read(2500)
  const paused=send('pause')
  assert.deepEqual(read(90000),paused)
  send('resume')
  assert.equal(read(paused.remaining-1).phase,'playing')
  assert.equal(read(1).phase,'lost')
  assert.equal(send('resume').phase,'lost')
  assert.equal(send('restart').phase,'roam')
})

test('the server rejects forged pose, time, identity, progress and non-finite commands',()=>{
  const {send,read}=run()
  const before=read()
  for (const cmd of [null,{},[],{type:'go',x:0,z:30},{type:'sync',time:4},{type:'call',user:'mara'},
    {type:'use',signaled:true},{type:'seek',x:10,z:10},{type:'move',x:0,z:0,y:2,run:true},
    {type:'move',x:NaN,z:0,run:false},{type:'move',x:-2,z:0,run:true},{type:'win'}]) {
    assert.throws(()=>send(cmd),GameError)
  }
  assert.deepEqual(read(),before)
})

test('every mesh has valid finite indexed triangles and the light grid fits the shader',()=>{
  const world=buildWorld()
  assert.ok(world.lights.length<=56)
  for (const mesh of [...world.groups,world.large,world.small,world.ferry,world.lamp]) {
    assert.equal(mesh.v.length%12,0)
    assert.equal(mesh.i.length%3,0)
    assert.ok(mesh.v.every(Number.isFinite))
    assert.ok(mesh.i.every(i=>i<mesh.v.length/12))
  }
})
