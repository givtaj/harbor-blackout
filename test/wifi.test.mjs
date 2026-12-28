import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { gameServer, onSubnet, wifiInterface } from '../server.mjs'
import { invitation } from '../public/harbor/invite.js'

function privateView(view,forbidden) {
  const serialized=JSON.stringify(view)
  assert.ok(!Object.hasOwn(view.night,'reveal'))
  for (const word of [...forbidden,'"traitor"', '"armed"', '"checks"', '"firstTrace"', '"seat"', '"token"', '"inventory"', '"owner"', '"draw"', '"gripUntil"']) {
    assert.ok(!serialized.includes(word),'Private data in a response')
  }
}
async function service(t) {
  let now=100000
  const server=gameServer(()=>now,()=>0).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(r=>server.close(r)))
  const base='http://127.0.0.1:'+server.address().port
  async function send(token,body={},status=200,extra={}) {
    const r=await fetch(base+'/api/watch',{method:'POST',
      headers:{'content-type':'application/json',origin:base,authorization:'Bearer '+token,...extra},
      body:JSON.stringify(body)})
    const data=await r.json()
    assert.equal(r.status,status,data.error)
    if (status!==200) assert.deepEqual(Object.keys(data),['error'])
    return data
  }
  return {send,base,tick:ms=>{now+=ms}}
}
const act=(seq,type,more={},round=1)=>({seq,round,input:{type,...more}})

test('Wi-Fi is explicit and scoped to one assigned private IPv4 interface and its subnet',()=>{
  const mock=(address,netmask='255.255.255.0')=>({address,netmask,internal:false})
  const wired=mock('10.0.0.10'),wifi=mock('192.168.10.25')
  const options={en0:[wired],en1:[wifi]}
  assert.throws(()=>wifiInterface(undefined,options))
  assert.throws(()=>wifiInterface('192.168.10.26',options))
  for (const bad of ['127.0.0.1','0.0.0.0','::','fe80::a','192.0.2.1','172.32.0.23','100.64.2.1']) {
    assert.throws(()=>wifiInterface(bad,{en0:[mock(bad)]}))
  }
  const lan=wifiInterface(wifi.address,options)
  assert.ok(onSubnet('192.168.10.2',lan))
  assert.ok(!onSubnet('192.168.11.2',lan))
  assert.ok(!onSubnet('127.0.0.1',lan))
  assert.ok(!onSubnet('::ffff:192.168.10.2',lan))
  assert.ok(!onSubnet('198.51.100.8',lan))
  assert.ok(!onSubnet('172.16.0.128',mock('172.16.0.1','255.255.255.128')))
  const modules=invitation('http://192.168.255.254:65535/#ABCDEFG')
  assert.equal(modules.length,29)
  assert.ok(modules.every(r=>r.length===29 && r.every(bit=>typeof bit==='boolean')))
  assert.throws(()=>invitation('a'.repeat(54)))
})

test('one invite claims one guest, reconnects idempotently and gives neither seat administrative or role data',async t=>{
  const {send,base,tick}=await service(t)
  const host=randomUUID(),guest=randomUUID(),extra=randomUUID()
  const lobby=await send(host)
  assert.equal(lobby.invite.base,base+'/watch')
  assert.match(lobby.invite.code,/^[A-HJ-NP-Z2-9]{7}$/)
  assert.equal(lobby.phase,'waiting')
  const code=lobby.invite.code
  await send(guest,{join:code,name:'Inés'},400)
  await send(guest,{join:code,name:'<img>'},400)
  await send(guest,{join:code,name:'Name',id:0},400)
  await send(guest,{join:code,name:'Guest'},403,{origin:'https://example.test'})
  const join={join:code,name:'Violet'}
  const [a,b]=await Promise.all([send(guest,join),send(guest,join)])
  assert.deepEqual(a,b)
  assert.equal(a.host,false)
  assert.equal(a.partner.name,'Gold')
  assert.equal((await send(host)).partner.name,'Violet')
  await send(extra,join,404)
  await send(guest,act(1,'restart'),400)
  await send(guest,act(1,'start'),400)
  await send(guest,act(1,'invite'),400)
  await send(host,act(1,'invite'),400)
  await send(host,act(1,'name',{name:'VIOLET'}),400)
  await send(guest,act(1,'name',{name:'Kai'}))
  assert.equal((await send(host)).partner.name,'Kai')
  await send(host,act(1,'start'))
  await send(guest,act(2,'name',{name:'Alex'}),400)
  await send(guest,{...act(2,'sync'),id:0},400)
  await send(guest,act(2,'move',{x:0,z:1,run:true,role:'crew'}),400)
  await send(guest,act(4,'sync'),409)
  const step=act(2,'move',{x:1,z:0,run:false})
  await send(guest,step)
  tick(220)
  const after=await send(guest,step)
  assert.equal(after.seq,2)
  assert.ok(after.x>a.x)
  assert.deepEqual(after,await send(guest))
  const hostView=await send(host)
  assert.equal(hostView.partner.x,after.x)
  assert.equal(hostView.x,after.partner.x)
  assert.equal(after.partner.job,null)
  for(const view of [hostView,after]) privateView(view,[host,guest,code])
  await send(host,act(2,'pause'))
  tick(4000)
  assert.equal((await send(guest)).phase,'paused')
  await send(guest,act(3,'resume'))
  tick(140000)
  const lost=await send(guest)
  assert.equal(lost.phase,'lost')
  assert.equal(lost.night.reveal,'Inés')
  assert.equal((await send(host)).night.reveal,lost.night.reveal)
  const replay=await send(host,act(3,'restart'))
  assert.equal(replay.phase,'waiting')
  assert.equal(replay.night.round,2)
  assert.equal(replay.partner.name,'Kai')
  privateView(replay,[host,guest,code])
  await send(guest,act(4,'pause'),409)
  assert.equal((await send(host,act(4,'start',{},2))).phase,'roam')
  assert.equal((await send(guest,act(4,'sync',{},2))).night.round,2)
})
test('disconnect timeout releases the job, preserves the returning guest and allows explicit replacement',async t=>{
  const {send,tick}=await service(t)
  const host=randomUUID(),guest=randomUUID()
  const {invite}=await send(host)
  await send(guest,{join:invite.code,name:'Gale'})
  await send(host,act(1,'start'))
  await send(guest,act(1,'join',{job:'gate'}))
  tick(1000)
  assert.equal((await send(host)).partner.job,'gate')
  tick(7200)
  const gone=await send(host)
  assert.equal(gone.partner.online,false)
  assert.equal(gone.suggestion,'gate')
  const refreshed=await send(guest)
  assert.equal(refreshed.joined,null)
  assert.equal((await send(host)).partner.online,true)
  tick(9000)
  const replacement=await send(host,act(2,'invite'))
  assert.notEqual(replacement.invite.code,invite.code)
  assert.equal(replacement.partner,null)
  await send(guest,{join:invite.code,name:'Gale'},404)
  await send(guest,act(2,'sync'),401)
  const join={join:replacement.invite.code,name:'Wind'}
  assert.equal((await send(randomUUID(),join)).name,'Wind')
  tick(1800001)
  await send(host,act(3,'sync'),401)
  await send(randomUUID(),join,404)
})
test('the default server keeps the new code private and serves only public modules', async t=>{
  const {base}=await service(t)
  for (const path of ['/watch','/harbor/night.js','/harbor/invite.js','/harbor/watch.js']) {
    const r=await fetch(base+path)
    assert.equal(r.status,200)
    assert.equal(r.headers.get('referrer-policy'),'no-referrer')
    await r.body.cancel()
  }
  for(const path of ['/harbor/night.mjs','/harbor/engine.mjs','/server.mjs','/.git/config']) {
    const r=await fetch(base+path)
    assert.equal(r.status,404)
    await r.body.cancel()
  }
})
