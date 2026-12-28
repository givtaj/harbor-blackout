import assert from 'node:assert/strict'

// Both journeys drive the normal controls. The second player uses touch,
// the others keyboard and mouse. Keep the simulated clock below the seat
// timeout and require every player to observe each step before continuing.
export function actions({pages,v,wait,both,rooms,tideAt,stepClock,readPick}){
  async function advance(ms) {
    while(ms>0) {
      const k=Math.min(5600,ms)
      const elapsed=v[0].t+k
      ms-=k;await stepClock(k)
      await wait(()=>v.every(s=>s?.t===elapsed||s?.verdict),'clock')
    }
  }
  async function command(i,action) {
    const previous=v[i].seq
    await action(pages[i])
    await wait(()=>v[i].seq>previous,'action on seat '+i)
  }
  const use=i=>command(i,p=>i===1?p.locator('#use').tap():p.keyboard.press('e'))
  const key=(i,k)=>command(i,p=>p.keyboard.press(k))
  async function go(i,pos) {
    const s=v[i],t=pages[i]
    await t.locator('#map').click()
    const map=t.locator('#plot')
    await map.waitFor({state:'visible'})
    if(typeof pos==='string') {
      await command(i,p=>p.locator('#routes').getByText(pos,{exact:true}).click())
      return
    }
    const bounds=await map.boundingBox()
    const size=s.zone==='quay'?45:rooms[s.zone].w*2+2
    const x=bounds.x+bounds.width*(.5+(pos[0]-(s.zone==='quay'?.5:0))/size)
    const y=bounds.y+bounds.height*(.5+(pos[1]+(s.zone==='quay'?2.6:0))/size)
    const chosen=readPick?null:t.waitForRequest(r=>r.url().endsWith('/api/ferry')&&r.postDataJSON()?.input?.type==='go')
    await command(i,p=>i===1?p.touchscreen.tap(x,y):p.mouse.click(x,y))
    const picked=readPick?await readPick(t):(await chosen).postDataJSON().input.pos
    assert.ok(Math.hypot(pos[0]-picked[0],pos[1]-picked[1])<.17,'Chart tap must walk to the displayed point')
  }
  const split=(a,b)=>Promise.all([go(0,a),go(1,b)])
  const together=()=>Promise.all([use(0),use(1)])
  async function guardPier(){
    let warning=false,frame=false
    for(let n=0;n<150&&v[0].level<4;n++) {
      let ms=1300
      for(const [i,s] of v.entries()) {
        if(s.down||s.work!=null)continue
        if(s.action?.match(/Revive|Throw line/)){await use(i);continue}
        const h=s.front?tideAt(s.front,[s.x,s.z]):null
        if(h?.inPath&&h.impact>0&&!s.dodge) {
          if(!warning){await both('wave');warning=true}
          if(h.impact<300) {
            await command(i,p=>i===1?p.locator('#dodge').tap():p.keyboard.press('Space'))
            ms=330
            continue
          }
          ms=Math.min(ms,Math.max(1,Math.round(h.impact-210)))
        }
        if(s.dogs.some(d=>Math.hypot(s.x-d.pos[0],s.z-d.pos[1])<2.1)) {
          await command(i,p=>i===1?p.locator('[data-act=attack]').tap():p.keyboard.press('j'))
          ms=Math.min(ms,550)
        }
      }
      await advance(ms)
      if(v[0].level===2&&!frame){await both('fog');frame=true}
    }
    assert.ok(frame&&warning)
    assert.ok(v.every(s=>s.level===4&&!s.out),'Everyone survives to boarding')
  }
  return {advance,command,key,use,go,split,together,guardPier}
}
