// Four real Chrome contexts. Routine tests simulate only the HTTPS proxy
// at the HTTP boundary. Live checks require an explicitly started private
// host (FERRY_HOST), or the opt-in --tunnel switch for an injected clock.
import {actions} from './ferry.actions.mjs'
import {launchLocalBrowser} from './local-browser.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {Readable} from 'node:stream'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import info from '../package.json' with {type:'json'}
const fromGame=file=>import(pathToFileURL(resolve(process.env.FERRY_BUILD||'.',file)))
const {internetServers}=await fromGame('server.mjs')
const {rooms,tideAt}=await fromGame('public/ferry/chart.js')
const real=process.env.FERRY_HOST
const external=process.argv.includes('--tunnel')
const lag=process.argv.includes('--lag')
assert.ok([lag,external,!!real].filter(Boolean).length<=1)
if(real)assert.match(real,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const simulated=!real&&!external
const folder=resolve('output/playwright/ferry',process.env.FERRY_BUILD?'release-v'+info.version:'.','crew',real?'live':external?'voyage':lag?'lag':'local')
let now=1000,edge='https://test-crew-on-board.trycloudflare.com',here=real||'http://127.0.0.1:4199/'
const {host,guest,activate,status:setLinkState}=internetServers(lag?Date.now:()=>now,()=>0)
const lost=new Set()
let offline=-1
let tunnel,browser
const v=[],pages=[],errors=[],timings=[],people=['Skipper','Pearl','Reef','Azure']
const dimensions=[[1280,800],[390,844],[1024,728],[1366,768]]
let invitation
function close(){
  for(const s of [host,guest]){s.close();s.closeAllConnections()}
  tunnel?.stop()
}
async function proxy(route,i) {
  const request=route.request(),url=new URL(request.url())
  assert.equal(url.origin,i?edge:new URL(here).origin)
  if(i===offline)return route.abort('internetdisconnected').catch(()=>{})
  const data=request.postDataBuffer()
  const req=Readable.from(data?[data]:[])
  req.socket={localPort:4199,remoteAddress:'127.0.0.1'}
  req.headers={...await request.allHeaders(),host:url.host}
  if(i)Object.assign(req.headers,{'cf-connecting-ip':'192.0.2.'+i,'x-forwarded-proto':'https'})
  req.url=url.pathname;req.method=request.method()
  const delayed=lag&&i&&req.url==='/api/ferry'
  if(delayed)await delay(60)
  const headers={}
  const response=await new Promise(done=>{
    const res={statusCode:200,setHeader(key,value){headers[key]=value},end(body){done({status:this.statusCode,headers,body})}}
    ;(i?guest:host).emit('request',req,res)
  })
  if(delayed){
    await delay(80)
    // Lose the *reply* after the server accepted a join and a radio call.
    // Retry must recover the same seat without applying an action twice.
    const action=request.postDataJSON()
    const drop=i===3&&action.join?'join':i===2&&action.input?.type==='call'?'call':null
    if(drop&&!lost.has(drop)){
      lost.add(drop)
      await route.abort('failed').catch(()=>{})
      return
    }
  }
  await route.fulfill(response).catch(()=>{}) // may have navigated or closed during a poll
}
async function client(i) {
  const [width,height]=dimensions[i]||[380,750]
  const p=await browser.newPage({viewport:{width,height},hasTouch:i===1,isMobile:i===1,serviceWorkers:'block'})
  p.setDefaultTimeout(15000)
  if(simulated)await p.route('**/*',route=>proxy(route,i))
  if(!i)await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}}))
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',async r=>{
    const {pathname}=new URL(r.url())
    if(pathname==='/api/boarding'&&!r.ok()&&(r.status()!==404||i<4))console.log('Boarding rejection',r.status(),(await r.json().catch(()=>({}))).error)
    if(!r.ok()){
      if(i<4&&!p.removing)errors.push([i,pathname,r.status()])
      return
    }
    if(!pathname.endsWith('/api/ferry'))return
    const s=await r.json().catch(()=>null)
    if(!s)return
    if(i&&s.phase==='playing')timings.push(Math.round(r.request().timing().responseStart))
    const json=JSON.stringify(s)
    if(!s.verdict&&/"(mole|verdict|traitor|plot|stolen|bait|goal|draw|token|log|calls)":/.test(json))errors.push('Private state')
    if(i&&(s.invite||s.host||invitation&&json.includes(invitation.split('#')[1])))errors.push('Host-only data')
    if([...s.crew,...s.teammates].some(m=>'bag' in m||'suspicion' in m||m.hidden&&'x' in m))errors.push('Hidden person data')
    if(i<4&&pages[i]===p)v[i]=s
  })
  if(i<4)pages[i]=p
  return p
}
const status=()=>v.map(s=>s&&[s.id,s.phase,s.t,s.zone,s.x.toFixed(1),s.z.toFixed(1),s.health,s.bag.join('/'),s.action,s.fuel,s.light,s.notice,s.verdict?.reason])
async function wait(check,label,ms=12000){
  const limit=Date.now()+ms
  while(!check()){
    if(Date.now()>limit)throw Error('Still waiting for '+label)
    await delay(22)
  }
}
const all=check=>v.length===4&&v.every(check)
const ss=(i,name)=>pages[i].screenshot({path:folder+'/'+name+'.png'})
const both=name=>Promise.all([ss(0,name),ss(1,name+'-phone')])
async function copy(){
  const p=pages[0]
  await p.locator('#copy').waitFor({timeout:1200000})
  await p.locator('#copy').click()
  const value=await p.evaluate(()=>window.copied)
  assert.ok(/^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/#[-_A-Za-z0-9]{24}$/.test(value),'Expected a private HTTPS invitation')
  assert.ok(value===v[0].invite.base+'#'+v[0].invite.code)
  return value
}
async function blocked(link,replacement){
  const p=await client(4)
  await p.goto(link,{waitUntil:'commit'})
  await p.locator('#retry').waitFor()
  assert.match(await p.locator('#status').innerText(),/expired/)
  assert.equal(await p.locator('#join').count(),0)
  if(replacement){
    await p.goto(replacement,{waitUntil:'commit'})
    await p.locator('#join').waitFor()
    assert.ok(new URL(p.url()).pathname==='/ferry','Fresh link should work in the same tab')
  }
  await p.close()
}
async function join(i){
  const p=await client(i)
  await p.goto(invitation,{waitUntil:'commit'})
  await p.locator('#join').waitFor()
  assert.equal(new URL(p.url()).hash,'')
  await p.locator('#loading').waitFor({state:'hidden'})
  assert.ok(await p.locator('#codeField').isHidden())
  if(i===1)await ss(1,'join-phone')
  await p.locator('[name=guest]').fill(people[i])
  await p.locator('#join button').click()
  await p.locator('#waiting').waitFor()
  await wait(()=>v[i]?.name===people[i]&&v[0].teammates.some(s=>s.name===people[i]),'guest '+i)
  assert.equal(v[i].id,i)
  assert.ok(await p.locator('#start').isHidden())
}
async function lobby(){
  const p=await client(0)
  await p.goto(here)
  await p.locator('#loading').waitFor({state:'hidden'})
  const old=await copy()
  if(simulated){
    setLinkState('Reconnecting to your private link.')
    await p.locator('#publishing').waitFor()
    assert.ok(await p.locator('#invitation').isHidden())
    assert.equal(v[0].invite,undefined)
    setLinkState('')
    assert.ok((await copy())===old,'A recovered connection must preserve the invite')
    await ss(0,'invitation')
    if(process.platform==='darwin'){
      const qr=execFileSync('swift',['-module-cache-path',resolve('output/release-qa/swift-cache'),
        'test/launcher/ReadQR.swift',folder+'/invitation.png'],{encoding:'utf8'}).trim()
      assert.ok(qr===old,'QR must decode to the same full invite as the copy button')
    }
  }
  await p.locator('#renew').click()
  await p.locator('#confirmChange').click()
  await wait(()=>v[0].invite.code!==old.split('#')[1],'new link')
  invitation=await copy()
  assert.ok(invitation!==old)
  await blocked(old,invitation)
  for(const i of [1,2,3]){
    await join(i)
    if(i===2&&simulated)await ss(0,'three')
  }
  await wait(()=>all(s=>s.teammates.length===3&&s.teammates.every(m=>m.online)),'four connected players')
  assert.ok(await p.locator('#invitation').isHidden())
  assert.equal(await p.locator('#crewCount').textContent(),'Crew · 4 / 4')
  await blocked(invitation)
  await both('lobby')
  if(simulated){
    await pages[1].setViewportSize({width:320,height:568})
    await ss(1,'lobby-small-phone')
    await pages[1].setViewportSize({width:390,height:844})
  }
  await p.getByRole('button',{name:'Remove Reef'}).click()
  await p.locator('#cancelChange').click()
  assert.equal(await p.locator('#roster .member').count(),3)
  const removed=pages[2]
  removed.removing=true
  await p.getByRole('button',{name:'Remove Reef'}).click()
  await p.locator('#confirmChange').click()
  await removed.locator('#join').waitFor()
  assert.ok(await removed.locator('#join button').isDisabled())
  assert.match(await removed.locator('#welcome').innerText(),/new invite/)
  await blocked(invitation)
  await removed.close()
  invitation=await copy()
  await join(2)
  await wait(()=>all(s=>s.teammates.length===3&&s.teammates.every(m=>m.online)),'re-filled crew')
  assert.deepEqual(v.map(s=>s.id),[0,1,2,3])
  console.log('PASS  invitation, rotation, three guests, full crew rejection, removal and replacement')
  await p.locator('#start').click()
  await wait(()=>all(s=>s.phase==='playing'),'start')
  assert.ok(v.every(s=>s.crew.length===5&&s.partner===null&&s.teammates.length===3))
  await Promise.all(pages.map(page=>page.locator('#play').waitFor()))
}
async function refresh(i){
  const p=pages[i],s=v[i]
  await p.reload({waitUntil:'commit'})
  const frame=await p.waitForResponse(r=>r.url().endsWith('/api/ferry')&&r.ok())
  const again=await frame.json()
  await p.locator('#loading').waitFor({state:'hidden'})
  await p.locator('#play').waitFor()
  assert.equal(again.round,s.round)
  assert.equal(again.id,i)
  assert.equal(again.name,people[i])
  assert.equal(again.seq,s.seq)
}
const {advance,command,key,use,go,split,together,guardPier}=actions({
  pages,v,wait,both,rooms,tideAt,stepClock:ms=>{assert.ok(!real&&!lag);now+=ms}
})
const group=(fn,...ids)=>Promise.all((ids.length?ids:[0,1,2,3]).map(i=>fn(i)))
const travel=(...routes)=>group(i=>go(i,routes[i]))
async function inspectPhone(){
  for(const [width,height] of [[320,568],[568,320],[412,915],[390,844]]){
    await pages[1].setViewportSize({width,height})
    await ss(1,'watch-'+width+'-phone')
    const overlaps=await pages[1].evaluate(()=>{
      const keys=['radio','mission','radar','mast','pack','survival','stick','quick','use']
      const boxes=keys.map(id=>({id,...document.getElementById(id).getBoundingClientRect().toJSON()}))
        .filter(b=>b.width&&b.height)
      const hits=[]
      for(const a of boxes)for(const b of boxes){
        if(a.id>=b.id)continue
        const w=Math.min(a.right,b.right)-Math.max(a.left,b.left)
        const h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
        if(w>3&&h>3)hits.push([a.id,b.id])
      }
      return hits
    })
    assert.deepEqual(overlaps,[],'Overlapping crew controls at '+width+' '+JSON.stringify(overlaps))
  }
}
async function crossing(){
  await key(0,'q')
  await use(1);await advance(1110)
  assert.equal(v[0].cuffedName,'Inés')
  assert.deepEqual(v[1].bag,['tools'])
  await both('quay')
  if(simulated)await inspectPhone()
  await group(i=>pages[i].locator('#map').click())
  await group(async i=>{
    await pages[i].locator('#teammateList span').first().waitFor()
    assert.equal(await pages[i].locator('#teammateList span').count(),3)
  })
  const courses=await group(i=>pages[i].locator('#courseTitle').innerText())
  assert.equal(new Set(courses).size,4,'The opening search should split four ways')
  await both('chart')
  await pages[1].locator('#findNotes').tap()
  await ss(1,'crew-radio-phone')
  await command(1,p=>p.locator('[data-signal=light]').tap())
  await wait(()=>all(s=>s.messages.some(m=>m.from==='Pearl'&&m.text==='I’ll take North light.')),'shared radio choice')
  await group(i=>pages[i].keyboard.press('Escape'))
  await travel('Tunnel east','Salt warehouse','Shelter','Shelter')
  await advance(6800)
  await together();await advance(600)
  assert.equal(v[0].zone,'drain');assert.equal(v[1].zone,'store')
  assert.ok(v[0].teammates.every(m=>m.hidden))
  await split([5.69,-1.23],[5.27,-2.7]);await advance(1500)
  await use(0);await advance(2200)
  await command(1,p=>p.locator('#rounds').tap())
  await advance(2000)
  await use(1);await advance(1000)
  await go(1,[5.39,2.87]);await advance(2800)
  await use(1);await advance(720)
  assert.deepEqual(v[1].bag,['tools','cell','fuel'])
  await refresh(1);await refresh(3)
  await split('Exit east','Exit store');await advance(6200)
  await together();await advance(950)
  await travel('Fuel tank','North light','Fuel tank','Fuel tank');await advance(10000)
  await together();await advance(1850)
  assert.ok(all(s=>s.light&&s.fuel===1))
  await go(1,'Fuel tank');await advance(14500)
  await use(1);await advance(1450)
  assert.equal(v[0].fuel,2)
  await command(1,p=>p.locator('#extra[data-act=build]').tap())
  await wait(()=>all(s=>s.padlock>73000),'shared fuel lock')
  await use(0);await advance(2400)
  assert.ok(v[0].boost)
  console.log('PASS  four seats, refresh in two different places, supplies, beacon and fuel')
  await guardPier()
  for(let tries=0;tries<8&&!all(s=>s.action==='Board ferry');tries++){
    for(const [i,s] of v.entries()){
      if(s.down||s.work!=null||s.action==='Board ferry')continue
      if(s.action?.match(/Revive|Throw line/))await use(i)
      else if(s.dogs.some(d=>Math.hypot(s.x-d.pos[0],s.z-d.pos[1])<2))await key(i,'j')
      else await go(i,'Ferry')
    }
    await advance(3200)
  }
  assert.ok(all(s=>s.action==='Board ferry'))
  await group(use);await advance(500)
  assert.ok(all(s=>s.zone==='ship'))
  await both('deck')
  await pages[3].locator('#map').click()
  await command(3,p=>p.locator('[data-signal=stern]').click())
  await wait(()=>all(s=>s.messages.some(m=>m.from==='Azure'&&m.text==='I’ll take the stern.')),'deck coordination')
  await pages[3].keyboard.press('Escape')
  await Promise.all([go(2,'Bow'),go(3,'Stern')])
  await advance(3200)
  await group(use,2,3);await advance(1400)
  assert.ok(all(s=>s.departure>0))
  await both('lines')
  await advance(8700)
  assert.ok(all(s=>s.phase==='won'))
  for(const s of v)assert.deepEqual(s.verdict,v[0].verdict)
  for(const name of people)assert.ok(v[0].verdict.escaped.includes(name))
  await both('won')
  console.log('PASS  third and fourth players cast off and all four escape')
  await pages[0].locator('#again').click()
  await wait(()=>all(s=>s.phase==='waiting'&&s.round===2),'shared replay')
  await pages[0].locator('#start').click()
  await wait(()=>all(s=>s.phase==='playing'),'start second round')
  await group(i=>go(i,'Shelter'))
  await advance(251500)
  await Promise.all([go(2,[.1,1.04]),go(3,[4.27,1.04])])
  await advance(v[0].timeToWave+100)
  assert.ok(v[2].wet&&v[2].down)
  await key(2,'v');await advance(90)
  assert.ok(v[3].messages.some(m=>m.text==='Help at '+v[2].area+'!'))
  await go(3,'Help Reef')
  await use(3);await advance(620)
  assert.ok(v[3].effects.some(e=>e.kind==='rope'))
  await ss(3,'rescue')
  await advance(810)
  assert.ok(!v[2].wet&&!v[2].down&&v[2].health>0)
  console.log('PASS  fourth player rescued third with a line')
  await travel('Fuel tank','Salt warehouse','Shelter','Shelter')
  let cycled=false
  for(let k=0;k<65&&!v[0].verdict;k++){
    await advance(5600)
    const i=v.findIndex(s=>s.spectating)
    if(i===-1||cycled||v[0].verdict||v.filter(s=>!s.out).length<2)continue
    const id=v[i].watchingId
    await command(i,p=>p.locator('#spectate').click())
    assert.notEqual(v[i].watchingId,id)
    await ss(i,'spectator')
    cycled=true
  }
  assert.ok(cycled)
  assert.ok(all(s=>s.phase==='lost'))
  await group(i=>pages[i].locator('#reveal').click())
  assert.ok(v[0].verdict.log.some(e=>['sabotage','lie'].includes(e.kind)))
  for(const s of v)assert.deepEqual(s.verdict,v[0].verdict)
  await both('exposed')
  console.log('PASS  switch spectator view, traitor sabotage, shared loss and reveal')
}
async function smoke(){
  await refresh(3)
  const before=v.map(s=>[s.x,s.z])
  const keys=['a','w','s','d']
  await Promise.all(pages.map((p,i)=>p.keyboard.down(keys[i])))
  await delay(870)
  await Promise.all(pages.map((p,i)=>p.keyboard.up(keys[i])))
  await wait(()=>all((s,i)=>Math.hypot(s.x-before[i][0],s.z-before[i][1])>.28),'independent movement')
  await pages[2].keyboard.press('v')
  await wait(()=>all(s=>s.messages.some(m=>m.from===people[2])),'shared radio')
  if(lag){
    assert.deepEqual([...lost],['join','call'])
    assert.ok(all(s=>s.messages.filter(m=>m.from===people[2]).length===1))
  }
  await both('quay')
  await pages[1].locator('#map').tap()
  await pages[1].locator('#teammateList').waitFor()
  await ss(1,'chart-phone')
  if(lag){
    // Miss the real eight-second heartbeat. No reload or replacement link.
    const connected=online=>[0,1,2].every(i=>v[i].teammates.find(m=>m.id===3)?.online===online)
    const start=v[3].t
    offline=3
    await pages[3].locator('#network').filter({hasText:'Reconnecting'}).waitFor()
    await wait(()=>connected(false),'crew seeing the fourth seat offline',14500)
    assert.ok(v[0].t>start+7800)
    await ss(3,'offline')
    offline=-1
    await wait(()=>connected(true)&&v[3].t>start+7800,'fourth player reconnecting')
    assert.equal(v[3].id,3)
    assert.equal(v[3].name,people[3])
    await pages[3].keyboard.press('v')
    await wait(()=>all(s=>s.messages.some(m=>m.from===people[3])),'radio after the connection returns')
    console.log('PASS  disconnected guest automatically recovered seat four in the same round')
  }
  await pages[0].locator('#guide').click()
  await pages[0].locator('#reset').click()
  await pages[0].locator('#reset').click()
  await wait(()=>all(s=>s.round===2&&s.phase==='waiting'),'host replay')
  console.log('PASS  four moving human seats plus five locals, guest refresh, radio and host reset')
}
try{
  if(external){
    for(const s of [guest,host]){s.listen(0,'127.0.0.1');await once(s,'listening')}
    here='http://127.0.0.1:'+host.address().port+'/'
    const {connectTunnel}=await fromGame('ferry/tunnel.mjs')
    tunnel=await connectTunnel(guest.address().port,activate,false,close,{timeout:20*60_000})
    assert.ok(await tunnel.ready,'Temporary host not reachable')
  }else if(simulated)activate(edge)
  browser=await launchLocalBrowser(folder)
  await lobby()
  if(real||lag)await smoke()
  else await crossing()
  assert.deepEqual(errors,[])
  const times=timings.filter(t=>t>0).sort((a,b)=>a-b)
  console.log('PASS  no hidden fields or browser errors. Guest response samples, median and p95 in ms',times.length,times[Math.floor(times.length*.5)],times[Math.floor(times.length*.95)])
}catch(error){
  console.log('Last public player positions',JSON.stringify(status()),'Errors',errors.slice(-6))
  for(const [i,page] of pages.entries()){
    if(page&&!page.isClosed())console.log(i,await page.evaluate(()=>['status','network','publishing','recovery'].map(id=>document.getElementById(id)?.innerText||'')).catch(()=>[]))
  }
  console.error(error.stack.replace(/https?:\/\/[^\s"']+/g,'[address]').slice(0,1200))
  process.exitCode=1
}finally{
  await browser?.close()
  close()
}
