// Serve only the static build, nested at the repository path. The live
// check uses fresh Chrome contexts and never injects time or random draws.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {extname,join,resolve} from 'node:path'
import {rooms,tideAt} from '../public/ferry/chart.js'
import {buildPages} from '../scripts/pages.mjs'
import {actions} from './ferry.actions.mjs'
import {playSolo} from './ferry.solo.mjs'
import {launchLocalBrowser} from './local-browser.mjs'

const live=process.argv.includes('--live')
const output=resolve('output/playwright',live?'pages-live':'pages')
const base='/harbor-blackout/'
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript',
  '.css':'text/css','.png':'image/png','.svg':'image/svg+xml'}
let server,url='https://givtaj.github.io'+base,scripted=false
if(!live) {
  const dist=resolve('output/pages')
  const files=buildPages(dist,process.env.GITHUB_SHA)
  server=createServer((req,res)=>{
    const file=req.url.slice(base.length)||'index.html'
    if(req.method!=='GET'||!req.url.startsWith(base)||!files.has(file))return res.writeHead(404).end()
    let content=readFileSync(join(dist,file))
    // Only the last local run uses a deterministic clock and draw. Keep
    // this fixture entirely outside of the published files.
    if(scripted&&file.endsWith('/public/ferry/solo.js'))
      content=content.toString().replace('soloSession()','soloSession(()=>self.testTime||0,()=>0)')
    res.writeHead(200,{'Content-Type':types[extname(file)]||'text/plain','Cache-Control':'no-store'})
    res.end(content)
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  url='http://127.0.0.1:'+server.address().port+base
}
const browser=await launchLocalBrowser(output)
const errors=[]
const shot=(page,name)=>page.screenshot({path:join(output,name+'.png')})
async function run(width,height,touch,label) {
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1})
  page.setDefaultTimeout(15000)
  const v=[]
  const view=()=>v[0]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push('HTTP '+r.status()+' '+r.url())})
  page.on('request',req=>{
    if(req.method()!=='GET'||!req.url().startsWith(url)||req.url().includes('/api/'))
      errors.push('Unexpected request '+req.method()+' '+req.url())
  })
  // Observe only the public messages at the renderer boundary.
  await page.exposeFunction('recordView',({status,data})=>{
    if(status!==200){errors.push(data.error);return}
    if(!['won','lost'].includes(data.phase)&&/"(mole|verdict|traitor|plot|stolen|bait|goal|draw|token|log|calls|invite|runners)":/.test(JSON.stringify(data)))
      errors.push('Private state on message port')
    if(data.crew.some(p=>'bag' in p||p.hidden&&'x' in p))errors.push('Hidden person data')
    v[0]=data
  })
  await page.addInitScript(()=>{
    window.Worker=class extends Worker {
      constructor(...args){super(...args);this.addEventListener('message',e=>window.recordView(e.data))}
      postMessage(body,...args){
        if(body.input?.type==='go')window.chartPick=body.input.pos
        super.postMessage(body,...args)
      }
    }
  })
  async function until(check,description) {
    const end=Date.now()+15000
    while(Date.now()<end) {
      if(errors.length)throw Error(errors[0])
      if(check())return
      await new Promise(resolve=>setTimeout(resolve,25))
    }
    throw Error('Timed out waiting for '+description+' at '+view()?.t)
  }
  const press=selector=>touch?page.locator(selector).tap():page.locator(selector).click()
  try {
    await page.goto(url)
    await page.locator('#loading').waitFor({state:'hidden'})
    await until(()=>view()?.phase==='waiting','solo menu')
    assert.equal(page.workers().length,1)
    assert.equal(await page.locator('#start').innerText(),'Start solo')
    for(const id of ['join','name','invitation','roster','management','waiting','recovery'])
      assert.equal(await page.locator('#'+id).isVisible(),false,id)
    assert.equal(await page.locator('#hostGuide').getAttribute('href'),'https://github.com/givtaj/harbor-blackout#bring-up-to-three-friends')
    const src=await page.getByText('Source & licenses').getAttribute('href')
    assert.match(src,/^https:\/\/github\.com\/givtaj\/harbor-blackout(\/tree\/[a-f0-9]{40})?$/)
    if(live)console.log('Public build source',src)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      document.getElementById('start').getBoundingClientRect().bottom<=innerHeight))
    await shot(page,label+'-lobby')
    await press('.guideLink')
    await page.locator('.soloTip').waitFor()
    await press('#back')
    await press('#sound')
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true')
    if(scripted){
      const worker=page.workers()[0]
      const stepClock=ms=>worker.evaluate(ms=>{self.testTime=(self.testTime||0)+ms},ms)
      const controls=actions({pages:[page],v,rooms,tideAt,wait:until,stepClock,
        readPick:tab=>tab.evaluate(()=>window.chartPick)})
      await playSolo({page,view,...controls,shot,until})
      await press('#journal [data-close]')
      await press('#again')
      await until(()=>view().phase==='waiting'&&view().round===2,'second lobby')
      await press('#start')
      await until(()=>view().phase==='playing','second run')
      await stepClock(610000)
      await until(()=>view().phase==='lost','storm loss')
      await page.locator('#outcome').waitFor()
      await shot(page,'loss')
      await press('#again')
      await until(()=>view().round===3&&!view().verdict,'fresh replay')
    }else{
      await press('#start')
      await page.locator('#play').waitFor()
      await until(()=>view().phase==='playing'&&view().t>40,'clock')
      assert.equal(view().crew.length,5)
      assert.deepEqual(view().teammates,[])
      if(touch)await press('#use')
      else await page.keyboard.press('e')
      await until(()=>view().bag.length===1,'first supply')
      await shot(page,label+'-supplies')
      const {x,z}=view()
      if(touch){
        await press('#map')
        await page.locator('#routes').getByText('Shelter',{exact:true}).tap()
      }else await page.keyboard.down('a')
      await until(()=>Math.hypot(view().x-x,view().z-z)>.35,'movement')
      if(!touch)await page.keyboard.up('a')
      await shot(page,label+'-movement')
      assert.equal(await page.locator('#waterfront').evaluate(c=>c.getContext('webgl2').getError()),0)
      assert.deepEqual(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('bruma.'))),[])
      await press('#guide')
      await press('#reset');await press('#reset')
      await until(()=>view().phase==='waiting'&&view().round===2,'return to menu')
      await press('#start')
      await until(()=>view().phase==='playing','another voyage')
      await page.reload()
      await page.locator('#loading').waitFor({state:'hidden'})
      await until(()=>view().phase==='waiting'&&view().round===1&&view().seq===0,'new tab session')
    }
    assert.deepEqual(errors,[])
    console.log('PASS',label,'solo, controls, sound toggle and privacy')
  }catch(error){
    console.error(label,errors.slice(0,6),view()?.phase,view()?.t)
    await shot(page,label+'-failure').catch(()=>{})
    throw error
  }finally{await page.close()}
}
try {
  await run(1360,820,false,'desktop')
  await run(390,844,true,'phone')
  if(!live){
    scripted=true
    await run(1280,800,false,'full-run')
  }
}finally{
  await browser.close()
  server?.close()
}
