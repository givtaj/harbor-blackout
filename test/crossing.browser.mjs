import assert from 'node:assert/strict'

// Use the same entry point, input and room service as a player would.
// Only the final timeout needs the optional injected server clock.
export async function playCrossing({ page, phone, screenshot, advance }) {
  const opening = new Map()
  for (const [tab, file] of [[page, 'crossing-desktop'], [phone, 'crossing-mobile']]) {
    const response = tab.waitForResponse('**/api/crossing')
    await tab.locator('a[href="/crossing"]').click()
    const view = await (await response).json()
    assert.equal(view.phase,'ready')
    opening.set(tab,view)
    await tab.locator('#boot').waitFor({state:'hidden'})
    await tab.locator('#marker').waitFor({state:'visible'})
    await screenshot(tab,file)
    assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
  }

  const wait = (tab, check, timeout=12000) => tab.waitForResponse(async response =>
    response.url().endsWith('/api/crossing') && response.ok() &&
    check(await response.json().catch(()=>({}))), {timeout}).then(r=>r.json())
  const during = async (tab, check, act, timeout) => {
    const expected=wait(tab,check,timeout)
    await act()
    return expected
  }
  await phone.locator('#pause').tap()
  await phone.locator('#resume').waitFor({state:'visible'})
  await screenshot(phone,'crossing-pause-mobile')
  await phone.locator('#resume').tap()
  await phone.locator('#menu').waitFor({state:'hidden'})
  await during(phone,v=>v.carrying,()=>phone.locator('#marker').tap())
  await during(phone,v=>v.signaled,()=>phone.locator('#call').tap())
  await screenshot(phone,'crossing-signal-mobile')
  await phone.locator('#pause').tap()
  await phone.locator('#restart').tap()
  await phone.locator('#marker').waitFor({state:'visible'})
  await phone.context().close()

  const start = opening.get(page)
  const audio = page.locator('#audio')
  await audio.click()
  assert.equal(await audio.getAttribute('aria-pressed'),'true')
  await page.keyboard.press('m')
  assert.equal(await audio.getAttribute('aria-pressed'),'false')
  await page.keyboard.down('Shift')
  await during(page,v=>v.speed>.75 && v.x<start.x-100,()=>page.keyboard.down('a'))
  await page.keyboard.up('a')
  await page.keyboard.up('Shift')
  const paused = await during(page,v=>v.phase==='paused',()=>page.keyboard.press('Escape'))
  await page.locator('#resume').waitFor({state:'visible'})
  const restored = await during(page,v=>v.phase==='paused',()=>page.reload())
  assert.equal(restored.x,paused.x)
  assert.equal(restored.remaining,paused.remaining)
  await page.locator('#resume').click()
  await page.locator('#menu').waitFor({state:'hidden'})

  // Reach the lens using individual keys, then take it with the interaction key.
  if (paused.x>start.lens[0]+55) {
    await during(page,v=>v.x<start.lens[0]+55,()=>page.keyboard.down('a'))
    await page.keyboard.up('a')
  }
  await during(page,v=>v.nearby==='pickup',()=>page.keyboard.down('s'))
  await page.keyboard.up('s')
  await during(page,v=>v.carrying,()=>page.keyboard.press('e'))
  await during(page,v=>v.signaled,()=>page.keyboard.press('Space'))
  const passage=wait(page,v=>v.indoors,17000)
  await during(page,v=>v.carrying && v.x>695 && v.speed>0,()=>page.locator('#marker').click())
  await screenshot(page,'crossing-return')
  await passage
  await page.locator('#place:text-is("The boathouse")').waitFor()
  await wait(page,v=>v.indoors && v.event!=='door')
  await screenshot(page,'crossing-workshop')
  await during(page,v=>v.phase==='won',()=>page.locator('#marker').click())
  await page.locator('#heading:text-is("Beacon lit")').waitFor()
  await screenshot(page,'crossing-finish')
  const reset = await during(page,v=>v.phase==='ready',()=>page.locator('#restart').click())
  assert.equal(reset.remaining,start.remaining)
  assert.equal(reset.carrying,false)
  await page.locator('#menu').waitFor({state:'hidden'})
  if (advance) {
    await during(page,v=>v.phase==='playing',()=>page.keyboard.press('Space'))
    const loss=wait(page,v=>v.phase==='lost')
    advance(76000)
    await loss
    await page.locator('#heading:text-is("Harbor closed")').waitFor()
    await page.locator('#restart').click()
    await page.locator('#marker').waitFor({state:'visible'})
  }
  console.log('The Crossing passed keyboard, audio toggle, pause, refresh, touch, bot signal, beacon and replay.' +
    (advance ? ' Storm loss verified.' : ''))
}
