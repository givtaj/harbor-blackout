import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {Readable} from 'node:stream'
import {mkdtempSync,readFileSync,readdirSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildPlayer,playerFiles} from '../scripts/release.mjs'
import pkg from '../package.json' with {type:'json'}

async function player(t) {
  const temp=mkdtempSync(join(tmpdir(),'ferry-'))
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  const folder=join(temp,'Player with spaces')
  buildPlayer(folder)
  const files=readdirSync(folder,{recursive:true}).filter(p=>statSync(join(folder,p)).isFile())
  assert.deepEqual(files.sort(),[...playerFiles(),'package.json'].sort())
  assert.ok(files.every(p=>!/(node_modules|output|\.env|\.git|test|\.log|\.map)/.test(p)))
  const manifest=JSON.parse(readFileSync(join(folder,'package.json')))
  assert.equal(manifest.private,true)
  assert.equal(manifest.license,'AGPL-3.0-only')
  assert.equal(manifest.repository,pkg.repository)
  for(const name of ['LICENSE','NOTICE.md','docs/licenses/CC-BY-4.0.txt'])
    assert.deepEqual(readFileSync(join(folder,name)),readFileSync(new URL('../'+name,import.meta.url)))
  assert.equal(manifest.version,pkg.version)
  assert.equal(manifest.dependencies,undefined)
  return import(pathToFileURL(join(folder,'server.mjs')))
}

test('Standalone edition serves just the ferry, giving all shipped client assets their expected types',async t=>{
  const {gameServer,ferryAssets}=await player(t)
  const host=gameServer().listen(0,'127.0.0.1')
  await once(host,'listening')
  t.after(()=>new Promise(r=>host.close(r)))
  const base='http://127.0.0.1:'+host.address().port
  const get=path=>fetch(base+path)
  const home=await (await get('/')).text()
  assert.match(home,/The Last Ferry/)
  assert.ok(home.includes('data-release="'+pkg.version+'"'))
  assert.ok(home.includes('data-desktop="false"'))
  assert.equal(await (await get('/ferry')).text(),home)
  for(const name of ferryAssets) {
    const path=name==='ferry/index.html'?'/ferry/':'/'+name
    const r=await get(path)
    assert.equal(r.status,200,path)
    const type={js:'text/javascript',html:'text/html',css:'text/css',png:'image/png',svg:'image/svg+xml'}[name.split('.').at(-1)]
    assert.ok(r.headers.get('content-type').startsWith(type),name)
    assert.ok((await r.arrayBuffer()).byteLength>50,name)
  }
  for(const path of ['/watch','/harbor','/crossing','/api/state','/api/watch','/api/harbor','/api/crossing',
    '/harbor/client.js','/server.mjs','/ferry/engine.mjs','/package.json','/release/PLAY.txt',
    '/LICENSE','/NOTICE.md','/docs/licenses/CC-BY-4.0.txt'])
    assert.equal((await get(path)).status,404,path)
  const r=await fetch(base+'/api/ferry',{method:'POST',headers:{origin:base,'content-type':'application/json',
    authorization:'Bearer '+randomUUID()},body:'{}'})
  assert.equal(r.status,200)
  const s=await r.json()
  assert.equal(s.invite.base,base+'/ferry')
  assert.equal(s.phase,'waiting')
})

// Exercise both HTTP handlers with synthetic socket addresses. No listener
// is bound to the LAN, and no real network name or invitation is saved.
test('Private-network guest root, manual invitation, wrong subnet and session roles in a packaged room',async t=>{
  const {wifiServers}=await player(t)
  const lan={address:'192.168.53.20',netmask:'255.255.255.0'}
  let now=1000
  const {host,guest}=wifiServers(lan,()=>now,()=>0)
  t.after(()=>{host.close();guest.close()})
  const hostSession=randomUUID(),guestSession=randomUUID()
  const run=(server,token,body,options={})=>new Promise((resolve,reject)=>{
    const remote=server===guest
    const authority=(remote?lan.address:'127.0.0.1')+':4188'
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
    req.url=options.path??(body?'/api/ferry':'/')
    req.method=body?'POST':'GET'
    req.headers={host:authority,origin:options.origin??('http://'+authority),
      authorization:'Bearer '+token,'content-type':'application/json'}
    req.socket={localPort:4188,remoteAddress:options.ip??(remote?'192.168.53.52':'127.0.0.1')}
    const res={statusCode:200,setHeader(){},end(data) {
      try {
        assert.equal(this.statusCode,options.status??200)
        resolve(body?JSON.parse(data):data.toString())
      }catch(e){reject(e)}
    }}
    server.emit('request',req,res)
  })
  assert.match(await run(guest,null,null),/The Last Ferry/)
  await run(guest,null,null,{ip:'192.168.54.1',status:403})
  await run(guest,guestSession,{},{status:401})
  const a=await run(host,hostSession,{})
  assert.equal(a.invite.base,'http://192.168.53.20:4188/ferry')
  const join={name:'Pearl',join:a.invite.code}
  await run(guest,guestSession,join,{origin:'http://127.0.0.1:4188',status:403})
  await run(guest,hostSession,{},{status:401})
  const b=await run(guest,guestSession,join)
  assert.equal(b.host,false)
  assert.equal(b.invite,undefined)
  assert.equal(b.name,'Pearl')
  const start={seq:1,round:1,input:{type:'start'}}
  await run(guest,guestSession,start,{status:400})
  await run(host,hostSession,start)
  now+=2000
  const paired=await run(guest,guestSession,{})
  assert.equal(paired.phase,'playing')
  assert.equal(paired.t,2000)
  assert.equal(paired.partner.name,'Skipper')
  for(const hidden of ['log','calls','traitor','mole','verdict','token','invite'])
    assert.ok(!JSON.stringify(paired).includes('"'+hidden+'":'))
  now+=8100
  assert.equal((await run(host,hostSession,{})).partner.online,false)
  assert.equal((await run(guest,guestSession,{})).name,'Pearl')
  assert.equal((await run(host,hostSession,{})).partner.online,true)
})
