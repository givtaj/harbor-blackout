// Optional transport for a single playtest. No account, configuration or
// keys are read from the user's Cloudflare environment.
import {spawn} from 'node:child_process'
import {dirname,join} from 'node:path'
import {mkdtempSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'

export async function connectTunnel(port,activate,desktop,onClosed,{health,timeout}={}) {
  const home=mkdtempSync(join(tmpdir(),'ferry-'))
  const binary=desktop?join(dirname(process.execPath),'cloudflared'):process.env.CLOUDFLARED||'cloudflared'
  const child=spawn(binary,['tunnel','--protocol','auto','--no-autoupdate','--metrics','127.0.0.1:0','--grace-period','1s',
    '--url','http://127.0.0.1:'+port],{
    cwd:home,env:{PATH:process.env.PATH,HOME:home,USERPROFILE:home,SystemRoot:process.env.SystemRoot},
    stdio:['ignore','pipe','pipe'],windowsHide:true
  })
  const abort=new AbortController()
  let buffer='',activated=false,origin='',failed,stopped=false
  let registered=false,waiting=false
  const stop=()=>{
    if(stopped)return
    stopped=true
    abort.abort()
    child.kill()
    // Leave the child time to retire the temporary route.
    setTimeout(()=>{if(child.exitCode==null&&child.signalCode==null)child.kill('SIGKILL')},2300).unref()
  }
  process.once('exit',stop)
  const shutdown=()=>{stop();onClosed()}
  process.once('SIGINT',shutdown)
  process.once('SIGTERM',shutdown)
  // Discard provider logs and the temporary hostname. Only the host
  // interface receives a complete invitation, never stdout or a log file.
  function inspect(bytes) {
    buffer=(buffer+bytes.toString()).slice(-8192)
    origin ||= buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=[\s|"])/)?.[0]
    if(!registered&&buffer.includes('Registered tunnel connection')){
      registered=true
      if(waiting&&!stopped)health?.(false,'publishing')
    }
    if(origin)buffer=buffer.slice(-64)
  }
  child.stdout.on('data',inspect)
  child.stderr.on('data',inspect)
  child.on('error',error=>{
    failed=error.code==='ENOENT'?'Install cloudflared or set CLOUDFLARED to its absolute path.':'Could not start the tunnel helper.'
  })
  child.once('close',()=>{
    try{rmdirSync(home)}catch{}
    process.off('exit',stop)
    process.off('SIGINT',shutdown)
    process.off('SIGTERM',shutdown)
    abort.abort()
    failed ||= 'Cloudflare could not open a temporary link. Check your connection and try again.'
    if(activated&&!stopped)onClosed()
  })
  try {
    // A name can be issued before the connector is ready. Let the host
    // enter the lobby while the public browser check is still pending.
    const until=Date.now()+45000
    while(!origin){
      if(failed||stopped||Date.now()>until)throw Error(failed||'Cloudflare could not connect. Check your network and try again.')
      await delay(120)
    }
    if(failed||stopped)throw Error(failed||'Online hosting cancelled.')
    activate(origin)
    activated=true
    const slow=setTimeout(()=>{
      waiting=true
      if(!abort.signal.aborted)health?.(false,registered?'publishing':'connecting')
    },35000)
    const ready=waitForPublication(origin,abort.signal,{timeout}).then(ok=>{
      waiting=false
      clearTimeout(slow)
      if(ok&&health)watchLink(origin,abort.signal,health)
      return ok
    })
    return {stop,ready}
  }catch(error){stop();throw error}
}

// Probing a newly assigned name through the system resolver too soon
// can leave a cached negative answer. Ask Cloudflare about its own public
// hostname first, without a room fragment, cookie or seat credential.
// A user-opened lobby waits while the owner is hosting. Disposable
// checks can set a deadline without expiring an actual host's room.
export async function waitForPublication(origin,signal,{timeout=Infinity,clock=Date.now,pause=delay,request=get}={}){
  const start=clock(),until=start+timeout
  const dns='https://cloudflare-dns.com/dns-query?type=A&name='+new URL(origin).hostname
  let published=false,interval=1250,successes=0
  while(clock()<until&&!signal.aborted){
    if(!published){
      const res=await request(dns,'application/dns-json',signal)
      const data=await res?.json().catch(()=>null)
      // Fall back to the ordinary browser path if the optional DNS
      // endpoint itself cannot be reached.
      published=!data||data.Status===0&&data.Answer?.some(r=>r.type===1)
    }
    if(published&&!signal.aborted){
      successes=await reachable(origin,signal,request)?successes+1:0
      if(successes>=2)return true
    }
    const ms=Math.min(successes?1800:interval,until-clock())
    if(ms>0)await pause(ms,undefined,{signal}).catch(()=>{})
    interval=Math.min(clock()-start>300_000?30000:10000,interval*1.35)
  }
  return false
}

function get(url,accept,signal){
  return fetch(url,{headers:{accept},redirect:'error',
    signal:AbortSignal.any([signal,AbortSignal.timeout(4900)])}).catch(()=>null)
}
async function reachable(origin,signal,request=get){
  const res=await request(origin+'/','text/html',signal)
  if(res?.ok)return (await res.text().catch(()=>'')).includes('/ferry/boarding.js')
  await res?.body?.cancel().catch(()=>{})
  return false
}

// A connected helper can temporarily lose its public route. Keep the
// existing room and guest sessions, suspend copying, then restore the
// same invitation once the browser path is healthy again.
export async function watchLink(origin,signal,health,check=reachable,pause=delay) {
  let up=true,successes=2
  while(!signal.aborted){
    await pause(up?15000:4500,undefined,{signal}).catch(()=>{})
    if(signal.aborted)return
    successes=await check(origin,signal)?Math.min(2,successes+1):0
    if(!signal.aborted&&up!==(successes===2)){
      up=successes===2
      health(up)
    }
  }
}
