import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {GameError} from '../engine.mjs'
import {gameServer} from '../server.mjs'
import {createFerry,boardFerry,ferryCommand,ferryView,connection,unseatGuest} from '../ferry/engine.mjs'
import {TANK,TOWER,HOME,DOCK,NORTH,PORT,STARBOARD,bridges,caches,doors,onFloor,sight,tideAt,course} from '../public/ferry/chart.js'
import {distance,pierZ} from '../public/harbor/terrain.js'
import {edgePoint} from '../public/ferry/display.js'

function run({pair=true,mole=0,live=false}={}) {
  let now=1000,role=false
  const g=createFerry(now,n=>role&&n===5?mole:0)
  if(pair)boardFerry(g,'Sun',now)
  const act=(type,more={},id=0)=>ferryCommand(g,{type,...more},now,id)
  const view=(id=0)=>ferryView(g,now,id)
  const tick=ms=>{now+=ms;return view()}
  const set=(p,pos,zone='quay')=>Object.assign(p,{pos:[...pos],zone,path:[],dir:[0,0],job:null,speed:0})
  role=true
  act('start')
  if(!live) {
    // Isolate individual rules at explicit coordinates. The browser test
    // uses every real actor and reaches the deck by walking through doors.
    for(const c of g.crew)c.think=Infinity
    g.dogs=[];g.nextPack=g.nextDrift=g.nextFront=Infinity
  }
  return {g,act,view,tick,set,now:()=>now,a:g.runners[0],b:g.runners[1]}
}
function noSecrets(s) {
  const hidden=['mole','traitor','stolen','draw','plot','bait','watch','seen','inventory','reportAt','goal',
    'token','seat','armed','nextPack','nextDrift','charges','followUntil','witnessed','verdict','log','calls']
  for(const key of hidden)assert.ok(!JSON.stringify(s).includes('"'+key+'":'),key)
  for(const b of [...s.crew,...s.teammates,s.partner].filter(Boolean)) {
    assert.ok(!('bag' in b||'ammo' in b||'job' in b||'messages' in b))
    if(b.hidden)assert.ok(!('x' in b||'z' in b||'load' in b))
  }
}

test('Ferry has five possible saboteurs and identical public starts for a fixed chart',()=>{
  let original
  for(let mole=0;mole<5;mole++) {
    const {g,view}=run({mole})
    assert.equal(g.mole,g.crew[mole].id)
    const s=view()
    assert.equal(s.crew.length,5)
    noSecrets(s);noSecrets(view(1))
    assert.ok(s.loot.every(l=>l.item===null))
    if(original)assert.deepEqual(s,original)
    original=s
  }
})

test('All entrances, caches and working positions lie on their own floors',()=>{
  for(const [zone,x,z] of caches)assert.ok(onFloor(zone,[x,z]),zone+' '+x+','+z)
  for(const {pos,zone,back} of doors) {
    assert.ok(onFloor('quay',pos))
    assert.ok(onFloor(zone,back))
  }
  for(const p of [HOME,TOWER,TANK,DOCK])assert.ok(onFloor('quay',p))
  for(const p of [PORT,STARBOARD])assert.ok(onFloor('ship',p))
  assert.equal(sight('quay',[6.5,-1],[9,-1]),false)
  assert.equal(sight('quay',[6.5,1],[9,1]),true)
  const x=createFerry(0,()=>0), y=createFerry(0,n=>n-1)
  for(const g of [x,y])ferryCommand(g,{type:'start'},0)
  assert.notDeepEqual(x.loot,y.loot)
  assert.notDeepEqual([...x.broken],[...y.broken])
})

test('Direction markers stay on screen for distant targets and behind-camera projections',()=>{
  for(const [w,h,touch] of [[320,568,true],[568,320,true],[896,1240,false],[1280,800,false]]) {
    for(let i=0;i<64;i++){
      const dx=100000*Math.sin(i),dy=100000*Math.cos(i)
      const [x,y]=edgePoint(w,h,dx,dy,touch)
      assert.ok(x>=50&&x<=w-50&&y>=85&&y<=h-100)
      assert.ok(Math.abs((x-w/2)*dy-(y-h/2)*dx)<1e-6)
      assert.ok((x-w/2)*dx+(y-h/2)*dy>0)
    }
  }
})

test('A tap just inside a shelf walks around it and a distant miss gives an indoor hint',()=>{
  const {a,act,set,tick,view}=run()
  set(a,doors[1].back,'store')
  act('go',{pos:[24,24]})
  assert.equal(view().notice,'Choose an open spot on the floor.')
  assert.equal(a.path.length,0)
  const tap=[3,0]
  assert.ok(!onFloor('store',tap))
  act('go',{pos:tap})
  assert.ok(!view().notice)
  assert.ok(a.path.length>1)
  assert.deepEqual(a.pos,doors[1].back)
  for(let i=0;i<100&&a.path.length;i++){
    tick(50)
    assert.ok(onFloor('store',a.pos))
  }
  assert.ok(a.pos[0]>tap[0]&&distance(a.pos,tap)<.5)
  act('go',{pos:[6.75,0]})
  tick(1600)
  assert.ok(a.pos[0]>6&&onFloor('store',a.pos))
})

test('First routes split two players, guide solo to supplies and never inspect a hidden item',()=>{
  const {g,a,b,view,set}=run()
  assert.deepEqual(course(view()).pos,doors[3].pos)
  assert.deepEqual(course(view(1)).pos,doors[1].pos)
  assert.deepEqual(course(run({pair:false}).view()).pos,doors[1].pos)
  set(b,doors[1].back,'store')
  assert.deepEqual(view(1).loot,[])
  const search=course(view(1))
  assert.ok(onFloor('store',search.pos))
  assert.notDeepEqual(search.pos,doors[1].back)
  for(const item of g.loot)item.item='food'
  assert.deepEqual(course(view(1)),search)
  set(b,search.pos,'store')
  assert.ok(view(1).loot.length)
  assert.ok(view(1).loot.some(l=>distance(l.pos,course(view(1)).pos)<.01))
  a.bag=['cell']
  assert.deepEqual(course(view()).pos,TOWER)
  a.bag=['fuel']
  assert.deepEqual(course(view()).pos,TANK)
  g.light=true;g.fuel=2;g.storm=480000;g.north=true
  assert.deepEqual(course(view()).pos,NORTH)
  set(a,[0,0],'ship');set(b,[0,0],'ship')
  assert.deepEqual(course(view()).pos,PORT)
  assert.deepEqual(course(view(1)).pos,STARBOARD)
  g.lines[0]={id:0,until:3100}
  assert.equal(course(view()),undefined)
  assert.deepEqual(course(view(1)).pos,STARBOARD)
})

test('Routes rotate after a visit, stay private, and offer visible salvage even with a full pack',()=>{
  const {a,g,set,act,tick,view}=run()
  set(a,doors[3].pos)
  act('use');tick(800)
  assert.equal(a.zone,'drain')
  assert.deepEqual(view().roomsVisited,['drain'])
  assert.deepEqual(view(1).roomsVisited,[])
  a.bag=['fuel','tools','food']
  set(a,doors[2].back,'drain')
  assert.deepEqual(course(view()).pos,doors[3].back)
  set(a,doors[3].back,'drain')
  act('use');tick(800)
  assert.equal(a.zone,'quay')
  a.bag=['tools','tools','food']
  assert.deepEqual(course(view()).pos,doors[0].pos)
  g.storm=358000
  const q=[9.27,-5.88]
  g.loot.push({zone:'quay',pos:q,id:++g.serial,item:'fuel',closed:false})
  const visible=course(view())
  assert.deepEqual(visible.pos,q)
  assert.match(visible.tip,/pocket/)
  act('reset')
  assert.deepEqual(view().roomsVisited,[])
})

test('A suspect call needs a real notebook entry, takes radio time and never confirms a role',()=>{
  let first
  for(const mole of [0,1]) {
    const {g,a,b,act,tick,view,set}=run({mole})
    set(b,doors[1].back,'store')
    const firstId=g.crew[0].id
    for(const input of [{},{note:0},{note:3},{note:String(firstId)},{note:9},{note:firstId,by:'Sun'}])
      assert.throws(()=>act('flag',input),GameError)
    tick(40)
    assert.ok(a.sightings.has(firstId))
    assert.ok(!b.sightings.has(firstId))
    assert.throws(()=>act('flag',{note:firstId},1),GameError)
    act('flag',{note:firstId})
    assert.equal(view().suspicion,firstId)
    assert.equal(view(1).suspicion,null)
    assert.match(view(1).messages[0].text,/suspect Inés/)
    assert.equal(view(1).crew[0].hidden,true)
    assert.equal(g.crew[0].cuffed,false)
    noSecrets(view());noSecrets(view(1))
    if(first)assert.deepEqual(view(),first)
    first=view()
    act('flag',{note:firstId})
    assert.equal(view().suspicion,firstId)
    tick(3050);act('flag',{note:firstId})
    assert.equal(view().suspicion,null)
    assert.match(view(1).messages[0].text,/take back/)
    tick(3050);act('flag',{note:firstId})
    g.storm=599999
    const end=tick(1)
    assert.deepEqual(end.verdict.calls,[{by:'Skipper',suspect:'Inés'},{by:'Sun',suspect:null}])
    assert.equal(end.verdict.traitor,g.crew[mole].name)
    assert.deepEqual(end.verdict,view(1).verdict)
    act('reset')
    assert.equal(view().suspicion,null)
    assert.deepEqual(view().sightings,[])
    assert.deepEqual(g.log,[])
    noSecrets(view())
  }
})

test('Eliminated seat follows the surviving viewpoint without their inputs, notebook or inventory',()=>{
  const {a,b,g,set,act,tick,view,now}=run()
  set(b,doors[1].back,'store')
  b.bag=['tools','cell'];b.rounds=5
  b.sightings.set(3,{where:'private',t:0})
  a.down=5;a.hp=0
  const watching=tick(50)
  const living=view(1)
  assert.equal(watching.spectating,true)
  assert.equal(watching.partner.zone,'store')
  assert.deepEqual(watching.loot,living.loot)
  assert.deepEqual(watching.crew,living.crew)
  assert.ok(!JSON.stringify(watching).includes('private'))
  assert.equal(watching.action,null)
  assert.deepEqual(watching.bag,[])
  assert.equal(watching.ammo,2)
  noSecrets(watching)
  act('use');act('call');act('go',{pos:[0,1],run:true})
  assert.deepEqual(a.path,[])
  assert.deepEqual(b.path,[])
  assert.equal(b.job,null)
  assert.ok(!view(1).messages.some(m=>m.text.startsWith('Help at')))
  connection(g,1,false,now())
  assert.equal(view().spectating,false)
  assert.equal(view().partner.hidden,true)
  connection(g,1,true,now())
  assert.equal(view().spectating,true)
  g.light=true;g.fuel=2;g.storm=492000;g.security=true
  set(b,PORT,'ship');act('use',{},1);tick(1000)
  set(b,STARBOARD,'ship');act('use',{},1);tick(1000)
  const result=tick(8500)
  assert.equal(result.phase,'won')
  assert.deepEqual(result.verdict.escaped,['Sun'])
  assert.ok(result.verdict.left.includes('Skipper'))
  assert.ok(result.verdict.log.some(e=>e.kind==='loss'&&e.text.includes('Skipper')))
  assert.deepEqual(result.verdict,view(1).verdict)
})

test('Client cannot provide identities, inventory, combat results, movement distance or a clock',()=>{
  const {act,view}=run()
  const before=view()
  for(const [kind,params] of [['shoot',{target:2}],['use',{time:1}],['move',{dir:[Infinity,1],run:true}],
    ['go',{pos:['3',1]}],['go',{pos:[1,1],run:1}],['move',{dir:[0,1]}],['cuff',{id:4}],['attack',{damage:20}],
    ['throw',{slot:-1}],['item',{slot:3}],['win',{}],['__proto__',{}]])assert.throws(()=>act(kind,params),GameError)
  assert.throws(()=>act('reset',{},1),GameError)
  assert.deepEqual(view(),before)
})

test('A search takes time, cannot be duplicated and reveals no other inventory',()=>{
  const {act,tick,view,a,b,set}=run()
  assert.equal(view().action,'Search case')
  act('use');act('use',{},1)
  assert.ok(tick(300).work>.5)
  tick(245)
  assert.equal(a.bag.length+b.bag.length,1)
  assert.equal(a.bag[0],'tools')
  noSecrets(view(1))
  assert.equal(view(1).bag.length,0)
  act('drop',{slot:0});assert.equal(a.bag.length,0)
  assert.ok(view().loot.some(l=>l.item==='tools'))
  act('use',{},1)
  assert.deepEqual(b.bag,['tools'])
  set(a,[-3.54,.88]);act('use');tick(220)
  act('move',{dir:[-1,0],run:false});tick(350)
  assert.equal(a.bag.length,0)
  assert.equal(view().work,null)
})

test('A full pocket can be swapped only for the same opened, reachable item, including at a door',()=>{
  const {g,a,b,act,tick,view,set}=run()
  a.bag=['fuel','food','aid']
  const caseAtSpawn=g.loot[0]
  assert.equal(view().swap,null)
  assert.equal(view().action,'Search case')
  assert.throws(()=>act('swap',{offer:caseAtSpawn.id,slot:3}),GameError)
  assert.throws(()=>act('swap',{offer:caseAtSpawn.id,item:'tools',slot:1}),GameError)
  act('swap',{offer:caseAtSpawn.id,slot:1})
  assert.ok(caseAtSpawn.closed)
  act('use');tick(660)
  const offer=view().swap
  assert.deepEqual(offer,{id:caseAtSpawn.id,item:'tools',primary:true})
  assert.equal(view(1).swap,null)
  act('use',{},1)
  assert.deepEqual(b.bag,['tools'])
  act('swap',{offer:offer.id,slot:1})
  assert.deepEqual(a.bag,['fuel','food','aid'])
  const door=doors[1].pos
  set(a,door);set(b,door);act('drop',{slot:0},1)
  const next=view().swap
  assert.ok(!next.primary)
  assert.equal(view().action,'Enter Salt warehouse')
  act('swap',{offer:offer.id,slot:1})
  assert.deepEqual(a.bag,['fuel','food','aid'])
  set(a,TOWER)
  act('swap',{offer:next.id,slot:1})
  assert.deepEqual(a.bag,['fuel','food','aid'])
  set(a,door);act('swap',{offer:next.id,slot:1})
  assert.deepEqual(a.bag,['fuel','tools','aid'])
  assert.ok(view().loot.some(l=>l.item==='food'&&l.pos[0]===door[0]))
  assert.ok(!g.loot.some(l=>l.id===next.id))
  assert.equal(view().zone,'quay')
  noSecrets(view());noSecrets(view(1))
})

test('Move input expires, sprint drains energy and a broken pier has a real detour',()=>{
  const {g,act,tick,view,a,set}=run()
  set(a,[.17,.82])
  act('move',{dir:[-20,0],run:true})
  const first=tick(350)
  assert.ok(first.energy<100&&first.x< -1.55)
  tick(1000)
  assert.ok(Math.abs(view().x-first.x)<.28)
  const [x,z]=bridges[0].pos
  assert.ok(g.broken.has(0))
  set(a,[x-1.6,pierZ(x-1.6)])
  for(let i=0;i<6;i++) {
    act('move',{dir:[1,0],run:true});tick(250)
    assert.ok(distance(a.pos,[x,z])>bridges[0].radius)
  }
  assert.ok(a.pos[0]<x)
  a.bag=['tools'];act('use');tick(2160)
  assert.ok(!g.broken.has(0))
  act('go',{pos:[x+1.6,pierZ(x+1.6)]});tick(1800)
  assert.ok(a.pos[0]>x+1)
})

test('The tunnel actually connects shores. Furniture and fog hide people, cases and movements',()=>{
  const {g,a,b,act,tick,set,view}=run()
  set(a,doors[3].pos)
  act('use');tick(510)
  assert.equal(a.zone,'drain')
  assert.equal(view(1).partner.hidden,true)
  assert.ok(!view(1).loot.some(p=>view().loot.some(z=>z.id===p.id)))
  act('go',{pos:doors[2].back,run:true});tick(4700)
  act('use')
  assert.deepEqual(a.pos,doors[2].pos)
  set(a,[-6,.4]);set(b,[4.15,1.14])
  assert.equal(view().partner.name,'Sun')
  assert.ok(!view().partner.hidden)
  g.storm=120000
  assert.ok(view().partner.hidden)
  set(b,[6.68,-1]);set(a,[9,-1])
  assert.ok(view().partner.hidden)
  set(b,[11,-1]);assert.ok(!view().partner.hidden)
})

test('Sightings remember only what a player saw. Custody and release are shared without revealing roles',()=>{
  const {g,a,b,set,act,tick,view}=run()
  const p=g.crew[1]
  set(a,[-1.2,.72]);set(p,[-.5,.72]);set(b,PORT,'ship')
  for(const other of g.crew.filter(c=>c!==p))set(other,TOWER)
  p.bag=['fuel'];tick(500)
  const observation=(id=0)=>view(id).sightings.find(m=>m.id===p.id)
  const memory=observation()
  assert.equal(memory.note,'with fuel')
  assert.equal(observation(1),undefined)
  set(p,STARBOARD,'ship');p.bag=[];tick(1000)
  assert.deepEqual(observation(),memory)
  assert.equal(view().crew.find(c=>c.id===p.id).hidden,true)
  set(b,[...STARBOARD],'ship');tick(800)
  assert.notEqual(observation(1).where,memory.where)
  act('cuff',{},1);tick(1000)
  assert.equal(observation().note,'held')
  assert.ok(distance(p.pos,STARBOARD)<1)
  assert.deepEqual(view().detention,{pos:p.pos,zone:'ship'})
  act('cuff',{},1);tick(1000)
  assert.equal(observation().note,'released')
  assert.equal(view().detention,null)
  noSecrets(view());noSecrets(view(1))
})

test('Teammates restraining or releasing the same suspect together complete the intended action once',()=>{
  const {g,a,b,act,tick,view,set}=run()
  set(a,[-1,0],'ship');set(b,[1,0],'ship')
  set(g.crew[0],[0,0],'ship')
  for(const name of ['Inés',null]) {
    act('cuff');tick(250);act('cuff',{},1)
    tick(1100)
    assert.equal(view().cuffedName,name)
    assert.equal(view(1).cuffedName,name)
    assert.equal(g.log.length,name?1:2)
    noSecrets(view(1))
  }
})

test('Opening shutters from both sides spends one kit and a dropped kit cannot speed up prying',()=>{
  const {g,a,b,set,act,tick}=run()
  const d=doors[0]
  set(a,d.back,d.zone);set(b,d.pos)
  g.locked.add(d.zone)
  a.bag=['tools'];b.bag=['tools']
  act('use');act('drop',{slot:0});tick(925)
  assert.ok(g.locked.has(d.zone))
  act('collect')
  assert.deepEqual(a.bag,['tools'])
  act('use');act('use',{},1);tick(950)
  assert.ok(!g.locked.has(d.zone))
  assert.equal(a.bag.length+b.bag.length,1)
})

test('Jammed shutters can be opened from outside and the flooded shelter hurts',()=>{
  const {g,a,b,set,act,tick,view}=run()
  g.storm=242000
  set(a,doors[0].pos);set(b,[-14.28,1.35])
  act('use');tick(500)
  assert.equal(a.zone,'house')
  assert.equal(view().action,'Pry shutters open')
  b.bag=['tools'];act('use',{},1);tick(950)
  assert.equal(b.bag.length,0)
  assert.ok(view().action.startsWith('Exit'))
  act('use');assert.equal(a.zone,'quay')
  set(a,HOME);g.storm=361000
  const start=a.hp;tick(1900);assert.ok(a.hp<start)
})

test('A dropped supply at a doorway or a signal post can be collected without leaving or spending a flare',()=>{
  const {g,a,act,set,view}=run()
  g.light=true;g.fuel=2
  for(const pos of [doors[0].pos,TOWER]){
    set(a,pos);a.bag=['tools']
    act('drop',{slot:0})
    assert.match(view().action,/Enter|Call early/)
    assert.equal(view().collect,'Take Tools')
    assert.throws(()=>act('collect',{id:7}),GameError)
    act('collect')
    assert.deepEqual(a.bag,['tools'])
    assert.equal(a.zone,'quay')
    assert.equal(a.rounds,2)
    assert.equal(g.boost,false)
  }
})

test('A breaker projects a real lane. The first crest strikes once, and a timed roll avoids it',()=>{
  for(const evade of [true,false]){
    const {g,a,b,act,tick,view,set}=run()
    set(a,[12.62,13.21]);set(b,[15.81,12.42])
    g.storm=239910;g.nextFront=0
    tick(200)
    const f=view().front
    assert.ok(tideAt(f,a.pos).inPath)
    assert.ok(!tideAt(f,b.pos).inPath)
    tick(Math.round(tideAt(f,a.pos).impact-211))
    if(evade)act('dodge',{dir:[1,0]})
    tick(1090)
    assert.equal(a.hp,evade?100:66)
    assert.equal(b.hp,100)
  }
})

test('North wind changes both the real boarding point and the return ramp',()=>{
  const {g,a,act,view,tick,set}=run({pair:false})
  g.draw=n=>n-1;g.storm=239960
  tick(80)
  assert.equal(view().north,true)
  g.storm=490000;g.light=true;g.fuel=2
  set(a,DOCK)
  assert.notEqual(view().action,'Board ferry')
  set(a,NORTH)
  assert.equal(view().action,'Board ferry')
  act('use');tick(800)
  assert.equal(a.zone,'ship')
  act('use');assert.deepEqual(a.pos,NORTH)
})

test('The sea pulls the runner off the road. Rope needs range and time, and can be interrupted',()=>{
  const {g,a,b,act,tick,set,view}=run()
  set(a,[0,.2]);set(b,[3.55,.7])
  g.storm=250000;g.pulse=1000
  tick(1100)
  assert.equal(a.wet,true)
  assert.ok(!onFloor('quay',a.pos))
  const pin=view(1).marks.find(m=>m.name===a.name)
  assert.ok(onFloor('quay',pin.pos))
  assert.equal(pin.ms,view().down)
  assert.ok(view(1).messages.some(m=>m.text.startsWith('Overboard at '+view().area)))
  act('call')
  assert.equal(view(1).messages[0].text,'Help at '+view().area+'!')
  assert.match(view(1).action,/Throw line/)
  act('use',{},1);tick(600)
  assert.ok(view().effects.some(e=>e.kind==='rope'))
  act('move',{dir:[.8,0],run:false},1);tick(720)
  assert.equal(a.wet,true)
  act('use',{},1);tick(1300)
  assert.ok(a.hp>0&&!a.wet&&!a.down)
  assert.ok(!view(1).marks.some(m=>m.name===a.name))
  assert.ok(distance(a.pos,b.pos)<1)
  assert.ok(onFloor('quay',a.pos))
})

test('One can carry, release, and spend a real medkit to revive. Wrong pocket never creates equipment',()=>{
  const {a,b,g,act,tick,view,set}=run()
  set(a,[-4,.81]);set(b,[-4.7,.81])
  a.down=18000;a.hp=0;b.bag=['aid']
  act('carry',{},1)
  act('move',{dir:[1,0],run:true},1);tick(270)
  assert.equal(a.carried,b.id)
  assert.ok(distance(a.pos,b.pos)<.11)
  assert.ok(!view().marks.some(m=>m.name===a.name))
  act('carry',{},1)
  assert.deepEqual(view().marks.find(m=>m.name===a.name).pos,a.pos)
  act('use',{},1);tick(930)
  assert.equal(a.hp,85);assert.equal(b.bag.length,0)
  assert.equal(view().down,0)
  act('build',{},1);assert.equal(g.traps.length,0)
})

test('Flares and swings respect aiming, windup and ammo, dodge avoids an incoming surge',()=>{
  const {g,a,set,act,tick}=run({live:true})
  for(const p of g.crew)p.think=Infinity
  set(a,[.1,.86])
  act('attack',{dir:[1,0]})
  assert.equal(g.dogs[0].hp,60)
  tick(650);act('attack',{dir:[-1,0]})
  assert.equal(g.dogs[0].hp,26)
  tick(670);act('shoot',{dir:[-1,0]});act('shoot')
  assert.equal(a.rounds,1)
  tick(520)
  assert.equal(g.dogs.length,0)
  assert.ok(g.effects.some(e=>e.kind==='fire'))
  act('shoot',{dir:[1,0]});tick(800);act('shoot')
  assert.equal(a.rounds,0)
  const hp=a.hp
  g.storm=249000;g.pulse=g.t+160
  act('dodge',{dir:[-1,0]});tick(220)
  assert.equal(a.hp,hp);assert.equal(a.down,0)
  assert.ok(a.energy<90)
})

test('A thrown resource can be caught by a crewmate, missed equipment lands on a walkable surface',()=>{
  const {g,a,b,set,act,tick}=run()
  a.bag=['cell','aid']
  set(a,[-6,.96]);set(b,[-2.8,.96])
  act('throw',{slot:0,dir:[1,0]});tick(750)
  assert.deepEqual(b.bag,['cell'])
  act('throw',{slot:0,dir:[0,-1]});tick(810)
  assert.equal(a.bag.length,0)
  assert.ok(onFloor('quay',g.loot.at(-1).pos))
  assert.equal(g.loot.at(-1).item,'aid')
})


test('Tools have distinct costs. Snares catch loyal people too, and only the door blocks the workshop',()=>{
  const {g,a,act,set,tick,view}=run()
  a.bag=['tools','tools','tools']
  set(a,[7.1,1.08]);act('build')
  assert.ok(view().door>0)
  act('move',{dir:[1,0],run:false});tick(320)
  assert.ok(a.pos[0]<7.54)
  act('use');tick(1180)
  assert.equal(view().door,0)
  set(a,HOME);act('build')
  assert.equal(a.rounds,5)
  set(a,[-6.3,.25]);act('build')
  assert.equal(a.bag.length,0);assert.equal(g.traps.length,1)
  set(g.crew[1],[-6.27,.39]);tick(80)
  assert.ok(g.crew[1].stun>g.t)
  assert.equal(g.traps.length,0)
})

test('Unseen theft needs a real journey and a work window. An eyewitness can call it in',()=>{
  const {g,act,tick,view,set,a,b}=run()
  const thief=g.crew[0]
  set(a,HOME);set(b,TOWER)
  set(thief,[14.1,8.52]);set(g.crew[2],[14.12,12.41]);set(g.crew[4],[7.23,-10.93])
  g.fuel=2;g.plot=0;thief.think=0
  tick(700)
  assert.equal(g.fuel,2)
  assert.ok(thief.pos[1]>9)
  tick(1200)
  assert.equal(thief.job?.kind,'sabotage')
  assert.ok(view().crew[0].hidden)
  noSecrets(view())
  tick(2600)
  assert.equal(g.fuel,1)
  assert.equal(thief.bag[0],'fuel')
  const seen=view().messages.find(m=>m.from==='Luz'&&m.text.includes('Inés'))
  assert.ok(seen)
  tick(3800)
  assert.ok(view().messages.some(m=>m.from==='Inés'&&m.text.includes('Luz')))
  assert.ok(view().messages.every(m=>m.from!=='Seen'))
  assert.throws(()=>act('cuff',{id:thief.id}),GameError)
  noSecrets(view());noSecrets(view(1))
  g.storm=599999
  const {verdict}=tick(1)
  const log=verdict.log
  assert.equal(log[0].kind,'sabotage')
  assert.match(log[0].text,/Inés took a fuel can/)
  assert.ok(log.some(e=>e.kind==='lie'&&e.text.includes('framed Luz')))
  assert.equal(log.at(-1).text,verdict.reason)
  for(const [i,e] of log.entries()) {
    assert.deepEqual(Object.keys(e).sort(),['kind','t','text'])
    if(i)assert.ok(e.t>=log[i-1].t)
  }
  log[0].text='tampered';verdict.calls[0].suspect='changed'
  assert.match(view(1).verdict.log[0].text,/took a fuel can/)
  assert.equal(view().verdict.calls[0].suspect,null)
  act('reset');act('start')
  noSecrets(view())
  assert.deepEqual(g.log,[])
})

test('A watching player deters theft, can interrupt the thief and restrain the wrong person',()=>{
  const {g,a,b,act,tick,view,set}=run()
  const [thief,innocent]=g.crew
  set(a,[11.52,13]);set(b,HOME)
  set(thief,TANK);thief.think=0;g.plot=0;g.fuel=2
  tick(4000)
  assert.equal(g.fuel,2)
  assert.equal(thief.job,null)
  set(a,HOME);tick(1330)
  assert.equal(thief.job?.kind,'sabotage')
  set(a,[11.52,13]);act('push',{dir:[1,0]});tick(960)
  assert.ok(!thief.job&&thief.stun>g.t)
  assert.equal(g.fuel,2)
  set(innocent,[10.82,13.2]);act('cuff');tick(890)
  assert.equal(view().cuffedName,'Nico')
  assert.equal(thief.cuffed,false)
  noSecrets(view())
  set(a,[13.61,12.68])
  act('cuff');tick(860)
  assert.equal(view().cuffedName,'Nico')
  set(a,[...innocent.pos]);assert.equal(view().nearby.name,'Nico')
  act('cuff');tick(920)
  assert.equal(view().cuffedName,null)
})

test('A visible ambush has a windup, hits an isolated target and can be dodged or interrupted',()=>{
  for(const defense of ['stand','dodge','push']) {
    const {g,a,b,act,tick,view,set}=run()
    const p=g.crew[0]
    set(p,[-1.2,.72]);set(a,[0,.72]);set(b,HOME)
    for(const c of g.crew.slice(1))set(c,TOWER)
    g.storm=243000;g.plot=0;p.think=0
    tick(280)
    assert.ok(view().crew[0].wind>600)
    assert.equal(view(1).crew[0].hidden,true)
    if(defense==='dodge')act('dodge',{dir:[1,0]})
    if(defense==='push')act('push',{dir:[-1,0]})
    tick(1000)
    assert.equal(a.hp,defense==='stand'?52:100)
  }
})

test('Simultaneous padlocks consume one kit, leave no trap and still let a teammate add fuel',()=>{
  const {g,a,b,act,tick,view,set}=run()
  a.bag=['tools'];b.bag=['tools','fuel'];g.fuel=1
  set(a,TANK);set(b,TANK)
  const expected=view().build
  assert.match(expected,/Padlock/)
  assert.throws(()=>act('build',{expected:{}}),GameError)
  act('build',{expected});act('build',{expected},1)
  assert.deepEqual(a.bag,[])
  assert.deepEqual(b.bag,['tools','fuel'])
  assert.equal(g.traps.length,0)
  assert.match(view(1).notice,/kept your tools/)
  assert.equal(view(1).padlock,75000)
  act('use',{},1);tick(2000)
  assert.equal(g.fuel,2)
  assert.equal(view().padlock,73000)
  tick(73000)
  assert.equal(view(1).padlock,0)
})

test('A sealed tank resists theft, while a genuine report is private until it is shared',()=>{
  const {g,a,b,act,tick,view,set}=run()
  const [thief]=g.crew
  a.bag=['tools'];g.fuel=2
  set(a,TANK);act('build')
  assert.equal(a.bag.length,0)
  set(a,TOWER);set(b,HOME);set(thief,TANK)
  thief.think=0;g.plot=0
  tick(4000)
  assert.equal(g.fuel,2)
  const p=g.crew[4]
  set(p,[12.65,-16.17])
  p.watch=[{text:'I saw a coat by the ladder.',t:2000}]
  act('use')
  assert.equal(view().action,'Beacon needs one battery')
  set(a,[11.1,-15.73])
  act('use')
  assert.ok(view().messages.some(m=>m.text===p.watch[0].text))
  assert.ok(!view(1).messages.some(m=>m.text===p.watch[0].text))
})

test('The boat call advances weather only and cannot generate supplies or spend both players’ ammo',()=>{
  const {g,a,b,act,tick,set,view}=run()
  set(a,TOWER);set(b,TANK)
  a.bag=['cell'];b.bag=['fuel','fuel']
  act('use');act('use',{},1);tick(1700)
  assert.ok(view().light);assert.equal(view().fuel,1)
  act('use',{},1);tick(1200)
  assert.equal(view().fuel,2)
  act('use');act('use',{},1);tick(2020)
  assert.equal(a.rounds+b.rounds,3)
  const t=g.t,storm=g.storm
  tick(1000)
  assert.equal(g.t-t,1000);assert.equal(g.storm-storm,5000)
  assert.equal(view().level,0)
  tick(25000);assert.equal(view().level,1)
  tick(26000);assert.equal(view().level,2)
  tick(23000);assert.equal(view().level,3)
  tick(23000);assert.equal(view().level,4)
  const before=g.storm;tick(2000)
  assert.equal(g.storm-before,2000)
})

function boarding(options) {
  const match=run(options),{g,a,b,set}=match
  g.fuel=2;g.light=true;g.storm=492000
  set(a,PORT,'ship')
  if(b)set(b,STARBOARD,'ship')
  set(g.crew.find(c=>c.id===g.mole),[2.7,.77],'ship')
  return match
}
test('A free traitor sinks the ferry, including with a wrong arrest. A shield or the correct cuffs saves it',()=>{
  for(const plan of ['ignore','innocent','arrest','shield']){
    const {g,b,act,view,tick}=boarding()
    if(plan==='innocent')g.crew[1].cuffed=true
    if(plan==='arrest'){act('cuff',{},1);tick(850);assert.ok(g.crew[0].cuffed)}
    if(plan==='shield') {
      b.bag=['tools'];act('build',{},1)
      assert.equal(g.security,false);assert.equal(b.bag.length,1)
      b.bag.push('cell');act('build',{},1)
      assert.equal(g.security,true);assert.equal(b.bag.length,0)
    }
    noSecrets(view())
    act('use');act('use',{},1);tick(1100)
    assert.ok(view().departure>0)
    noSecrets(view())
    tick(8300)
    assert.equal(view().phase,['ignore','innocent'].includes(plan)?'lost':'won',plan)
    assert.equal(view().verdict.traitor,'Inés')
    assert.deepEqual(view().verdict,view(1).verdict)
  }
})
test('Either capstan stops departure to allow an arrest and a fresh attempt',()=>{
  for(const id of [0,1]){
    const {g,act,tick,view}=boarding()
    act('use');act('use',{},1);tick(1100)
    assert.equal(view(id).action,'Stop departure')
    act('use',{},id);tick(9500)
    assert.equal(view().phase,'playing')
    assert.ok(!view().departure&&view().lines.every(l=>!l))
    act('cuff',{},1);tick(950)
    assert.equal(g.crew[0].cuffed,true)
    act('use');act('use',{},1);tick(9500)
    assert.equal(view().phase,'won')
  }
})

test('Escaping in a pair requires different players and overlapping timers. Solo can handle both ends',()=>{
  const {g,a,act,view,tick,set}=boarding()
  g.crew[0].cuffed=true
  act('use');tick(1100)
  set(a,STARBOARD,'ship');act('use');tick(1000)
  assert.equal(view().phase,'playing')
  tick(10000);assert.ok(view().lines.every(l=>!l))
  const solo=boarding({pair:false})
  solo.g.crew[0].cuffed=true
  solo.act('use');solo.tick(1050)
  solo.act('go',{pos:STARBOARD});solo.tick(4000)
  solo.act('use');solo.tick(1050)
  solo.tick(8400)
  assert.equal(solo.view().phase,'won')
  assert.deepEqual(solo.view().verdict.escaped,['Skipper'])
})
test('A genuine pump job and an attempted cut look the same until they finish. The pump buys twelve seconds',()=>{
  const watch=(mole)=>{
    const r=boarding({mole})
    for(const c of r.g.crew)r.set(c,c===r.g.crew[0]?[4.25,.78]:[-2,1],'ship')
    r.g.crew[0].think=0
    r.tick(700)
    return r
  }
  const honest=watch(1),liar=watch(0)
  assert.equal(honest.g.crew[0].job.kind,'pump')
  assert.equal(liar.g.crew[0].job.kind,'sabotage')
  assert.deepEqual(honest.view(),liar.view())
  noSecrets(honest.view());noSecrets(liar.view())
  honest.tick(3100);liar.tick(3100)
  assert.ok(honest.view().primed&&!honest.view().breach)
  assert.ok(!liar.view().primed&&liar.view().breach>26000)
  const next=honest.g.crew[1]
  honest.set(next,[4.15,-.28],'ship');next.think=0
  honest.tick(4000)
  assert.ok(honest.view().breach>38000&&honest.view().breach<=40000)
})

test('A patient infiltrator can help with the pump under guard, then turn on the crew',()=>{
  const {g,b,tick,set,view}=boarding()
  const p=g.crew[0]
  set(p,[4.15,.66],'ship')
  p.think=0;p.patient=true
  tick(3900)
  assert.equal(view().primed,true)
  assert.equal(view().breach,0)
  set(b,PORT,'ship')
  tick(7600)
  assert.ok(view().breach>33000)
  noSecrets(view())
})

test('A loose saboteur cuts the actual engine, forcing a response before an announced deadline',()=>{
  const {g,view,tick}=boarding()
  g.crew[0].think=0
  tick(5200)
  assert.ok(view().breach)
  noSecrets(view())
  tick(29000)
  assert.equal(view().phase,'lost')
  assert.match(view().verdict.reason,/engine flooded/)
  assert.ok(view().verdict.log.some(e=>e.kind==='sabotage'&&e.text.includes('cut the fuel hose')))
})

test('A helper can still start the pump after a breach. It grants the extra time only once',()=>{
  const {g,view,tick,set}=boarding()
  g.crew[0].think=0
  tick(5200)
  const deadline=g.breach
  assert.ok(deadline)
  set(g.crew[1],[4.12,-.26],'ship')
  g.crew[1].think=0;tick(6700)
  assert.equal(view().primed,true)
  assert.equal(g.breach,deadline+12000)
  tick(23500)
  assert.equal(g.breach,deadline+12000)
  assert.ok(view().breach>0)
  tick(12500)
  assert.equal(view().phase,'lost')
})
test('Revoking an offline guest, replaying and timing out leave no usable cargo or hidden role behind',()=>{
  const {g,a,b,act,tick,view,now}=run()
  b.bag=['fuel']
  connection(g,1,false,now())
  assert.equal(b.bag.length,0)
  assert.ok(view().loot.some(l=>l.item==='fuel'))
  assert.throws(()=>unseatGuest(g,now()),GameError)
  g.storm=599884
  tick(140)
  assert.equal(view().phase,'lost')
  act('reset')
  assert.equal(view().round,2)
  assert.equal(view().phase,'waiting')
  assert.notEqual(g.runners[0],a)
  noSecrets(view())
  unseatGuest(g,now())
  assert.equal(view().partner,null)
})

test('Ferry invite, host actions, credentials, command retries, name validation, refresh and replay use the real transport',async t=>{
  let now=1000
  const server=gameServer(()=>now,()=>0).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(r=>server.close(r)))
  const base='http://127.0.0.1:'+server.address().port
  const host=randomUUID(),guest=randomUUID(),extra=randomUUID()
  async function send(token,body={},status=200,api='/api/ferry') {
    const response=await fetch(base+api,{method:'POST',
      headers:{'content-type':'application/json',origin:base,authorization:'Bearer '+token},body:JSON.stringify(body)})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data).slice(0,200))
    return data
  }
  const h=await send(host)
  assert.equal(h.invite.base,base+'/ferry')
  noSecrets(h)
  const join={name:'Sun',join:h.invite.code}
  await send(guest,{...join,name:'Sira'},400)
  await send(guest,{...join,name:'Seen'},400)
  await send(guest,{...join,name:'pilot'},400)
  await send(guest,{...join,name:'<img>'},400)
  const b=await send(guest,join)
  assert.equal(b.host,false);assert.equal(b.invite,undefined)
  await send(extra,join,400) // the seat is open but Sun is already aboard
  const command=(seq,type,more={},round=1)=>({seq,round,input:{type,...more}})
  await send(guest,command(1,'start'),400)
  await send(host,command(1,'start'))
  await send(extra,{...join,name:'Wave'},404)
  await send(guest,command(1,'use',{id:0}),400)
  await send(guest,command(1,'use',{mole:4}),400)
  await send(guest,command(1,'use'))
  now+=660
  const packet=await send(guest,command(1,'use'))
  assert.deepEqual(packet.bag,['tools'])
  assert.deepEqual(await send(guest),packet)
  const other=await send(host)
  assert.ok(!JSON.stringify(other).includes(guest))
  assert.deepEqual(other.bag,[])
  assert.equal(other.partner.name,'Sun')
  noSecrets(other);noSecrets(packet)
  assert.ok(!(await send(host,{},200,'/api/watch')).partner)
  await send(host,command(2,'reset'))
  await send(guest,command(2,'call'),409)
  assert.equal((await send(guest)).round,2)
  const script=await fetch(base+'/ferry/engine.mjs')
  assert.equal(script.status,404)
})

