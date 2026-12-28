import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Readable} from 'node:stream'
import {internetServers} from '../server.mjs'

const origin='https://red-sea-test.trycloudflare.com'
const loopback='http://127.0.0.1:4199'
const command=(seq,type,more={},round=1)=>({seq,round,input:{type,...more}})
function setup(t,open=true){
  let now=1000
  const servers=internetServers(()=>now,()=>0)
  t.after(()=>{servers.host.close();servers.guest.close()})
  if(open)servers.activate(origin)
  function request(remote,path,{token,body,status=200,headers={},ip='127.0.0.1'}={}){
    const base=remote?origin:loopback
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
    req.socket={localPort:4199,remoteAddress:ip}
    req.url=path
    req.method=body?'POST':'GET'
    req.headers={host:new URL(base).host,origin:base,'content-type':'application/json',
      ...(token?{authorization:'Bearer '+token}:{}),
      ...(remote?{'x-forwarded-proto':'https','cf-connecting-ip':'2001:db8::3'}:{}),...headers}
    return new Promise((resolve,reject)=>{
      const response={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},end(raw){
        try{
          assert.equal(this.statusCode,status,path+' '+this.statusCode+' expected '+status)
          const data=this.headers['Content-Type'].startsWith('application/json')?JSON.parse(raw):String(raw)
          resolve({data,headers:this.headers})
        }catch(error){reject(error)}
      }}
      ;(remote?servers.guest:servers.host).emit('request',req,response)
    })
  }
  const skipper=randomUUID()
  const host=async(body={},status)=> (await request(false,'/api/ferry',{token:skipper,body,status})).data
  function guest(cookie,token=randomUUID()){
    return async(body={},status)=>(await request(true,'/api/ferry',{token,body,status,headers:{cookie}})).data
  }
  async function check(join,status){
    const {headers}=await request(true,'/api/boarding',{body:{join},status})
    if(status&&status!==200)return assert.equal(headers['Set-Cookie'],undefined)
    assert.match(headers['Set-Cookie'],/^__Host-ferry=[\w-]+; Path=\/; Secure; HttpOnly; SameSite=Strict$/)
    return headers['Set-Cookie'].split(';')[0]
  }
  return {servers,request,host,skipper,check,guest,tick:ms=>{now+=ms}}
}

test('Only the exact temporary HTTPS guest origin can reach the invitation page and gated ferry assets',async t=>{
  const {request,host,guest,skipper,servers,check}=setup(t,false)
  await request(true,'/',{status:403})
  for(const name of ['http://bogus.trycloudflare.com','https://other.invalid','https://a.trycloudflare.com/','https://a.trycloudflare.com.other.invalid'])
    assert.throws(()=>servers.activate(name))
  servers.activate(origin)
  assert.throws(()=>servers.activate(origin))
  for(const headers of [{host:'127.0.0.1:4199'},{host:'a.trycloudflare.com'},{'x-forwarded-proto':'http'},
    {'cf-connecting-ip':undefined},{origin:'https://other.invalid'}])await request(true,'/',{headers,status:403})
  await request(true,'/',{ip:'192.0.2.1',status:403})
  const {data:gate,headers}=await request(true,'/')
  assert.match(gate,/boarding.js/)
  assert.doesNotMatch(gate,/client.js|waterfront|Skipper|room code/)
  assert.equal(headers['CDN-Cache-Control'],'no-store')
  assert.equal(headers['Referrer-Policy'],'no-referrer')
  assert.match((await request(true,'/ferry/boarding.js')).data,/checking your invitation/i)
  await request(true,'/ferry/client.js',{status:403})
  await request(true,'/api/ferry',{body:{},token:randomUUID(),status:403})
  const {invite}=await host()
  assert.equal(invite.base,origin+'/')
  assert.match(invite.code,/^[a-zA-Z0-9_-]{24}$/)
  assert.ok(!gate.includes(invite.code))
  await check('ABCDEFG',400)
  await check('x'.repeat(24),404)
  await request(true,'/api/boarding',{body:{join:invite.code},headers:{origin:undefined},status:403})
  await request(true,'/api/boarding',{body:{join:invite.code,id:0},status:400})
  const cookie=await check(invite.code)
  assert.equal((await host()).teammates.length,0)
  assert.ok(!cookie.includes(invite.code))
  const page=await request(true,'/ferry',{headers:{cookie}})
  assert.match(page.data,/data-internet="true"/)
  assert.match(page.data,/data-desktop="false"/)
  for(const path of ['/watch','/api/harbor','/api/watch','/api/create','/harbor/client.js','/server.mjs','/ferry/engine.mjs','/package.json'])
    await request(true,path,{headers:{cookie},status:404})
  await guest(cookie,skipper)({},401)
  await guest(cookie)({},401)
  await guest(cookie)({join:'ABCDEFG',name:'Sea'},400)
})

test('Three guests share a single invitation. Each gets one private, retryable seat. Stale links and a fifth player fail.',async t=>{
  const {host,guest,tick,check}=setup(t)
  const {code}= (await host()).invite
  const cookie=await check(code)
  const players=[guest(cookie),guest(cookie),guest(cookie)]
  const join={join:code,name:''}
  const [a,retry,b,c]=await Promise.all([players[0](join),players[0](join),players[1](join),players[2](join)])
  assert.deepEqual(a,retry)
  assert.deepEqual([a.id,b.id,c.id],[1,2,3])
  assert.deepEqual([a.name,b.name,c.name],['Violet','Azure','Pearl'])
  assert.deepEqual((await host()).teammates.map(p=>p.name),['Violet','Azure','Pearl'])
  assert.equal((await host()).invite,undefined)
  await guest(cookie)(join,404)
  await check(code,404)
  for(const player of players){
    const view=await player()
    assert.equal(view.teammates.length,3)
    assert.ok(!view.host&&!view.invite&&!JSON.stringify(view).includes(code))
    for(const input of [command(1,'start'),command(1,'invite'),command(1,'reset'),command(1,'remove',{guest:2,name:'Azure'})])
      await player(input,400)
  }
  await players[2](command(1,'name',{name:'vÍOlet'}),400)
  await host(command(1,'name',{name:'AZURE'}),400)
  await host(command(1,'remove',{guest:2,name:'Violet'}),400)
  const renewed=await host(command(1,'remove',{guest:2,name:'Azure'}))
  assert.notEqual(renewed.invite.code,code)
  await players[1]({},401)
  await players[1](join,404)
  await check(code,404)
  assert.equal((await players[2]()).id,3)
  await players[2](command(1,'name',{name:'Pearl Reef'}))
  const latest=await host(command(2,'invite'))
  await check(renewed.invite.code,404)
  const substitute=guest(cookie)
  const newGuest=await substitute({join:latest.invite.code,name:'Cove'})
  assert.equal(newGuest.id,2)
  await host(command(3,'start'))
  await host(command(4,'remove',{guest:2,name:'Cove'}),400)
  await substitute(command(1,'move',{dir:[-1,0],run:true}))
  tick(200)
  const moved=await substitute(command(1,'move',{dir:[-1,0],run:true}))
  assert.ok(moved.x<newGuest.x)
  assert.deepEqual(moved,await substitute())
  assert.equal(moved.teammates.find(p=>p.id===3).name,'Pearl Reef')
  tick(6100);await host();await players[0]();await players[2]()
  tick(2000)
  assert.equal((await players[2]()).teammates.find(p=>p.id===2).online,false)
  const back=await substitute()
  assert.equal(back.seq,1);assert.equal(back.name,'Cove');assert.equal(back.id,2)
  await host(command(4,'reset'))
  await players[2](command(2,'use'),409)
  assert.equal((await players[2]()).round,2)
  assert.equal((await players[2]()).name,'Pearl Reef')
})

test('A replacement link cannot be used to join mid-match, reuse a role or recover an expired room',async t=>{
  const {host,guest,check,tick}=setup(t)
  const {code}=(await host()).invite
  const cookie=await check(code)
  await host(command(1,'start'))
  await check(code,404)
  await guest(cookie)({join:code,name:'Blue'},404)
  const replay=await host(command(2,'reset'))
  assert.notEqual(code,replay.invite.code)
  await check(code,404)
  const newGuest=guest(cookie)
  await newGuest({join:replay.invite.code,name:'Blue'})
  tick(1800001)
  await newGuest({},401)
  await check(replay.invite.code,404)
})

test('Failed invite attempts have a bounded retry window',async t=>{
  const {host,check,tick}=setup(t)
  const {code}=(await host()).invite
  for(let i=0;i<12;i++)await check('a'.repeat(24),404)
  await check(code,429)
  tick(60001)
  await check(code)
})

test('The lobby holds back an unverified invitation and keeps active seats during an outage',async t=>{
  const {host,guest,check,servers}=setup(t,false)
  assert.equal((await host()).invite,undefined)
  servers.status('Checking the guest path.')
  servers.activate(origin)
  assert.equal((await host()).invite,undefined)
  servers.status('')
  const {code}= (await host()).invite
  const p=guest(await check(code))
  await p({join:code,name:'Reef'})
  servers.status('Reconnecting.')
  const interrupted=await host()
  assert.equal(interrupted.invite,undefined)
  assert.equal(interrupted.linkStatus,'Reconnecting.')
  assert.equal((await p()).linkStatus,undefined)
  assert.equal((await p()).name,'Reef')
  servers.status('')
  const back=await host()
  assert.equal(back.invite.code,code)
  assert.equal(back.teammates[0].name,'Reef')
})
