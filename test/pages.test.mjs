import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {GameError} from '../engine.mjs'
import {soloSession} from '../ferry/solo.mjs'
import {buildPages} from '../scripts/pages.mjs'

test('Pages builds a static, revision-specific player with only local assets and credits',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ferry-pages-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const revision='a'.repeat(40)
  const files=buildPages(dir,revision)
  const html=readFileSync(join(dir,'index.html'),'utf8')
  assert.match(html,/data-solo data-release="/)
  assert.ok(html.includes('https://github.com/givtaj/harbor-blackout/tree/'+revision))
  assert.doesNotMatch(html,/(?:href|src)="\//)
  for(const [,file] of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g))assert.ok(files.has(file),file)
  const actual=readdirSync(dir,{withFileTypes:true,recursive:true}).filter(e=>e.isFile())
  assert.equal(actual.length,files.size)
  for(const file of files) {
    assert.doesNotMatch(file,/\b(?:server|boarding|tunnel|test|node_modules|output)\b|\.env|\.git/)
    if(!/\.m?js$/.test(file))continue
    const code=readFileSync(join(dir,file),'utf8')
    assert.doesNotMatch(code,/from ['"]node:/)
    for(const [,path] of code.matchAll(/^import\s+[^'"]*?from ['"]([^'"]+)['"]/gm)){
      assert.ok(path.startsWith('.'),path)
      assert.ok(files.has(join(file,'..',path)),file+' imports '+path)
    }
  }
  for(const file of ['LICENSE','NOTICE.md','docs/licenses/CC-BY-4.0.txt'])assert.ok(files.has(file))
  assert.throws(()=>buildPages(dir,'../wrong'),/revision/)
  writeFileSync(join(dir,'extra.txt'),'unrelated')
  assert.throws(()=>buildPages(dir,revision),/Unexpected files/)
})

test('solo runs are independent, keep secrets off the message port, and reveal the traitor at the end',()=>{
  let now=0
  const play=soloSession(()=>now,()=>0)
  const other=soloSession(()=>now,limit=>limit-1)
  const start={seq:1,round:1,input:{type:'start'}}
  const first=play(start)
  assert.equal(first.phase,'playing')
  assert.equal(first.crew.length,5)
  assert.deepEqual(first.teammates,[])
  assert.equal(other({}).phase,'waiting')
  now=2000
  const current=play(start)
  assert.equal(current.t,now)
  assert.equal(current.seq,1)
  for(const view of [first,current,other({})]){
    assert.doesNotMatch(JSON.stringify(view),/"(mole|verdict|traitor|plot|stolen|bait|goal|draw|token|log|calls|invite|runners)":/)
    for(const person of view.crew)assert.ok(!('bag' in person)&&(!person.hidden||!('x' in person)))
  }
  now=610000
  const ending=play({})
  assert.equal(ending.phase,'lost')
  assert.equal(ending.verdict.traitor,'Inés')
  const replay=play({seq:2,round:1,input:{type:'reset'}})
  assert.equal(replay.phase,'waiting')
  assert.equal(replay.round,2)
  assert.equal(replay.verdict,undefined)
  assert.throws(()=>play({seq:3,round:1,input:{type:'start'}}),GameError)
  assert.equal(play({seq:3,round:2,input:{type:'start'}}).t,0)
  assert.equal(other(start).t,0)
  now+=610000
  assert.equal(other({}).verdict.traitor,'Sira')
})

test('solo rejects forged time, identities, seat management, commands and outcomes',()=>{
  const play=soloSession()
  const start={seq:1,round:1,input:{type:'start'}}
  for(const body of [null,[],{join:'AAAAAAA'},{...start,now:500000},{...start,id:2},
    {...start,seq:4},{...start,round:2},{...start,input:{type:'win'}},{...start,input:{type:'remove',guest:2}},
    {...start,input:{type:'start',mole:1}},{...start,input:{type:'start',time:12}}]){
    assert.throws(()=>play(body),GameError)
    assert.equal(play({}).seq,0)
  }
  assert.equal(play(start).phase,'playing')
})
