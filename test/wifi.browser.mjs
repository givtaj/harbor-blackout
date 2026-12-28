// Run the actual guest and host in Chrome, but route every request straight
// into the paired HTTP handlers. Nothing is bound to an external interface.
import {launchLocalBrowser} from './local-browser.mjs'
import {Readable} from 'node:stream'
import {execFileSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import info from '../package.json' with {type:'json'}

const source=process.env.FERRY_BUILD||'.'
const {wifiServers}=await import(pathToFileURL(resolve(source,'server.mjs')))
const out=resolve('output/playwright/ferry/release-v'+info.version,'network')
const browser=await launchLocalBrowser(out)
const lan={address:'192.168.53.20',netmask:'255.255.255.0'}
let time=1000
const {host,guest}=wifiServers(lan,()=>time,()=>0)
const here='http://127.0.0.1:4188',there='http://'+lan.address+':4188'
const errors=[],collisions=[]
const sizes=[[320,568],[375,667],[390,844],[412,915],[768,1024],[568,320],[667,375],[844,390]]
async function client(remote) {
  const page=await browser.newPage({viewport:remote?{width:390,height:844}:{width:1280,height:800},
    isMobile:remote,hasTouch:remote,deviceScaleFactor:1,serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',async route=>{
    const incoming=route.request()
    const {host:authority,origin,pathname}=new URL(incoming.url())
    if(origin!==(remote?there:here)) {
      errors.push('Unexpected request outside the test transport')
      return route.abort()
    }
    const req=Readable.from(incoming.postDataBuffer()?[incoming.postDataBuffer()]:[])
    req.url=pathname
    req.method=incoming.method()
    req.headers={...await incoming.allHeaders(),host:authority}
    req.socket={localPort:4188,remoteAddress:remote?'192.168.53.22':'127.0.0.1'}
    const response=await new Promise(resolve=>{
      const headers={}
      const res={statusCode:200,setHeader(key,value){headers[key]=value},end(body){
        if(this.statusCode!==200)errors.push([pathname,this.statusCode])
        resolve({body,status:this.statusCode,headers})
      }}
      ;(remote?guest:host).emit('request',req,res)
    })
    await route.fulfill(response).catch(e=>{if(!page.isClosed())errors.push(e.message)})
  })
  return page
}
const snap=(p,file)=>p.screenshot({path:join(out,file+'.png')})
async function inspect(page,group,list) {
  for(const [width,height] of list) {
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    await snap(page,group+'-'+width)
    const issues=await page.evaluate(()=>{
      const keys=['mission','radio','mast','radar','survival','stick','pack','quick','use','extra','intro','outcome']
      const boxes=keys.map(id=>({id,...document.getElementById(id).getBoundingClientRect().toJSON()}))
        .filter(b=>b.width&&b.height)
      const problems=[]
      for(const a of boxes) {
        if(a.left<-.5||a.right>innerWidth+.5||a.top<-.5||a.bottom>innerHeight+.5)
          problems.push([a.id,'edge'])
        for(const b of boxes){
          if(b.id>=a.id)continue
          const width=Math.min(a.right,b.right)-Math.max(a.left,b.left)
          const height=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
          if(width>4&&height>4)problems.push([a.id,b.id,Math.round(width),Math.round(height)])
        }
      }
      if(document.documentElement.scrollWidth>innerWidth)problems.push(['horizontal overflow'])
      return problems
    })
    if(issues.length)collisions.push({group,width,height,issues})
  }
}
try {
  assert.ok(!host.listening&&!guest.listening)
  const desktop=await client(false)
  await desktop.goto(here+'/ferry')
  await desktop.locator('#loading').waitFor({state:'hidden'})
  await desktop.locator('#qr').waitFor()
  await desktop.locator('#name').fill('Reef')
  await desktop.locator('#name').blur()
  await snap(desktop,'invite')
  const code=await desktop.locator('#code').innerText()
  assert.equal(await desktop.locator('#networkType').textContent(),'Scan on the same Wi-Fi')
  const expected=there+'/ferry#'+code
  let invitation=expected
  if(process.platform==='darwin') {
    invitation=execFileSync('swift',['-module-cache-path',resolve('output/release-qa/swift-cache'),
      'test/launcher/ReadQR.swift',join(out,'invite.png')],{encoding:'utf8'}).trim()
    assert.equal(invitation,expected)
  }
  const phone=await client(true)
  await phone.goto(invitation)
  await phone.locator('#loading').waitFor({state:'hidden'})
  assert.equal(await phone.locator('[name=code]').inputValue(),code)
  await inspect(phone,'join',[[320,568],[568,320],[844,390],[390,844]])
  await phone.locator('[name=guest]').fill('Pearl')
  await phone.locator('#join button').tap()
  await desktop.getByText('Start together').waitFor()
  assert.equal(await phone.locator('#guestName').textContent(),'Reef')
  await phone.close()
  time+=8200
  await desktop.locator('#replace').click()
  // With two places still open, the old invitation stays visible until
  // the host receives the response that actually removed this guest.
  await desktop.locator('#replace').waitFor({state:'hidden'})
  await desktop.waitForFunction(old=>document.getElementById('code').textContent!==old,code)
  const current=await desktop.locator('#code').innerText()
  assert.notEqual(current,code)
  const replacement=await client(true)
  await replacement.goto(there+(process.env.FERRY_BUILD?'/':'/ferry'))
  await replacement.locator('#loading').waitFor({state:'hidden'})
  await replacement.locator('[name=code]').fill(current.toLowerCase())
  await replacement.locator('[name=guest]').fill('Violet')
  await replacement.locator('#join button').tap()
  await desktop.getByText('Start together').click()
  await replacement.locator('#play').waitFor()
  await inspect(replacement,'play',sizes)
  const response=replacement.waitForResponse(r=>r.request().postDataJSON()?.input?.type==='use')
  await replacement.locator('#use').tap()
  await response
  time+=1500
  await replacement.locator('#pack [data-slot="0"]',{hasText:'Tools'}).waitFor()
  await inspect(replacement,'picked',[[320,568],[390,844],[568,320],[844,390]])
  await replacement.reload()
  await replacement.locator('#loading').waitFor({state:'hidden'})
  await replacement.locator('#play').waitFor()
  assert.equal(await replacement.locator('#myName').textContent(),'Violet')
  await replacement.locator('#pack [data-slot="0"]',{hasText:'Tools'}).waitFor()
  await replacement.locator('#more').tap()
  await snap(replacement,'actions-landscape')
  await replacement.locator('#back').tap()
  await replacement.locator('#map').tap()
  await snap(replacement,'chart-landscape')
  await replacement.setViewportSize({width:320,height:568})
  await replacement.waitForFunction(()=>innerWidth===320&&innerHeight===568)
  await replacement.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await snap(replacement,'chart-small')
  await replacement.close()
  const fallback=await client(true)
  await fallback.addInitScript(()=>{
    if(sessionStorage.getItem('tried'))return
    sessionStorage.setItem('tried','yes')
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args) {
      return type==='webgl2'?null:get.call(this,type,...args)
    }
  })
  await fallback.goto(there+'/ferry')
  await fallback.locator('#recovery').waitFor()
  assert.match(await fallback.locator('#retryTitle').innerText(),/WebGL 2/)
  await snap(fallback,'graphics-fallback')
  await fallback.locator('#reload').tap()
  await fallback.locator('#recovery').waitFor({state:'hidden'})
  await fallback.locator('#loading').waitFor({state:'hidden'})
  assert.ok(await fallback.locator('#join').isVisible())
  assert.deepEqual(errors,[])
  assert.deepEqual(collisions,[])
  console.log('Simulated private network passed the QR link, replacement invite, manual code, phone refresh and eight touch layouts.')
} finally {
  await browser.close()
  host.close();guest.close()
}
