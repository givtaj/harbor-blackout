import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {chmodSync,copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,
  realpathSync,renameSync,statSync,utimesSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import info from '../package.json' with {type:'json'}
import {ferryAssets} from '../server.mjs'
import {tools,verifyRelay} from './relay.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const version=info.version
const title='The Last Ferry'
const base='The-Last-Ferry-'+version
const ensure=path=>mkdirSync(path,{recursive:true})
const run=(bin,args,options={})=>execFileSync(bin,args,{...options,stdio:'inherit'})
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const copy=(from,to,mode=0o644)=>{
  if(!statSync(from).isFile())throw Error('Missing build input '+from)
  ensure(dirname(to))
  copyFileSync(from,to)
  chmodSync(to,mode)
}
const json=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n')

export function playerFiles(){
  return ['LICENSE','NOTICE.md','docs/licenses/CC-BY-4.0.txt',
    'engine.mjs','rules.mjs','ferry/engine.mjs','ferry/tunnel.mjs','harbor/navigation.mjs','server.mjs',
    ...ferryAssets.map(path=>'public/'+path)].sort()
}

// Copy licenses alongside the server and public assets. The HTTP allowlist
// remains separate so the player never exposes files from the checkout.
export function buildPlayer(folder) {
  if(existsSync(folder))throw Error('Choose a new build folder.')
  ensure(folder)
  for(const name of playerFiles())copy(join(root,name),join(folder,name))
  json(join(folder,'package.json'),{
    name:'the-last-ferry',version,license:info.license,repository:info.repository,
    private:true,type:'module',ferryOnly:true,
    engines:info.engines,scripts:{start:'node server.mjs',wifi:'node server.mjs --wifi',internet:'node server.mjs --internet'}
  })
}

function list(dir,prefix='') {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const rel=join(prefix,entry.name)
    if(entry.isDirectory())return list(join(dir,entry.name),rel)
    if(!entry.isFile())throw Error('Unexpected non-file '+rel)
    return [rel]
  }).sort()
}
function zip(dir,output) {
  const parent=dirname(dir)
  const files=list(dir).map(name=>join(basename(dir),name))
  const stamp=new Date('2026-12-28T00:00:00.000Z')
  for(const file of files)utimesSync(join(parent,file),stamp,stamp)
  run('zip',['-q','-X','-6',output,...files],{cwd:parent,env:{...process.env,TZ:'UTC',COPYFILE_DISABLE:'1'}})
  run('unzip',['-tqq',output])
  return {file:basename(output),bytes:statSync(output).size,sha256:sha(output)}
}

function macApp(output,work) {
  if(process.platform!=='darwin'||process.arch!=='arm64')throw Error('Use an Apple Silicon Mac for the Mac package.')
  const runtime=realpathSync(process.execPath)
  const license=resolve(dirname(runtime),'..','LICENSE')
  if(!existsSync(license)||!readFileSync(license,'utf8').includes('Node.js'))
    throw Error('Use a Node distribution with the matching LICENSE next to bin/.')
  const bundle=join(output,title+'.app'), contents=join(bundle,'Contents')
  const resources=join(contents,'Resources')
  const executable=join(contents,'MacOS','TheLastFerry')
  ensure(dirname(executable));ensure(resources)
  const cache=join(root,'output','release-qa','swift-cache')
  ensure(cache)
  const swift=['-module-cache-path',cache,'-O','-target','arm64-apple-macosx14.0']
  const src=name=>join(root,'release','mac',name)
  run('swiftc',[...swift,src('Launcher.swift'),src('main.swift'),'-o',executable])
  const iconset=join(work,'Ferry.iconset'), icon=join(work,'make-icon')
  ensure(iconset)
  run('swiftc',[...swift,src('Icon.swift'),'-o',icon])
  run(icon,[join(root,'public','mark.svg'),iconset])
  run('iconutil',['-c','icns','-o',join(resources,'Ferry.icns'),iconset])
  copy(src('Harbor.jpg'),join(resources,'Harbor.jpg'))
  copy(runtime,join(contents,'Helpers','node'),0o755)
  copy(license,join(resources,'Node-LICENSE.txt'))
  copy(join(tools,'cloudflared'),join(contents,'Helpers','cloudflared'),0o755)
  copy(join(tools,'LICENSE'),join(resources,'cloudflared-LICENSE.txt'))
  copy(join(root,'release','PLAY.txt'),join(resources,'PLAY.txt'))
  buildPlayer(join(resources,'game'))
  const metadata={
    CFBundleExecutable:'TheLastFerry',CFBundleName:title,CFBundleDisplayName:title,
    CFBundleIdentifier:'local.puertobruma.last-ferry',CFBundlePackageType:'APPL',
    CFBundleShortVersionString:version,CFBundleVersion:version,CFBundleIconFile:'Ferry',
    LSMinimumSystemVersion:'14.0',NSHighResolutionCapable:true,
    NSLocalNetworkUsageDescription:'Invite up to three friends on the same Wi-Fi.'
  }
  const plist=join(contents,'Info.plist')
  json(plist,metadata)
  run('plutil',['-convert','xml1',plist])
  // Ad-hoc local signature. Leave the embedded Node signature untouched.
  run('codesign',['--sign','-','--timestamp=none',bundle])
  run('codesign',['--verify','--deep','--strict',bundle])
  return bundle
}

function build() {
  const candidate=process.argv.includes('--candidate')
  const mac=process.platform==='darwin'&&process.arch==='arm64'&&!process.argv.includes('--portable')
  if(!/^\d+\.\d+\.\d+$/.test(version)||!info.private)throw Error('Expected a private versioned package.')
  const relay=mac?verifyRelay():null
  const qa=join(root,'output','release-qa')
  ensure(qa)
  const work=mkdtempSync(join(qa,'stage-'))
  const output=join(work,'release')
  const destination=candidate?join(qa,'candidate-'+basename(work).slice(6)):join(root,'output','releases','v'+version)
  if(existsSync(destination))throw Error('Version already built. Use --candidate for an isolated rehearsal.')
  const portable=join(output,title+' Portable')
  buildPlayer(portable)
  copy(join(root,'release','PLAY.txt'),join(portable,'PLAY.txt'))
  const archives=[zip(portable,join(output,base+'-portable.zip'))]
  if(mac) {
    const app=macApp(output,work)
    archives.push(zip(app,join(output,base+'-mac-arm64.zip')))
  }
  const modules=Object.fromEntries(playerFiles().map(file=>[file,sha(join(portable,file))]))
  json(join(output,'manifest.json'),{title,version,private:true,node:mac?process.version:null,relay,archives,modules})
  writeFileSync(join(output,'SHA256SUMS'),archives.map(a=>a.sha256+'  '+a.file+'\n').join(''))
  ensure(dirname(destination))
  renameSync(output,destination)
  console.log('Built '+destination)
  for(const entry of archives)console.log(entry.sha256+'  '+entry.file)
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)build()
