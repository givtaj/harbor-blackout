import {copyFileSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {dirname,join,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {ferryAssets} from '../server.mjs'
import info from '../package.json' with {type:'json'}

const root=fileURLToPath(new URL('../',import.meta.url))
const repository=info.repository.replace('github:','https://github.com/')
const assets=[
  'rules.mjs','ferry/engine.mjs','ferry/solo.mjs','harbor/navigation.mjs','public/ferry/solo.js',
  ...ferryAssets.filter(path=>!['ferry/index.html','ferry/boarding.html','ferry/boarding.js'].includes(path))
    .map(path=>'public/'+path)
]

// Keep the repository layout for relative module imports. Never publish the
// checkout, Node host, tunnel, room invitations, build products or test data.
export function buildPages(output,revision='') {
  if(revision&&!/^[0-9a-f]{40}$/.test(revision))throw Error('Invalid source revision.')
  mkdirSync(output,{recursive:true})
  const prefix=revision||'local'
  const source=revision?repository+'/tree/'+revision:repository
  const files=new Map(assets.map(file=>[join(prefix,file),file]))
  for(const file of ['LICENSE','NOTICE.md','docs/licenses/CC-BY-4.0.txt'])files.set(file,file)
  const allowed=new Set(['index.html',...files.keys()])
  for(const entry of readdirSync(output,{recursive:true,withFileTypes:true})) {
    if(entry.isDirectory())continue
    if(!entry.isFile()||!allowed.has(relative(output,join(entry.parentPath,entry.name))))
      throw Error('Unexpected files in the Pages directory. Choose an empty output folder.')
  }
  for(const [target,file] of files) {
    const dest=join(output,target)
    mkdirSync(dirname(dest),{recursive:true})
    copyFileSync(join(root,file),dest)
  }
  const html=readFileSync(join(root,'public/ferry/index.html'),'utf8')
    .replace('data-release=""','data-solo data-release="'+info.version+'"')
    .replace('href="/"','href="./"')
    .replace(/(src|href)="\/(mark\.svg|ferry\/[^"]+)"/g,'$1="./'+prefix+'/public/$2"')
    .replace('href="'+repository+'"','href="'+source+'"')
    .replace('<title>',`<meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <meta name="description" content="Escape Puerto Bruma in ten minutes. Play solo with five locals and one hidden traitor in your browser.">
  <title>`)
  if(!html.includes('data-solo ')||!html.includes(prefix+'/public/ferry/client.js')||!html.includes('href="'+source+'"'))
    throw Error('The game template changed. Check the solo entry point and source link.')
  writeFileSync(join(output,'index.html'),html)
  return allowed
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const output=join(root,'output','pages')
  const files=buildPages(output,process.env.GITHUB_SHA)
  console.log('Built '+files.size+' static files in '+output)
}
