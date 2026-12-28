import test from 'node:test'
import assert from 'node:assert/strict'
import { createNightHarbor, boardHarbor, connection, harborCommand, harborView } from '../harbor/engine.mjs'
import { works, distance, panelSpot, ground, walkable } from '../public/harbor/terrain.js'
import { GameError } from '../engine.mjs'

function shift(pick=0,solo=false) {
  let now=501, draws=0
  const g=createNightHarbor(now,size=>size===3?(pick+draws++)%3:0)
  const see=(id=0)=>harborView(g,now,id)
  const act=(id,input)=>{
    harborCommand(g,typeof input==='string'?{type:input}:input,now,id)
    return see(id)
  }
  const both=()=>g.runners.map((_,i)=>see(i))
  const step=(ms=55)=>{ now+=ms;return both() }
  const online=(i,v)=>connection(g,i,v,now)
  const board=()=>boardHarbor(g,'Violet',now)
  const wait=(predicate,max=40000,each=()=>{})=>{
    const limit=now+max
    while (!predicate(...both()) && now<limit) {
      each(...both())
      step()
    }
    assert.ok(predicate(...both()),'Timed out at '+g.time+' waiting for '+predicate)
    return both()
  }
  function repair(id) {
    act(id,'repair')
    wait(()=>see(id).nearby==='repair'&&!see(id).destination)
    wait(v=>v.night.fault===null,5000,()=>act(id,'work'))
    act(id,'release')
    return see(id)
  }
  function jobs() {
    act(0,{type:'join',job:'gate'})
    act(1,{type:'join',job:'relay'})
    wait(a=>a.jobs===2,25000,(a,b)=>{
      if (a.inPosition) act(0,'work')
      if (b.inPosition) act(1,'work')
    })
    if (see().night.fault!==null) repair(1)
  }
  if (!solo) board()
  return {g,see,act,step,online,board,wait,repair,jobs}
}
function noSpoilers(v) {
  assert.ok(!('reveal' in v.night))
  for (const key of ['traitor','firstTrace','armed','draw','nextCut','checks','runners','owner','leg','atBox','gripUntil','intent','path','session','token']) {
    assert.ok(!JSON.stringify(v).includes('"'+key+'":'),key)
  }
  for (const b of v.crew) assert.ok(!/sabotage|traitor|prime|tamper|inspect/.test(b.activity))
}
test('new watch waits for the host, assigns only an NPC, and serializes identical public visits until a cut',()=>{
  const games=[0,1,2].map(pick=>shift(pick))
  for (const {g,act,step,see} of games) {
    assert.equal(g.night.traitor,null)
    assert.throws(()=>act(1,'start'),GameError)
    step(1200000)
    assert.equal(see().phase,'waiting')
    act(0,'start')
    assert.equal(see().remaining,120000)
    assert.equal(see().objective,'prepare')
    assert.equal(see().target,null)
  }
  for(let n=0;n<150;n++) {
    const views=games.map(s=>s.step(100))
    for (let i=0;i<2;i++) {
      noSpoilers(views[0][i])
      assert.deepEqual(views[0][i],views[1][i])
      assert.deepEqual(views[1][i],views[2][i])
    }
  }
})
test('all three deckhands can secretly arm a delayed cut only after walking up to a panel',()=>{
  for (let i=0;i<3;i++) {
    const {g,act,wait,see,step,repair}=shift(i)
    act(0,'start')
    let previous=see(),service=0
    wait(()=>!!g.night.armed,35000,a=>{
      const b=a.crew[i], was=previous.crew[i]
      assert.ok(walkable(b.x,b.z))
      assert.equal(b.y,ground(b.x,b.z))
      assert.ok(distance([b.x,b.z],[was.x,was.z])<=5.85*.055+.0001)
      if (b.activity==='service') service+=55
      previous=a
    })
    const {box,at}=g.night.armed
    assert.ok(service>=1800)
    // The last full sample before the trigger is still at the box. In
    // the remainder of this step the worker may already be walking away.
    const visitor=previous.crew[i]
    assert.equal(visitor.activity,'service')
    assert.ok(distance(panelSpot(box),[visitor.x,visitor.z])<.01)
    assert.ok(distance(panelSpot(box),g.crew[i].pos)<=5.85*.055)
    assert.equal(g.night.fault,null)
    const [before]=step(at-g.time-1)
    assert.equal(before.night.fault,null)
    const [after,peer]=step(1)
    assert.equal(after.remaining,before.remaining-8001)
    assert.equal(after.night.fault,box)
    assert.deepEqual(after.night,peer.night)
    noSpoilers(after)
    noSpoilers(peer)
    assert.equal(act(0,'call').tracking,0)
    const fixed=repair(0)
    const clue=fixed.night.log.at(-1)
    assert.equal(clue.suspects.length,2)
    assert.ok(clue.suspects.includes(works[i].mate))
    assert.equal(fixed.night.fault,null)
    noSpoilers(fixed)
    const [lost,alsoLost]=step(fixed.remaining)
    assert.equal(lost.phase,'lost')
    assert.equal(lost.night.reveal,works[i].mate)
    assert.equal(alsoLost.night.reveal,lost.night.reveal)
    assert.throws(()=>act(1,'restart'),GameError)
    const lobby=act(0,'restart')
    assert.equal(lobby.night.round,2)
    assert.equal(lobby.partner.name,'Violet')
    assert.deepEqual(lobby.night.log,[])
    noSpoilers(act(0,'start'))
    assert.equal(g.night.traitor,(i+1)%3)
  }
})
test('a human at the panel prevents tampering and a hold has a short lease even for two people',()=>{
  const {act,step,wait,g,see}=shift()
  act(0,'start')
  const [x,z]=panelSpot(1,-.82)
  act(1,{type:'go',x,z})
  step(21000)
  assert.equal(see().night.cuts,0)
  assert.equal(g.night.checks[0].last,1)
  act(1,{type:'go',x:0,z:.9})
  wait(v=>v.night.fault!==null,60000)
  for(const id of [0,1])act(id,'repair')
  wait((a,b)=>a.nearby==='repair'&&b.nearby==='repair'&&!a.destination&&!b.destination)
  act(0,'work')
  const [partial]=step(750)
  assert.ok(partial.night.progress>.14 && partial.night.progress<.17)
  const paused=act(1,'pause')
  step(60000)
  assert.deepEqual(see(1),paused)
  act(0,'resume')
  const [again]=step(2000)
  assert.equal(again.night.progress,partial.night.progress)
  wait(a=>a.night.fault===null,1200,()=>{act(0,'work');act(1,'work')})
  assert.equal(see().night.log.at(-1).type,'repair')
  assert.ok(!see().gripping&&!see(1).gripping)
})
test('two clues support deduction, two humans must agree, a correct revocation blocks further sabotage',()=>{
  const {act,wait,repair,step,see,g}=shift(1)
  act(0,'start')
  const vote=(id,job)=>act(id,{type:'vote',job})
  assert.deepEqual(vote(0,'relay').night.votes,[null,null])
  wait(a=>a.night.fault!==null)
  const first=repair(0).night.log.at(-1)
  wait(a=>a.night.fault!==null,62000)
  const second=repair(1).night.log.at(-1)
  assert.deepEqual(first.suspects.filter(s=>second.suspects.includes(s)),['Nico'])
  vote(0,'relay')
  assert.equal(vote(1,'gate').night.barred,null)
  assert.deepEqual(see().night.votes,['relay','gate'])
  const decision=vote(1,'relay')
  noSpoilers(decision)
  assert.equal(decision.night.barred,'relay')
  assert.equal(vote(0,'gate').night.barred,'relay')
  for (let i=0;i<42;i++) {
    step(1000)
    assert.equal(g.night.checks[1].box,null)
  }
  assert.equal(see().night.cuts,2)
})
test('calling a deckhand away from an inspection frees that panel',()=>{
  const {g,act,wait}=shift()
  act(0,'start')
  wait(()=>g.night.checks[0].box!==null)
  act(1,{type:'join',job:'gate'})
  assert.equal(g.night.checks[0].box,null)
  assert.equal(g.night.armed,null)
})
test('solo works too and a wrong choice leaves the traitor free to act',()=>{
  const {act,wait,repair,see}=shift(2,true)
  act(0,'start')
  wait(a=>a.night.fault!==null)
  repair(0)
  const wrong=act(0,{type:'vote',job:'gate'})
  assert.equal(wrong.night.barred,'gate')
  wait(a=>a.night.cuts===2,70000)
  noSpoilers(see())
})
test('shared tasks advance once, both see the same lens and a nearby partner can receive it and win',()=>{
  const {act,see,step,wait,repair,jobs}=shift(2)
  act(0,'start')
  act(0,{type:'join',job:'gate'})
  assert.equal(act(1,{type:'join',job:'gate'}).event,'occupied')
  assert.equal(see(1).joined,null)
  jobs()
  assert.equal(see().crew[0].progress,1)
  assert.equal(see(1).crew[1].progress,1)
  act(0,'seek')
  wait(a=>a.carrying)
  assert.ok(see(1).partner.carrying && !see(1).carrying)
  assert.equal(see(1).objective,'escort')
  assert.equal(act(0,'pass').event,'tooFar')
  act(1,'call')
  wait(a=>a.signaled)
  act(1,'meet')
  wait(a=>a.canPass)
  const passed=act(0,'pass')
  assert.ok(!passed.carrying && passed.partner.carrying && see(1).carrying)
  assert.equal(see().lens,null)
  act(1,'seek')
  for (let j=0;j<4 && see().phase!=='won';j++) {
    wait(a=>a.night.fault!==null || a.phase==='won')
    if (see().night.fault!==null) { repair(0); act(1,'seek') }
  }
  const [won,peer]=step(100)
  assert.equal(won.phase,'won')
  assert.equal(peer.phase,'won')
  assert.equal(won.night.reveal,'Luz')
  assert.equal(won.remaining,peer.remaining)
  assert.equal(peer.indoors,true)
  assert.ok(see(0).partner.online)
})
test('losing a connection puts the lens down at its owner and frees assignments without duplicating a seat',()=>{
  const {act,wait,jobs,online,see,board}=shift(2)
  act(0,'start')
  act(1,{type:'join',job:'gate'})
  online(1,false)
  assert.equal(see().suggestion,'gate')
  assert.equal(see().partner.online,false)
  assert.throws(board,GameError)
  online(1,true)
  jobs()
  act(0,'seek')
  const [carrier]=wait(a=>a.carrying)
  online(0,false)
  assert.deepEqual(see(1).lens,[carrier.x,carrier.z])
  assert.equal(see(1).partner.online,false)
  online(0,true)
  assert.equal(see().carrying,false)
  assert.equal(see().nearby,'pickup')
})
test('a seat cannot set the culprit, vote as its teammate, or supply an outcome or clock',()=>{
  const {act,see}=shift()
  act(0,'start')
  const before=see()
  for (const input of [{type:'start',draw:0},{type:'vote',job:'gate',id:1},{type:'vote',job:'Mara'},
    {type:'pass',owner:1},{type:'sabotage'},{type:'repair',time:4},{type:'work',progress:1},{type:'cut'}]) {
    assert.throws(()=>act(0,input),GameError)
  }
  assert.deepEqual(see(),before)
})
