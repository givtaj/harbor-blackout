import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFerry,boardFerry,ferryCommand,ferryView,connection,unseatGuest} from '../ferry/engine.mjs'
import {course,PORT,STARBOARD,doors} from '../public/ferry/chart.js'
import {invitation} from '../public/harbor/invite.js'
import {watchLink,waitForPublication} from '../ferry/tunnel.mjs'

const names=['Skipper','Peach','Cliff','Tern']
function create(role=0){
  let now=1000,selecting=false
  const g=createFerry(now,n=>selecting&&n===5?role:0)
  for(const name of names.slice(1))boardFerry(g,name,now)
  selecting=true
  const act=(id,type,extra={})=>ferryCommand(g,{type,...extra},now,id)
  const view=id=>ferryView(g,now,id)
  const tick=ms=>{now+=ms;return view(0)}
  const online=(id,value)=>connection(g,id,value,now)
  function start(){
    act(0,'start')
    for(const c of g.crew)c.think=Infinity
    g.dogs=[];g.nextPack=g.nextDrift=g.nextFront=Infinity
  }
  return {g,act,view,tick,online,start,now:()=>now}
}
const set=(a,pos,zone='ship')=>Object.assign(a,{zone,pos:[...pos]})
const ids=[0,1,2,3]

test('Every seat has the same opening information across all five draws and a distinct search route',()=>{
  let original
  for(let role=0;role<5;role++){
    const {g,start,view,act,now}=create(role)
    assert.throws(()=>boardFerry(g,'Fifth',now()),/four/)
    for(const id of [1,2,3])assert.throws(()=>act(id,'start'),/host/)
    start()
    const seats=ids.map(view)
    assert.deepEqual(seats.map(s=>s.id),ids)
    assert.deepEqual(seats.map(s=>s.host),[true,false,false,false])
    assert.equal(new Set(seats.map(s=>course(s).title)).size,4)
    for(const s of seats){
      assert.equal(s.teammates.length,3)
      assert.deepEqual(s.crew.map(c=>c.id),[4,5,6,7,8])
      assert.equal(new Set([s,...s.crew,...s.teammates].map(p=>p.id)).size,9)
      assert.doesNotMatch(JSON.stringify(s),/"(mole|verdict|traitor|plot|stolen|bait|goal|draw|token|log|calls)":/)
    }
    assert.equal(g.mole,4+role)
    if(original)assert.deepEqual(seats,original)
    else original=seats
  }
})

test('Unseating the middle guest leaves the fourth runner in control even with open seats',()=>{
  const {g,start,view,act,tick,now}=create()
  unseatGuest(g,now(),1);unseatGuest(g,now(),2)
  assert.deepEqual(g.runners.map(p=>p.id),[0,3])
  assert.equal(view(3).partner.id,0)
  const before=view(3)
  start()
  act(3,'move',{dir:[0,1],run:true});tick(220)
  assert.ok(view(3).z>before.z+.3)
  assert.equal(view(3).name,'Tern')
  assert.equal(view(0).partner.name,'Tern')
  assert.throws(()=>act(3,'reset'),/host/)
  act(0,'reset')
  assert.equal(boardFerry(g,'Guest',now()),1)
  assert.deepEqual(g.runners.map(p=>p.id),[0,1,3])
})

test('The fourth runner can carry the third. A disconnect drops cargo, ends carrying and preserves the rescue deadline',()=>{
  const {g,start,view,act,tick,online}=create()
  start()
  const [, ,p,q]=g.runners
  set(p,[1,0]);set(q,[.4,0]);q.bag=['cell']
  p.hp=0;p.down=37000
  act(3,'carry')
  assert.equal(q.lift,2);assert.equal(p.carried,3)
  tick(1000)
  assert.equal(p.down,37800)
  online(3,false)
  assert.equal(p.carried,null);assert.equal(q.lift,null)
  assert.equal(g.loot.filter(l=>l.zone==='ship'&&l.item==='cell').length,1)
  assert.equal(view(0).marks[0].name,p.name)
  online(3,true)
  act(3,'use')
  assert.equal(view(3).action,'Revive Cliff')
  online(2,false)
  tick(3000)
  assert.equal(p.hp,0)
  assert.equal(view(3).marks.length,0)
  assert.doesNotMatch(view(3).action||'',/Revive/)
  online(2,true)
  assert.equal(view(3).marks[0].name,p.name)
  online(2,false)
  tick(34000)
  online(2,true)
  assert.ok(view(2).out)
  assert.ok(view(2).spectating)
})

test('An eliminated player can change views, without acquiring any player gear, authority or private notes',()=>{
  const {start,g,act,view,online}=create()
  start()
  g.runners[3].out=true
  g.runners[1].bag=['tools','cell']
  g.runners[1].suspicion=6
  g.runners[1].rounds=8
  g.runners[1].messages.push({from:'Seen',text:'private clue'})
  set(g.runners[1],[.5,.4])
  assert.equal(view(3).watchingId,0)
  act(3,'spectate')
  const s=view(3)
  assert.equal(s.watchingId,1)
  assert.ok(s.teammates.find(m=>m.id===1).zone==='ship')
  assert.deepEqual(s.bag,[])
  assert.equal(s.suspicion,null)
  assert.equal(s.ammo,2)
  assert.doesNotMatch(JSON.stringify(s),/private clue/)
  assert.equal(s.action,null)
  act(3,'use');act(3,'call')
  assert.equal(view(0).marks.length,0)
  act(3,'spectate')
  assert.equal(view(3).watchingId,2)
  online(2,false)
  assert.equal(view(3).watchingId,0)
  online(0,false)
  assert.equal(view(3).watchingId,1)
  online(1,false)
  assert.equal(view(3).spectating,false)
})

test('Two different players must cast off while connected allies remain. An unguarded traitor can still win',()=>{
  for(const secured of [true,false]){
    const {start,g,act,view,tick}=create(4)
    start()
    g.light=true;g.fuel=2;g.security=secured
    set(g.crew[4],[2,1])
    set(g.runners[2],PORT)
    set(g.runners[3],[-1,-1])
    act(2,'use');tick(1200)
    assert.equal(view(3).lines[0].by,'Cliff')
    set(g.runners[2],STARBOARD)
    act(2,'use');tick(1200)
    assert.equal(view(3).departure,0)
    set(g.runners[3],PORT)
    act(3,'use');tick(1200)
    assert.ok(view(0).departure>0)
    assert.deepEqual(view(1).lines.map(l=>l.by),['Tern','Cliff'])
    tick(8500)
    const result=view(0).verdict
    assert.equal(view(3).phase,secured?'won':'lost')
    assert.equal(result.traitor,'Sira')
    assert.deepEqual(result.calls.map(c=>c.by),names)
    assert.deepEqual(result.escaped,secured?['Cliff','Tern']:[])
    for(const id of ids)assert.deepEqual(view(id).verdict,result)
  }
})

test('When the last active seat is the fourth, it can cast off solo',()=>{
  const {start,g,online,act,tick,view}=create()
  start()
  g.light=true;g.fuel=2
  for(const i of [0,1,2])online(i,false)
  set(g.runners[3],PORT)
  act(3,'use');tick(1100)
  assert.ok(view(3).lines[0].ms>15000)
  set(g.runners[3],STARBOARD)
  act(3,'use');tick(10500)
  assert.equal(view(3).phase,'won')
  assert.deepEqual(view(3).verdict.escaped,['Tern'])
})

test('The larger invite matrix accommodates a long Cloudflare name and the whole link fragment',()=>{
  const rows=invitation('a'.repeat(106),true)
  assert.equal(rows.length,37)
  assert.ok(rows.every(row=>row.length===37&&row.every(cell=>typeof cell==='boolean')))
  assert.throws(()=>invitation('a'.repeat(107),true),RangeError)
  assert.equal(invitation('http://127.0.0.1:4177/ferry#ABCDEFG').length,29)
})

test('A temporary route outage suspends copying the link until the same HTTPS path comes back',async()=>{
  const controller=new AbortController()
  // A single positive probe during a flaky connection must not restore copying.
  const results=[true,false,false,true,false,true,true]
  const changes=[]
  await watchLink('https://ferry.test',controller.signal,up=>changes.push(up),
    async base=>{assert.equal(base,'https://ferry.test');return results.shift()},
    async ()=>{if(!results.length)controller.abort()})
  assert.deepEqual(changes,[false,true])
})

test('The crew can coordinate with short radio calls but cannot forge their source or free-form text',()=>{
  const {start,act,view,tick}=create()
  start()
  act(3,'signal',{key:'fuel'})
  for(const id of ids){
    const first=view(id).messages[0]
    assert.equal(first.from,'Tern')
    assert.equal(first.text,'I’ll get fuel.')
    assert.equal(view(id).radioWait,id===3?3000:0)
  }
  act(3,'signal',{key:'wait'})
  assert.equal(view(2).messages[0].text,'I’ll get fuel.')
  act(2,'signal',{key:'light'})
  assert.equal(view(0).messages[0].from,'Cliff')
  assert.throws(()=>act(3,'signal',{key:'bow',from:'Pilot'}))
  for(const key of [0,null,['bow'],'toString','__proto__','unlisted'])assert.throws(()=>act(3,'signal',{key}))
  tick(3001)
  act(3,'signal',{key:'wait'})
  assert.equal(view(2).messages[0].text,'Wait for me.')
})

test('A delayed question cannot take a guest through a door or undo a job already started',()=>{
  const {g,start,view,act}=create()
  start()
  const a=g.runners[3]
  const east=doors.find(d=>d.id==='east')
  set(a,east.pos,'quay')
  const prompt=view(3).action
  assert.match(prompt,/Enter Tunnel east/)
  act(3,'use',{expected:'Question Luz'})
  assert.equal(view(3).zone,'quay')
  assert.match(view(3).notice,/action changed/)
  assert.throws(()=>act(3,'use',{expected:{}}))
  act(3,'use',{expected:prompt})
  assert.equal(view(3).zone,'drain')
  set(a,STARBOARD)
  const expected=view(3).action
  assert.match(expected,/Release stern/)
  act(3,'use',{expected})
  act(3,'use',{expected})
  assert.equal(view(3).work,0)
  act(3,'stop')
  assert.equal(view(3).work,null)
})

test('The lobby waits through a long Cloudflare outage, requires two matching pages and stops on close',async()=>{
  const origin='https://crew-test.trycloudflare.com'
  let time=0,probes=0
  const stop=new AbortController()
  const simulated={
    clock:()=>time,
    pause:async ms=>{time+=ms},
    request:async url=>{
      if(url.startsWith('https://cloudflare-dns.com/'))return Response.json({Status:0,Answer:[{type:1}]})
      assert.equal(url,origin+'/')
      if(time<25*60_000)return new Response('Unavailable',{status:530})
      probes++
      return new Response(probes===2?'Starting…':'<script src="/ferry/boarding.js"></script>')
    }
  }
  assert.equal(await waitForPublication(origin,stop.signal,{...simulated,timeout:8500}),false)
  assert.equal(time,8500)
  assert.equal(await waitForPublication(origin,stop.signal,simulated),true)
  assert.equal(probes,4)
  assert.ok(time>25*60_000)
  const cancel=async()=>stop.abort()
  assert.equal(await waitForPublication(origin,stop.signal,{...simulated,pause:cancel}),false)
  assert.equal(probes,5)
})
