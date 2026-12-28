// Run from the checkout so only QA needs Playwright. Unpack the distributable
// into an empty path with spaces. The player starts without an npm install.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import info from '../package.json' with {type:'json'}
import {playerFiles} from '../scripts/release.mjs'

const dir=resolve(process.argv[2]||'output/releases/v'+info.version)
const manifest=JSON.parse(readFileSync(join(dir,'manifest.json')))
const out=resolve('output/playwright/ferry/release-v'+info.version)
mkdirSync(out,{recursive:true})
const tmp=mkdtempSync(join(tmpdir(),'Ferry player test '))
const portable=join(tmp,'The Last Ferry Portable')
const contents=join(tmp,'The Last Ferry.app','Contents')
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const run=(bin,args)=>execFileSync(bin,args,{stdio:'inherit'})
const verify=folder=>{
  assert.ok(!existsSync(join(folder,'node_modules')))
  assert.deepEqual(Object.keys(manifest.modules).sort(),playerFiles())
  for(const [name,sum] of Object.entries(manifest.modules)) {
    assert.equal(hash(join(folder,name)),sum,name)
    assert.equal(hash(name),sum,'Source changed since build: '+name)
  }
}
async function browser(folder,url,solo=false) {
  const env={...process.env,FERRY_BUILD:folder}
  if(url)env.HARBOR_URL=url
  else delete env.HARBOR_URL
  const p=spawn(process.execPath,['test/ferry.browser.mjs',...(solo?['--solo']:[])],{env,stdio:'inherit'})
  const [code]=await once(p,'exit')
  assert.equal(code,0,'Browser test failed')
}
async function realtime(folder,bin,desktop) {
  const child=spawn(bin,desktop?['server.mjs','--desktop']:['server.mjs'],{
    cwd:folder,env:{PATH:'/usr/bin:/bin',PORT:'0'},stdio:['pipe','pipe','inherit']})
  const done=once(child,'exit')
  const lines=createInterface({input:child.stdout})
  try {
    const [line]=await once(lines,'line',{signal:AbortSignal.timeout(10000)})
    const url=desktop?JSON.parse(line).url:line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    const home=await (await fetch(url)).text()
    assert.ok(home.includes('data-release="'+info.version+'"'))
    assert.ok(home.includes('data-desktop="'+desktop+'"'))
    assert.equal((await fetch(url+'/watch')).status,404)
    assert.equal((await fetch(url+'/server.mjs')).status,404)
    await browser(folder,url)
  } finally {
    lines.close()
    if(desktop)child.stdin.end()
    else child.kill('SIGTERM')
    const timer=setTimeout(()=>child.kill('SIGTERM'),4000)
    const [code,signal]=await done
    clearTimeout(timer)
    if(desktop)assert.equal(code,0,'Host did not stop on launcher exit')
    else assert.equal(signal,'SIGTERM')
  }
}
try {
  assert.equal(manifest.private,true)
  assert.equal(manifest.version,info.version)
  for(const entry of manifest.archives) {
    const archive=join(dir,entry.file)
    assert.equal(hash(archive),entry.sha256)
    run('unzip',['-q',archive,'-d',tmp])
  }
  verify(portable)
  if(existsSync(contents)&&process.platform==='darwin'&&process.arch==='arm64') {
    const game=join(contents,'Resources','game')
    const runtime=join(contents,'Helpers','node')
    verify(game)
    run('codesign',['--verify','--deep','--strict',join(tmp,'The Last Ferry.app')])
    assert.equal(execFileSync(runtime,['--version'],{encoding:'utf8'}).trim(),manifest.node)
    const relay=join(contents,'Helpers','cloudflared')
    assert.equal(hash(relay),manifest.relay.sha256)
    assert.equal(hash(join(contents,'Resources','cloudflared-LICENSE.txt')),manifest.relay.license)
    assert.ok(execFileSync(relay,['--version'],{encoding:'utf8'}).includes(manifest.relay.version))
    const harness=join(tmp,'Test launcher')
    run('swiftc',['-module-cache-path',resolve('output/release-qa/swift-cache'),
      'release/mac/Launcher.swift','test/launcher/main.swift','-o',harness])
    run(harness,[join(tmp,'The Last Ferry.app'),out,info.version])
    await realtime(game,runtime,true)
  }
  await realtime(portable,process.execPath,false)
  await browser(portable)
  await browser(portable,null,true)
  for(const file of ['test/wifi.browser.mjs','test/ferry.crew.browser.mjs'])
    execFileSync(process.execPath,[file],{env:{...process.env,FERRY_BUILD:portable,FERRY_HOST:''},stdio:'inherit'})
  console.log('Release passed archive digests, clean extraction, server entry points and local Chrome play.')
}finally{
  rmSync(tmp,{recursive:true,force:true})
}
