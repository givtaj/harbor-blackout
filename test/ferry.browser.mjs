// Two independent Chrome contexts. All player actions, including a full
// launch, use the displayed controls. Only the test server's clock and its
// random draw are fixed. No browser-side role or world overrides.
import {actions} from './ferry.actions.mjs'
import {launchLocalBrowser} from './local-browser.mjs'
import {playSolo} from './ferry.solo.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import info from '../package.json' with {type:'json'}
const build=process.env.FERRY_BUILD
const fromGame=file=>import(pathToFileURL(resolve(build||'.',file)))
const {gameServer}=await fromGame('server.mjs')
const {rooms,tideAt}=await fromGame('public/ferry/chart.js')

const solo=process.argv.includes('--solo')
if(solo&&process.env.HARBOR_URL){
  console.log('Solo simulation uses an injected clock. Run it locally without HARBOR_URL.')
  process.exit(0)
}
const folder=resolve('output/playwright/ferry',build?'release-v'+info.version:'.',solo?'solo':process.env.HARBOR_URL?(build?.includes('Contents')?'mac':'realtime'):'.')
let now=1000
const server=process.env.HARBOR_URL?null:gameServer(()=>now,()=>0).listen(0,'127.0.0.1')
if(server)await once(server,'listening')
const url=process.env.HARBOR_URL||'http://127.0.0.1:'+server.address().port
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const browser=await launchLocalBrowser(folder)
const tabs=[],v=[],errors=[]
let code
for(const [i,[width,height]] of [[0,[1280,800]],[1,[390,844]]]) {
  if(i&&solo)break
  const page=await browser.newPage({viewport:{width,height},hasTouch:!!i,isMobile:!!i,deviceScaleFactor:1})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',async r=>{
    if(!r.ok())errors.push('HTTP '+r.status()+' '+r.url())
    if(!r.url().endsWith('/api/ferry')||!r.ok())return
    const s=await r.json().catch(()=>null)
    if(!s)return
    const packet=JSON.stringify(s)
    if(!['won','lost'].includes(s.phase)&&(/"(mole|verdict|traitor|plot|stolen|bait|goal|draw|token|log|calls)":/.test(packet)))errors.push('Private state')
    if(i&&(s.invite||packet.includes(code)))errors.push('Invite leaked')
    if([...s.crew,...s.teammates,s.partner].some(a=>a&&('bag' in a||a.hidden&&'x' in a)))errors.push('Hidden person data')
    v[i]=s
  })
  page.setDefaultTimeout(7500)
  tabs.push(page)
}
const [a,b]=tabs
async function checkSource(page) {
  const link=page.getByRole('link',{name:'Source & licenses'})
  await link.waitFor()
  assert.equal(await link.getAttribute('href'),info.repository.replace('github:','https://github.com/'))
  assert.equal(await link.getAttribute('target'),'_blank')
  assert.match(await link.getAttribute('rel'),/\bnoreferrer\b/)
}
const ss=(page,name)=>page.screenshot({path:folder+'/test-'+name+'.png'})
const both=name=>Promise.all(tabs.map((p,i)=>ss(p,name+(i?'-phone':''))))
function status() {
  return v.map(s=>s&&[s.phase,s.t,s.zone,s.x.toFixed(1),s.z.toFixed(1),s.health,s.bag.join('/'),s.action,s.fuel,s.light,s.notice,s.verdict?.reason])
}
async function until(check,label) {
  const end=Date.now()+7300
  while(Date.now()<end) {
    if(check())return
    await new Promise(resolve=>setTimeout(resolve,22))
  }
  throw Error('Timed out waiting for '+label+' '+JSON.stringify(status()))
}
const {advance,command,key,use,go,split,together,guardPier}=actions({
  pages:tabs,v,wait:until,both,rooms,tideAt,stepClock:ms=>{assert.ok(server);now+=ms}
})
async function refreshGuest() {
  const seq=v[1].seq,round=v[1].round
  // A poll from the outgoing document may finish while Chrome is
  // navigating. Check the first poll after the new page has committed.
  await b.reload({waitUntil:'commit'})
  const refreshed=await b.waitForResponse(r=>r.url().endsWith('/api/ferry')&&r.ok())
  const current=await refreshed.json()
  await b.locator('#loading').waitFor({state:'hidden'})
  await b.locator('#play').waitFor({state:'visible'})
  assert.equal(current.round,round);assert.equal(current.name,'Pearl')
  assert.equal(current.seq,seq)
  assert.ok(!current.host)
}
async function fullVoyage() {
  await key(0,'q')
  await use(1);await advance(1110)
  assert.equal(v[0].cuffedName,'Inés')
  assert.deepEqual(v[1].bag,['tools'])
  await both('crew')
  await Promise.all([a.locator('#mission').click(),b.locator('#map').tap()])
  for(const t of tabs) {
    await t.locator('#routes').getByText('Find Inés',{exact:true}).waitFor()
    assert.equal(await t.locator('#sightings div').count(),5)
    assert.match(await t.locator('#sightings').innerText(),/held/)
  }
  await both('chart')
  assert.match(await a.locator('#course').innerText(),/tunnel/)
  assert.match(await b.locator('#course').innerText(),/warehouse/)
  await b.locator('#findNotes').tap()
  const ines=v[1].crew[0].id
  await command(1,p=>p.locator('[data-note="'+ines+'"]').tap())
  await until(()=>v[0].messages[0]?.text.includes('suspect Inés'),'radio call from phone')
  assert.equal(v[0].suspicion,null)
  assert.equal(v[1].suspicion,ines)
  await b.locator('[data-note="'+ines+'"][aria-pressed="true"]').waitFor()
  await ss(b,'suspects-phone')
  await Promise.all([command(0,p=>p.locator('#course').click()),command(1,p=>p.locator('#course').tap())])
  await advance(6800)
  await key(1,'g')
  assert.equal(v[1].collect,'Take Tools')
  await ss(b,'pickup-phone')
  await command(1,p=>p.locator('#extra').tap())
  assert.deepEqual(v[1].bag,['tools'])
  assert.equal(v[1].zone,'quay')
  await together();await advance(600)
  assert.equal(v[0].zone,'drain');assert.equal(v[1].zone,'store')
  assert.ok(v.every(s=>s.partner.hidden))
  await both('inside')
  await split([5.69,-1.23],[5.27,-2.7]);await advance(1500)
  await use(0);await advance(2200)
  await both('attack')
  assert.ok(v[1].dogs.length)
  await command(1,p=>p.locator('#rounds').tap())
  await advance(2000)
  assert.equal(v[1].ammo,1)
  await use(1);await advance(1000)
  await go(1,[5.39,2.87]);await advance(2800)
  await use(1);await advance(720)
  assert.deepEqual(v[1].bag,['tools','cell','fuel'])
  await refreshGuest()
  await advance(120)
  await split('Exit east','Exit store');await advance(6200)
  await together();await advance(950)
  await split('Fuel tank','North light');await advance(10000)
  await both('lights')
  await together();await advance(1850)
  assert.ok(v.every(s=>s.light&&s.fuel===1))
  await go(1,'Fuel tank');await advance(14500)
  await use(1);await advance(1450)
  assert.equal(v[0].fuel,2)
  await b.locator('#extra[data-act=build]').waitFor({timeout:4000})
  assert.match(await b.locator('#extra b').innerText(),/Padlock fuel/)
  await ss(b,'padlock-phone')
  await command(1,p=>p.locator('#extra').tap())
  await until(()=>v.every(s=>s.padlock>73000),'shared fuel lock')
  await b.setViewportSize({width:320,height:568})
  await ss(b,'locked-small')
  await b.setViewportSize({width:390,height:844})
  await use(0);await advance(2400)
  assert.ok(v[0].boost)
  await guardPier()
  // An incoming breaker or a bite can interrupt either approach.
  for(let tries=0;tries<6&&!v.every(s=>s.action==='Board ferry');tries++) {
    for(const [i,s] of v.entries()) {
      if(s.down||s.work!=null||s.action==='Board ferry')continue
      if(s.action?.match(/Revive|Throw line/))await use(i)
      else if(s.dogs.some(d=>Math.hypot(s.x-d.pos[0],s.z-d.pos[1])<2))
        await command(i,p=>i?p.locator('#rounds').tap():p.keyboard.press('j'))
      else await go(i,'Ferry')
    }
    await advance(3200)
  }
  await both('berth')
  assert.ok(v.every(s=>s.action==='Board ferry'))
  await together();await advance(500)
  assert.ok(v.every(s=>s.zone==='ship'))
  await both('deck')
  await split('Bow','Stern');await advance(3200)
  await together();await advance(1400)
  assert.ok(v.every(s=>s.departure>0))
  await both('lines')
  await b.emulateMedia({reducedMotion:'reduce'})
  await advance(8700)
  await until(()=>v.every(s=>s.phase==='won'),'ferry departure')
  assert.deepEqual(v[0].verdict,v[1].verdict)
  assert.ok(v[0].verdict.escaped.includes('Pearl'))
  await both('won')
  // The host sees the boarding ramp retract while the guest skips to the
  // end of the camera move. Both must keep the original result visible.
  await a.evaluate(()=>new Promise(done=>{
    const deadline=performance.now()+3600
    requestAnimationFrame(function tick(t){
      if(t>=deadline)done()
      else requestAnimationFrame(tick)
    })
  }))
  assert.ok(v.every(s=>s.phase==='won'))
  await both('away')
  assert.deepEqual(v[0].verdict.calls,[{by:'Skipper',suspect:null},{by:'Pearl',suspect:'Inés'}])
  await Promise.all([a.locator('#reveal').click(),b.locator('#reveal').tap()])
  assert.match(await b.locator('#calls').innerText(),/You suspected Inés/)
  assert.match(await a.locator('#timeline').innerText(),/bow line/)
  assert.match(await b.locator('#timeline').innerText(),/restrained Inés/)
  await both('journal')
  await a.keyboard.press('Escape')
  await b.emulateMedia({reducedMotion:'no-preference'})
  await a.locator('#again').click()
  await until(()=>v.every(s=>s.round===2&&s.phase==='waiting'),'shared replay')
  assert.ok(v.every(s=>!s.verdict&&!s.bag.length&&s.suspicion===null))
  for(const p of tabs) {
    assert.equal(await p.locator('#timeline li').count(),0)
    assert.ok(await p.locator('#overlay').isHidden())
  }
  now=1000+now
  await a.locator('#start').click()
  await until(()=>v.every(s=>s.phase==='playing'),'replay')
  // Shelter through the first swells. Leave just before a flood tide so
  // one runner ends up in the water and the other on the dry east bank.
  await split('Shelter','Shelter')
  await advance(251500)
  await split([.1,1.04],[4.27,1.04])
  await advance(v[0].timeToWave+100)
  assert.ok(v[0].wet&&v[0].down)
  await key(0,'v');await advance(90)
  assert.ok(v[1].messages.some(m=>m.text==='Help at '+v[0].area+'!'))
  await go(1,'Help Skipper')
  await use(1);await advance(620)
  assert.ok(v[1].effects.some(e=>e.kind==='rope'))
  await both('rope')
  await advance(810)
  assert.ok(!v[0].wet&&!v[0].down&&v[0].health>0)
  assert.ok(!v[1].marks.some(m=>m.name===v[0].name))
  await split('Fuel tank','Salt warehouse')
  let followed=false
  for(let i=0;i<65&&!v[0].verdict;i++) {
    await advance(5600)
    const watch=v.findIndex(s=>s.spectating)
    if(watch===-1||followed||v[0].verdict)continue
    const spectator=tabs[watch]
    await spectator.locator('#task',{hasText:'Watching'}).waitFor()
    assert.equal(await spectator.locator('#quick').isVisible(),false)
    assert.ok(await spectator.locator('#map').isDisabled())
    assert.equal(v[watch].partner.name,v[1-watch].name)
    assert.deepEqual(v[watch].loot,v[1-watch].loot)
    await both('spectator')
    followed=true
  }
  assert.ok(followed,'Expected an eliminated player to follow the other seat')
  await until(()=>v.every(s=>s.phase==='lost'),'loss')
  await both('lost')
  await Promise.all([a.locator('#reveal').click(),b.locator('#reveal').tap()])
  assert.ok(v[0].verdict.log.some(e=>['sabotage','lie'].includes(e.kind)))
  assert.equal(await a.locator('#timeline li').count(),v[0].verdict.log.length)
  assert.equal(await a.locator('#timeline').innerText(),await b.locator('#timeline').innerText())
  await both('exposed')
  await b.reload()
  await b.locator('#loading').waitFor({state:'hidden'})
  await b.locator('#reveal').tap()
  assert.equal(await a.locator('#timeline').innerText(),await b.locator('#timeline').innerText())
  await exchangeAtWarehouse()
}
async function exchangeAtWarehouse() {
  await a.keyboard.press('Escape')
  await a.locator('#again').click()
  await until(()=>v.every(s=>s.round===3&&s.phase==='waiting'),'third lobby')
  await a.locator('#start').click()
  await until(()=>v.every(s=>s.phase==='playing'),'third start')
  await use(1);await advance(910)
  await go(1,'Salt warehouse');await advance(6600)
  await use(1);await advance(650)
  await go(1,[5.27,-2.7]);await advance(3390)
  await command(1,p=>p.locator('#rounds').tap())
  await advance(850);await use(1);await advance(980)
  await go(1,[5.39,2.87]);await advance(2800)
  await use(1);await advance(910)
  assert.deepEqual(v[1].bag,['tools','cell','fuel'])
  await go(1,[.67,-2.84]);await advance(3600)
  assert.equal(v[1].swap,null)
  await use(1);await advance(800)
  await b.getByText('Swap for Tools',{exact:true}).tap()
  assert.ok(await b.locator('[data-swap="0"]').isDisabled())
  await ss(b,'exchange-phone')
  await b.getByText('Keep my supplies').tap()
  await b.getByText('Swap for Tools',{exact:true}).tap()
  await command(1,p=>p.getByText('Leave Battery').tap())
  assert.deepEqual(v[1].bag,['tools','tools','fuel'])
  await b.getByText('Swap for Battery',{exact:true}).tap()
  await key(1,'2')
  assert.deepEqual(v[1].bag,['tools','cell','fuel'])
  assert.ok(await b.locator('#exchange').isHidden())
  console.log('Full pockets passed touch exchange, cancellation and keyboard exchange.')
}
try {
  await a.goto(url)
  if(build) {
    await a.locator('#edition').waitFor()
    assert.match(await a.locator('#edition').innerText(),/^v\d+\.\d+\.\d+$/)
  }else {
    await checkSource(a)
    await a.locator('a[href="/ferry"]').click()
  }
  await a.locator('#code').waitFor()
  await a.locator('#loading').waitFor({state:'hidden'})
  await checkSource(a)
  await a.locator('.guideLink').click()
  await a.locator('#help').waitFor()
  await a.locator('#back').click()
  await a.locator('#overlay').waitFor({state:'hidden'})
  code=await a.locator('#code').innerText()
  assert.match(code,/^[A-HJ-NP-Z2-9]{7}$/)
  assert.equal(await a.locator('#qr').isVisible(),!v[0].invite.base.includes('127.0.0.1'))
  await ss(a,'lobby')
  await a.locator('#sound').click()
  assert.equal(await a.locator('#sound').getAttribute('aria-pressed'),'true')
  if(solo){
    assert.ok(server)
    await playSolo({page:a,view:()=>v[0],command,advance,go,use,key,shot:ss,until})
  }else{
    await pairedVoyage()
  }
  for(const p of tabs) {
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.equal(await p.locator('#waterfront').evaluate(c=>c.getContext('webgl2').getError()),0)
  }
  assert.deepEqual(errors,[])
  if(!solo)console.log(server?'The Last Ferry passed two Chrome seats, chart routes, suspect radio, hidden zones, mobile flare, refresh, fog, shared launch, replay, rope rescue, spectator mode, loss and the ship’s log.':'Ferry guest address, room join, independent movement, refresh and reset passed in two browser contexts.')
} catch(error) {
  console.error(status(),errors)
  await both('failure').catch(()=>{})
  throw error
} finally {
  await browser.close()
  server?.close()
}

async function pairedVoyage() {
  await b.goto(v[0].invite.base+'#'+code)
  await b.locator('#loading').waitFor({state:'hidden'})
  await checkSource(b)
  await b.locator('[name=guest]').fill('Pearl')
  await ss(b,'invite-phone')
  await b.locator('#join button').tap()
  await a.getByText('Start together').waitFor()
  await both('lobby-pair')
  await a.locator('#start').click()
  await b.locator('#play').waitFor()
  await until(()=>v.every(s=>s?.phase==='playing'),'shared start')
  assert.ok(v.every(s=>s.crew.length===5&&s.partner.online))
  await a.mouse.move(512,382)
  await a.keyboard.down('f')
  await a.locator('#aim').waitFor()
  await both('aim')
  await a.keyboard.press('Escape')
  await a.keyboard.up('f')
  await a.locator('#back').click()
  if(server)await fullVoyage()
  else {
    await refreshGuest()
    const {x,z}=v[0]
    await a.keyboard.down('a')
    await until(()=>Math.hypot(v[0].x-x,v[0].z-z)>.36,'host movement')
    await a.keyboard.up('a')
    await b.locator('#map').tap()
    await b.locator('#routes').getByText('Shelter',{exact:true}).tap()
    const here=[v[1].x,v[1].z]
    await until(()=>Math.hypot(v[1].x-here[0],v[1].z-here[1])>.35,'guest following a route')
    await both('external')
    await a.locator('#guide').click()
    await a.locator('#reset').click();await a.locator('#reset').click()
    await until(()=>v.every(s=>s.phase==='waiting'),'host reset')
  }
}
