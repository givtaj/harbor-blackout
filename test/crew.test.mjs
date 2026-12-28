import test from 'node:test'
import assert from 'node:assert/strict'
import { createHarbor, harborCommand, harborView } from '../harbor/engine.mjs'
import { distance, ground, region, walkable, workSpot, works } from '../public/harbor/terrain.js'
import { buildGear, crank, signalBoat } from '../public/harbor/gear.js'
import { articulate } from '../public/crossing/runner.js'

function shift() {
  let now=101
  const g=createHarbor(now)
  const read=(ms=0)=>harborView(g,now+=ms)
  const send=message=>{
    harborCommand(g,typeof message==='string'?{type:message}:message,now)
    return read()
  }
  function waitUntil(check,timeout=20000) {
    const end=now+timeout
    let v=read()
    while (!check(v) && now<end) v=read(53)
    assert.ok(check(v),'Timed out at '+[v.x,v.z]+' waiting for '+check)
    return v
  }
  function ready(job) {
    assert.equal(send({type:'join',job}).joined,job)
    const v=waitUntil(v=>v.inPosition && v.crew.find(b=>b.job===job).activity==='ready')
    const site=works.find(w=>w.id===job)
    const b=v.crew.find(b=>b.job===job)
    assert.equal(v.nearby,'work')
    assert.ok(distance([b.x,b.z],workSpot(site,1,b.progress))<.01)
    assert.ok(distance([v.x,v.z],workSpot(site,-1,b.progress))<.01)
    return v
  }
  function turn(ms) {
    while (ms>0) {
      send('work')
      read(Math.min(ms,140))
      ms-=140
    }
    return read()
  }
  return {read,send,ready,waitUntil,turn}
}

test('the watch walks the harbor, picks up actual parts and prepares all three jobs without completing them',()=>{
  const {read}=shift()
  let v=read()
  assert.deepEqual(v.crew.map(b=>b.name),['Inés','Nico','Luz'])
  const visits=works.map(()=>new Set()), regions=new Set()
  const speedLimit=5.85
  for (let t=0;t<100000;t+=49) {
    const last=v
    v=read(49)
    for (const [i,b] of v.crew.entries()) {
      const prev=last.crew[i], site=works[i], p=[b.x,b.z]
      visits[i].add(b.activity)
      regions.add(region(...p)[0])
      assert.ok(walkable(...p),'Left the quay in '+b.activity)
      assert.equal(b.y,ground(...p))
      const d=distance(p,[prev.x,prev.z])
      assert.ok(d<=(prev.cargo && b.cargo ? 2.45 : speedLimit)*.049+.0001,'Skipped a step')
      assert.ok(Math.abs(prev.y-b.y)<.2)
      if (b.cargo) {
        assert.equal(b.cargo,site.part)
        if (!prev.cargo) assert.ok(distance(p,site.store)<1.17)
        assert.ok(!b.prepared)
      }
      if (!prev.prepared && b.prepared) {
        assert.ok(prev.cargo)
        assert.ok(distance(p,workSpot(site,1))<.01)
      }
      assert.equal(b.progress,0)
      assert.ok(distance(p,[v.x,v.z])>.52,'Walked through a stationary runner')
    }
  }
  for (const seen of visits) {
    for (const job of ['fetch','load','deliver','fit','ready','patrol']) assert.ok(seen.has(job),job)
  }
  for (const area of ['Fish market','Steps','High pier','North light','Atalaya','South pier','Slipway','The shipyard']) {
    assert.ok(regions.has(area),area)
  }
  assert.equal(v.phase,'roam')
  assert.equal(v.remaining,75000)
})

test('the paired crank needs two arrivals and a live grip, retains partial work and releases on pause or departure',()=>{
  const {read,send,waitUntil,turn,ready}=shift()
  const first=read()
  assert.equal(first.suggestion,'gate')
  assert.equal(send('work').gripping,false)
  send({type:'join',job:'gate'})
  const approaching=read(120)
  assert.ok(approaching.destination && !approaching.inPosition)
  assert.equal(send('leave').destination,null)
  send({type:'join',job:'gate'})
  waitUntil(v=>v.inPosition)
  assert.equal(turn(1500).crew[0].progress,0)
  assert.equal(read(700).gripping,false)
  const waiting=waitUntil(v=>v.crew[0].activity==='ready')
  assert.equal(waiting.crew[0].progress,0)
  assert.equal(turn(700).crew[0].progress,.25)
  send('release')
  assert.equal(read(2000).crew[0].progress,.25)
  send('work')
  const stale=read(1300)
  assert.ok(stale.crew[0].progress>.35 && stale.crew[0].progress<.4)
  assert.equal(stale.gripping,false)
  const after=read(200)
  assert.deepEqual(after.crew[0],stale.crew[0])
  assert.notDeepEqual(after.crew[1],stale.crew[1])
  turn(360)
  const paused=send('pause')
  assert.ok(!paused.gripping)
  assert.deepEqual(read(1_200_000),paused)
  send('resume')
  const waitingAgain=read(1500)
  assert.equal(waitingAgain.crew[0].progress,paused.crew[0].progress)
  assert.equal(waitingAgain.joined,'gate')
  turn(350)
  const left=send({type:'move',run:true,x:0,z:1})
  assert.equal(left.joined,null)
  const absent=read(12000)
  assert.ok(!absent.gripping && absent.crew[0].activity!=='ready')
  assert.equal(absent.crew[0].progress,left.crew[0].progress)
  ready('gate')
  assert.equal(turn(2000).crew[0].progress,1)
  assert.deepEqual(send('restart'),first)
})

test('the three paired upgrades change the actual road, beam and deadline once and carry into the rescue',()=>{
  const {read,send,turn,ready,waitUntil}=shift()
  for (const job of ['gate','flag','relay']) {
    ready(job)
    const v=turn(job==='flag'?7200:2800)
    assert.equal(v.joined,null)
    assert.equal(v.crew.find(b=>b.job===job).progress,1)
    assert.equal(v.event,job)
    assert.equal(v.remaining,job==='gate'?75000:95000)
    assert.equal(send({type:'join',job}).joined,null)
    read(4000)
  }
  assert.equal(read().suggestion,null)
  send('seek')
  const lifting=waitUntil(v=>v.carrying)
  assert.ok(!lifting.exposed)
  assert.ok(lifting.remaining>94900 && lifting.remaining<=95000)
  assert.equal(send({type:'join',job:'relay'}).joined,null)
  read(lifting.timeToWave-300)
  send({type:'move',x:-1,z:0,run:false})
  const safe=read(300)
  assert.ok(safe.carrying && !safe.lit && safe.speed>0)
  assert.equal(safe.wave,0)
  assert.equal(safe.losses,0)
  send({type:'move',x:0,z:0,run:false})
  assert.equal(send('call').tracking,10000)
  assert.ok(read(2800).signaled)
  send('seek')
  const won=waitUntil(v=>v.phase==='won')
  assert.ok(won.remaining>74000)
  assert.equal(send('resume').suggestion,null)
  assert.equal(send('restart').remaining,75000)
})

test('Luz tows at the runner’s pace and returns to a partially hauled boat',()=>{
  const {read,send,turn,ready}=shift()
  const start=ready('flag')
  let v=start
  for (let j=0;j<24;j++) {
    const prior=v
    v=turn(125)
    const mate=v.crew[2]
    assert.ok(v.inPosition && v.gripping)
    assert.ok(mate.activity==='haul' && mate.speed>0)
    assert.ok(v.x>prior.x && v.x-prior.x<=2.45*.125)
    assert.ok(Math.abs((v.x-mate.x)-2.32)<.001)
    assert.equal(v.z,mate.z)
    assert.ok(walkable(v.x,v.z) && walkable(mate.x,mate.z))
    assert.equal(v.y,ground(v.x,v.z))
    assert.equal(mate.y,ground(mate.x,mate.z))
  }
  send('release')
  const rest=read(800)
  assert.equal(rest.x,v.x)
  assert.equal(rest.crew[2].x,v.crew[2].x)
  send({type:'go',x:-11,z:1})
  const gone=read(14000)
  assert.equal(gone.joined,null)
  assert.equal(gone.crew[2].progress,rest.crew[2].progress)
  assert.notEqual(gone.crew[2].x,rest.crew[2].x)
  const again=ready('flag')
  assert.equal(again.x,rest.x)
  assert.equal(again.crew[2].x,rest.crew[2].x)
  const win=turn(4200)
  assert.equal(win.crew[2].progress,1)
  assert.equal(win.remaining,95000)
  assert.ok(Math.abs(win.x-start.x-11.2)<.01)
  assert.equal(win.area,'South pier')
})

test('the watch braces for breakers and Inés can only lift a dropped lens beside its owner',()=>{
  for (const stay of [true,false]) {
    const {read,send,waitUntil}=shift()
    send('seek')
    const lifted=waitUntil(v=>v.carrying)
    assert.equal(send({type:'join',job:'gate'}).joined,null)
    read(lifted.timeToWave-300)
    send({type:'move',x:-1,z:0,run:false})
    const hit=read(300)
    assert.ok(!hit.carrying && hit.stunned)
    assert.equal(hit.crew[0].activity,'brace')
    const waiting=read(900)
    assert.ok(!waiting.carrying && !waiting.stunned)
    if (stay) {
      const helped=waitUntil(v=>v.carrying,3000)
      assert.equal(helped.event,'helped')
      assert.ok(distance([helped.x,helped.z],[helped.crew[0].x,helped.crew[0].z])<1.65)
    } else {
      send({type:'go',x:-11,z:1})
      const away=read(4500)
      assert.equal(away.crew[0].activity,'recover')
      assert.deepEqual(away.lens,hit.lens)
      assert.ok(!away.carrying)
    }
  }
})

test('all cabinets, supplies and articulated poses produce valid geometry',()=>{
  for (const m of Object.values(buildGear())) {
    assert.ok(m.v.length && m.i.length && m.v.every(Number.isFinite))
    assert.ok(m.i.length%3===0 && m.i.every(i=>i<m.v.length/12))
  }
  for (const outfit of [1,3,4,5,6]) for (let k=0;k<16;k++) {
    const {grip,roll}=crank(k/16)
    assert.ok(Number.isFinite(roll))
    const pose={outfit,grip,time:1.75,yaw:Math.PI}
    articulate((mesh,basis)=>{
      assert.ok(basis.every(Number.isFinite))
      assert.ok(mesh.v.every(Number.isFinite))
    },pose)
  }
  const assertPose=m=>assert.ok(m.length===16 && m.every(Number.isFinite))
  for (const progress of [0,.5,.92,1]) {
    const person=side=>{
      const [x,z]=workSpot(works[2],side,progress)
      return {x,z,y:ground(x,z),progress}
    }
    for (const together of [true,false]) {
      signalBoat((_,m)=>assertPose(m),assertPose,[null,null,person(1)],person(-1),together,true,9,[])
    }
  }
})
