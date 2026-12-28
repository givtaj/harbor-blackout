// Optional, explicitly requested build step for the Apple Silicon player.
// The game never installs tools or retrieves code at runtime.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

export const version='2026.12.2'
export const tools=fileURLToPath(new URL('../output/relay/'+version+'/',import.meta.url))
const source='https://github.com/cloudflare/cloudflared/releases/download/'+version
const license='https://raw.githubusercontent.com/cloudflare/cloudflared/'+version+'/LICENSE'
const archive='cloudflared-darwin-arm64.tgz'
const hashes={
  [archive]:'9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3',
  cloudflared:'fc141a98e7ea45a691b9c5b72fde614b1e5f17bf4ae3e499084a8da6d6595082',
  LICENSE:'58d1e17ffe5109a7ae296caafcadfdbe6a7d176f0bc4ab01e12a689b0499d8bd'
}
function verified(file,data){
  if(createHash('sha256').update(data).digest('hex')!==hashes[file])throw Error('Incorrect checksum for '+file)
  return data
}
export function verifyRelay(){
  for(const name of ['cloudflared','LICENSE']){
    const file=join(tools,name)
    if(!existsSync(file))throw Error('Run npm run prepare:relay before building the Mac app. Use --portable for a browser-only package.')
    verified(name,readFileSync(file))
  }
  execFileSync('codesign',['--verify','--strict','-R=anchor apple generic and certificate leaf[subject.OU] = "68WVV388M8"',join(tools,'cloudflared')])
  return {version,sha256:hashes.cloudflared,license:hashes.LICENSE}
}
async function prepare(){
  if(process.platform!=='darwin'||process.arch!=='arm64')throw Error('This helper is only for the Apple Silicon app.')
  mkdirSync(tools,{recursive:true})
  async function get(name,url){
    const file=join(tools,name)
    if(!existsSync(file)){
      const res=await fetch(url,{signal:AbortSignal.timeout(120000)})
      if(!res.ok)throw Error('Cloudflare release download failed ('+res.status+')')
      writeFileSync(file,verified(name,Buffer.from(await res.arrayBuffer())),{flag:'wx'})
    }
    verified(name,readFileSync(file))
  }
  if(!existsSync(join(tools,'cloudflared'))){
    await get(archive,source+'/'+archive)
    const binary=execFileSync('tar',['-xOzf',join(tools,archive),'cloudflared'],{maxBuffer:64000000})
    writeFileSync(join(tools,'cloudflared'),verified('cloudflared',binary),{flag:'wx',mode:0o755})
  }
  await get('LICENSE',license)
  verifyRelay()
  console.log('Verified the signed Cloudflare relay '+version+' and license. No network listener was started.')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await prepare()
