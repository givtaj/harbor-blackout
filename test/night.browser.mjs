import assert from 'node:assert/strict'

// Both clients use only the public UI. The host can optionally expose
// another address for the phone, as it does on a private home network.
export async function playNightWatch({host,guest,screenshot,url,advance}) {
  const tabs=[host,guest], views=[], errors=[]
  let lobbyCode
  const capture=i=>async r=>{
    if (!r.url().endsWith('/api/watch')) return
    if (!r.ok()) {errors.push(r.status());return}
    const v=await r.json().catch(()=>null)
    if (!v) return
    views[i]=v
    const raw=JSON.stringify(v)
    if (v.phase!=='lost' && v.phase!=='won' && !v.restored && 'reveal' in v.night) errors.push('early reveal')
    if (/"(traitor|armed|firstTrace|draw|token|checks|gripUntil|nextCut)":/.test(raw)) errors.push('private fields')
    if (i===1 && (v.invite || raw.includes(lobbyCode))) errors.push('guest invite leak')
  }
  for(const [i,t] of tabs.entries()) t.on('response',capture(i))
  const wait=async (check,ms=18000)=>{
    const end=Date.now()+ms
    while(Date.now()<end) {
      if(views[0]&&views[1]&&check(...views))return
      await new Promise(resolve=>setTimeout(resolve,35))
    }
    throw Error('Watch timed out at '+check+' '+JSON.stringify(views.map(v=>[v.phase,v.objective,v.joined,v.night.fault])))
  }
  const both=label=>Promise.all(tabs.map((p,i)=>screenshot(p,'night-'+label+(i?'-mobile':''))))
  await host.goto(url)
  await host.locator('a[href="/watch"]').click()
  await host.locator('#roomKey').waitFor({state:'visible'})
  await host.locator('#nickname').fill('Sol')
  await host.locator('#nickname').blur()
  await host.waitForResponse(async r=>r.url().endsWith('/api/watch') && (await r.json().catch(()=>({}))).name==='Sol')
  const base=await host.locator('#roomURL').inputValue()
  lobbyCode=await host.locator('#roomKey').innerText()
  assert.match(lobbyCode,/^[A-HJ-NP-Z2-9]{7}$/)
  await screenshot(host,'night-invite')
  await guest.goto(base+'#'+lobbyCode)
  assert.equal(await guest.locator('[name=code]').inputValue(),lobbyCode)
  await guest.locator('[name=name]').fill('Vale')
  await screenshot(guest,'night-join-mobile')
  await guest.locator('#enlist button').tap()
  await wait((a,b)=>a.partner?.name==='Vale'&&b.partner?.name==='Sol')
  await both('lobby')
  await host.locator('#startWatch').click()
  await wait((a,b)=>a.phase==='roam'&&b.phase==='roam')
  await both('quay')
  for(const p of tabs) {
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.ok(await p.locator('#harbor').evaluate(c=>c.getContext('webgl2').getError()===0))
  }
  assert.equal(views[0].host,true)
  assert.equal(views[1].host,false)
  await guest.locator('#pause').tap()
  await wait((a,b)=>a.phase==='paused'&&b.phase==='paused')
  assert.ok(await guest.locator('#nightHelp').isVisible())
  assert.ok(await host.locator('#nightHelp').isVisible())
  assert.ok(await guest.locator('#restart').isHidden())
  await host.locator('#resume').click()
  await wait((a,b)=>a.phase==='roam'&&b.phase==='roam')
  const guestStart=views[1].x
  await host.keyboard.press('c')
  await wait((a,b)=>a.joined==='gate' && b.suggestion==='flag')
  await guest.locator('#join').tap()
  await wait((a,b)=>a.inPosition && b.joined==='flag' && guestStart!==b.x && a.partner.job==='flag')
  await host.keyboard.down('e')
  await wait(a=>a.crew[0].activity==='turn')
  await both('split')
  await wait((a,b)=>a.jobs===1&&b.inPosition&&b.crew[2].activity==='ready')
  await host.keyboard.up('e')
  const touch=await guest.context().newCDPSession(guest)
  async function down() {
    await guest.locator('#work').waitFor({state:'visible'})
    const {x,y,width,height}=await guest.locator('#work').boundingBox()
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2,id:0}]})
  }
  const up=()=>touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await down()
  await wait((a,b)=>a.partner.speed>0&&b.crew[2].activity==='haul'&&b.crew[2].progress>.47)
  await both('tow')
  await wait((a,b)=>a.jobs===2&&b.jobs===2)
  await up()
  await wait((a,b)=>a.night.fault!==null&&b.night.fault===a.night.fault,65000)
  await both('fault')
  await guest.reload()
  await guest.locator('#outage').waitFor({state:'visible'})
  assert.equal(views[1].name,'Vale')
  const marker=await guest.locator('#marker').boundingBox()
  const message=await guest.locator('#outage').boundingBox()
  if (marker && marker.x<message.x+message.width) assert.ok(marker.y>=message.y+message.height)
  await host.keyboard.press('x')
  await guest.locator('#outage').tap()
  await wait((a,b)=>a.nearby==='repair'&&b.nearby==='repair'&&!a.destination&&!b.destination)
  await down()
  await host.keyboard.down('e')
  await wait((a,b)=>a.fixing&&b.fixing)
  await both('repair')
  await wait((a,b)=>a.night.fault===null && b.night.fault===null)
  await up()
  await host.keyboard.up('e')
  const clue=views[1].night.log.at(-1)
  assert.equal(clue.suspects.length,2)
  await host.keyboard.press('l')
  await guest.locator('#book').tap()
  await both('clue')
  for (const p of tabs) {
    assert.equal(await p.locator('#suspects button:focus').count(),0)
    assert.equal(await p.locator('#suspects [aria-pressed=true]').count(),0)
  }
  // Only the two candidates in the visible trace are used to choose.
  const choice=clue.suspects[0]
  await host.locator('#suspects button').filter({hasText:choice}).click()
  await host.locator('#vote').click()
  await wait((a,b)=>a.night.votes[0] && b.night.votes[0] && b.night.barred===null)
  await guest.locator('#suspects button').filter({hasText:choice}).tap()
  await guest.locator('#vote').tap()
  await wait((a,b)=>a.night.barred && b.night.barred===a.night.barred)
  await both('verdict')
  await host.locator('#backToWatch').click()
  await guest.locator('#backToWatch').tap()
  await host.locator('#marker').click()
  await wait((a,b)=>a.carrying&&b.partner.carrying)
  await guest.locator('#companion').tap()
  await guest.locator('#call').tap()
  await wait((a,b)=>a.canPass && a.signaled && b.signaled)
  await both('lamp')
  await host.keyboard.press('g')
  await wait((a,b)=>!a.carrying && a.partner.carrying && b.carrying)
  await both('pass')
  // In an unseeded run a mistaken vote can allow another cut during
  // the carry. The other player can restore power while the carrier waits.
  for(let i=0;i<4;i++) {
    if(views[0].night.fault!==null) {
      await host.keyboard.press('x')
      await wait(a=>a.nearby==='repair'&&!a.destination)
      await host.keyboard.down('e')
      await wait((a,b)=>a.night.fault===null&&b.night.fault===null)
      await host.keyboard.up('e')
    }
    if (views[1].nearby==='install') await guest.locator('#use').tap()
    else await guest.locator('#marker').tap()
    await wait((a,b)=>a.night.fault!==null || a.phase==='won'&&b.phase==='won')
    if(views[0].phase==='won') break
  }
  assert.equal(views[0].phase,'won')
  assert.equal(views[0].night.reveal,views[1].night.reveal)
  await both('win')
  await host.locator('#restart').click()
  await wait((a,b)=>a.phase==='waiting'&&b.night.round===2)
  await host.locator('#startWatch').click()
  await wait((a,b)=>a.phase==='roam'&&b.phase==='roam')
  assert.ok(views.every(v=>!v.night.log.length && !v.jobs))
  if(advance) {
    advance(125000)
    await wait((a,b)=>a.phase==='lost'&&b.phase==='lost')
    assert.ok(views.every(v=>v.night.reveal))
    await both('loss')
  }
  await touch.detach()
  // A phone can open the next invite in the same tab, then return to
  // its first room without creating another seat or losing its nickname.
  const second=await host.context().newPage()
  try {
    await second.goto(new URL('/watch',url).href)
    await second.locator('#roomKey').waitFor({state:'visible'})
    const newCode=await second.locator('#roomKey').innerText()
    assert.notEqual(newCode,lobbyCode)
    await guest.goto(base+'#'+newCode)
    await guest.locator('#enlist').waitFor({state:'visible'})
    assert.equal(await guest.locator('[name=code]').inputValue(),newCode)
    await guest.locator('#enlist button').tap()
    await wait((a,b)=>b.phase==='waiting'&&b.name==='Violet'&&b.partner?.name==='Gold')
    await guest.goto(base+'#'+lobbyCode)
    await wait((a,b)=>b.name==='Vale'&&b.partner?.name==='Sol'&&a.night.round===b.night.round)
  } finally {await second.close()}
  assert.deepEqual(errors,[])
  console.log('Night watch passed invite, two independent seats, refresh, blackout, joint reset, vote, call, lens handoff, win and replay.'+(advance?' Timed defeat verified.':''))
}
