import assert from 'node:assert/strict'
import {tideAt} from '../public/ferry/chart.js'

// Play a different story from the paired launch. Leave all five locals
// free, follow conflicting radio reports, restore a stolen battery and
// defend the beacon. Use only inputs a player can make from the screen.
export async function playSolo({page,view,command,advance,go,use,key,shot,until}) {
  await page.getByText('Start solo',{exact:true}).click()
  await until(()=>view().phase==='playing','solo start')
  assert.equal(view().partner,null)
  const wait=advance
  const walk=async(where,ms)=>{await go(0,where);await wait(ms)}
  const work=async ms=>{await use(0);await wait(ms)}
  const press=async(k,ms)=>{await key(0,k);await wait(ms)}
  await wait(100)
  await work(865)
  await walk('Salt warehouse',6200)
  await work(650)
  await walk([5.27,-2.7],3390)
  await command(0,t=>t.locator('#rounds').click())
  await wait(850)
  await work(980)
  await walk([5.39,2.87],2800)
  await work(830)
  assert.deepEqual(view().bag,['tools','cell','fuel'])
  await walk('Exit store',6500)
  await work(600)
  await walk('North light',6500)
  await work(2000)
  await walk('Fuel tank',13200)
  await work(1650)
  await page.locator('#extra[data-act=build]').waitFor()
  assert.match(await page.locator('#extra b').innerText(),/Padlock fuel/)
  await shot(page,'padlock')
  await command(0,t=>t.locator('#extra').click())
  await wait(100)
  assert.ok(view().padlock>73000)
  await page.getByText('Fuel 1/2 · Lock 75s').waitFor()
  await walk('Tunnel east',10000)
  await work(580)
  await walk([5.69,-1.23],1620)
  await work(990)
  await walk('Exit east',1640)
  await work(540)
  await walk('Fuel tank',11000)
  await work(1500)
  await wait(2150)
  const reports=view().messages
  const witness=reports.find(m=>m.text.includes('cut the mooring')&&m.from==='Ivo')
  const suspect=witness?.text.split(' ')[0]
  assert.equal(suspect,'Inés')
  assert.ok(reports.some(m=>m.from===suspect&&m.text.includes('pulled the battery')))
  assert.equal(view().fuel,2)
  assert.equal(view().light,false)
  await page.keyboard.press('m')
  await page.locator('#chart').waitFor()
  await shot(page,'evidence')
  await page.keyboard.press('Escape')

  await walk('North light',13500)
  await work(930)
  await work(1990)
  assert.ok(view().light)
  await work(2040)
  assert.ok(view().boost)
  for(let i=0;i<69;i++){
    await wait(600)
    if(view().nearby?.name!==suspect)continue
    await page.locator('#map').click()
    await command(0,t=>t.locator('#sightings button',{hasText:suspect}).click())
    await page.locator('#back').click()
    await page.locator('#more').click()
    await command(0,t=>t.locator('#actions [data-act=push]').click())
    await wait(120)
    await press('q',1040)
    break
  }
  assert.equal(view().cuffedName,suspect)
  await shot(page,'intercept')
  await walk('Fuel tank',12800)
  for(let i=0;i<130&&view().level<4;i++) {
    const s=view(),front=s.front&&tideAt(s.front,[s.x,s.z])
    if(s.down)await press('v',2400)
    else if(s.action?.match(/Revive|Throw line/))await work(2800)
    else if(front?.inPath&&front.impact>0&&!s.dodge) {
      if(front.impact<300)await press('Space',330)
      else await wait(Math.min(1300,Math.max(1,Math.round(front.impact-210))))
    }else if(s.dogs.some(d=>Math.hypot(s.x-d.pos[0],s.z-d.pos[1])<2.1))await press('j',560)
    else await wait(1300)
  }
  assert.equal(view().level,4)
  for(let i=0;i<7&&view().zone!=='ship';i++) {
    if(view().down)await press('v',2600)
    else if(view().action==='Board ferry')await work(500)
    else await walk('Ferry',2400)
  }
  assert.equal(view().zone,'ship')
  await walk('Bow',2900)
  await work(1280)
  assert.ok(view().lines[0].ms>14000)
  await walk('Stern',3600)
  await work(1300)
  assert.ok(view().departure)
  await shot(page,'cast-off')
  await wait(8400)
  assert.equal(view().phase,'won')
  const v=view().verdict
  assert.ok(v.escaped.includes(view().name))
  assert.equal(v.traitor,suspect)
  assert.equal(v.calls[0].suspect,suspect)
  assert.ok(v.log.some(e=>e.kind==='sabotage'&&e.text.includes('pulled the battery')))
  assert.ok(v.log.some(e=>e.kind==='lie'&&e.text.includes('framed')))
  await page.locator('#reveal').click()
  await shot(page,'proof')
  await page.locator('#timeline li').last().scrollIntoViewIfNeeded()
  await shot(page,'ending')
  console.log('Solo escape passed a real battery theft, conflicting reports, restoration, an arrest and both lines.')
}
