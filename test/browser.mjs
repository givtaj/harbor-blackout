// End-to-end play through the real UI. No client-side role overrides.
import { launchLocalBrowser } from './local-browser.mjs'
import { resolve } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { gameServer } from '../server.mjs'
import { playCrossing } from './crossing.browser.mjs'
import { playHarbor } from './harbor.browser.mjs'
import { playNightWatch } from './night.browser.mjs'

const output = resolve('output/playwright')
let adjustment = 0
const server = process.env.HARBOR_URL ? null : gameServer(() => Date.now() + adjustment,()=>0)
if (server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
}
const url = process.env.HARBOR_URL || 'http://127.0.0.1:' + server.address().port
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/)
const browser = await launchLocalBrowser(output)
const errors = []
const captures = new Map()
const screenshot = (page, file) => page.screenshot({ path: output + '/' + file + '.png', fullPage: true })
const get = (page, selector) => page.locator(selector)
const click = (page, selector) => get(page, selector).click()
const visible = (page, selector) => get(page, selector).waitFor({ state: 'visible' })
const act = (page, type) => click(page, '[data-do="' + type + '"]:visible')
const go = (page, id) => click(page, '[data-to="' + id + '"]')
const at = (page, id) => visible(page, '[data-to="' + id + '"].here')
async function fits(page) {
  const size = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
  assert(size[0] <= size[1], 'Horizontal overflow: ' + size)
}
async function client(width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600,
    reducedMotion: 'reduce', locale: 'en-US'
  })
  const page = await context.newPage()
  page.setDefaultTimeout(9500)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('response', async res => {
    if (!res.ok() || !res.url().includes('/api/') || /\/api\/(crossing|harbor|watch)$/.test(res.url())) return
    const snapshot = await res.json().catch(() => null)
    if (snapshot?.phase === 'playing') {
      captures.set(page, snapshot)
      if (snapshot.players.some(p => ['role', 'cells', 'sabotageUntil', 'busyUntil'].some(k => k in p))) errors.push('Leaked private state')
      if (snapshot.me.role === 'crew' && 'sabotageUntil' in snapshot.me) errors.push('Leaked cooldown')
    }
  })
  await page.goto(url)
  await visible(page, '#home')
  await fits(page)
  return page
}
async function sit(page, name, code) {
  await act(page, code ? 'join' : 'create')
  await get(page, 'input[name=name]').fill(name)
  if (code) await get(page, 'input[name=code]').fill(code)
  await click(page, '#entry .primary')
  await visible(page, '#room')
  await fits(page)
}
async function crewAction(page, name) {
  await visible(page, '[data-do="' + name + '"]:enabled')
  await act(page, name)
  if (name !== 'launch') await visible(page, '#primaryAction:disabled')
}
const each = (pages, run) => Promise.all(pages.map(page => run(page)))

try {
  const pages = await Promise.all([client(1440, 900), client(390, 844), client(1280, 720)])
  const [host, phone, guest] = pages
  await screenshot(host, 'harbor')
  await screenshot(phone, 'home-mobile')
  await get(phone, '[data-do=guide]').tap()
  await visible(phone, '#guide[open]')
  await click(phone, '#guide .primary')
  await sit(host, 'Marina')
  const code = await get(host, '#roomCode strong').innerText()
  assert.match(code, /^[A-Z2-9]{5}$/)
  await Promise.all([sit(phone, 'Oriol', code.toLowerCase()), sit(guest, 'Rosa', code)])
  await visible(host, '#seats .player:nth-child(3)')
  await screenshot(host, 'lobby')
  await act(host, 'start')
  await each(pages, p => visible(p, '#match'))
  assert.equal(new Set(pages.map(p => captures.get(p).me.id)).size, 3)
  const [a, b] = pages.filter(p => captures.get(p).me.role === 'crew')
  const [spy] = pages.filter(p => captures.get(p).me.role === 'saboteur')
  assert(a && b && spy)
  await each(pages, fits)
  await screenshot(host, 'match')
  await screenshot(phone, 'match-mobile')
  await screenshot(guest, 'match-laptop')
  console.log('Three distinct players entered through the lobby. Checked role privacy and layouts.')
  const before = captures.get(phone).me
  await phone.reload()
  await visible(phone, '#match')
  assert.deepEqual(captures.get(phone).me, before)
  await click(guest, '[data-ping=ready]')
  await visible(phone, 'li.ping')
  await each(pages, p => crewAction(p, 'load'))
  await each(pages, p => go(p, 'beacon'))
  await each(pages, p => at(p, 'beacon'))
  await crewAction(a, 'repair')
  await visible(spy, '[data-do=sabotage]:enabled')
  await act(spy, 'sabotage')
  await visible(a, 'li.sabotage')
  assert.equal(captures.get(a).stations.beacon.progress, 0)
  assert.equal(await get(a, '[data-do=sabotage]').isVisible(), false)
  await screenshot(phone, 'disruption-mobile')
  await crewAction(a, 'repair')
  await crewAction(b, 'repair')
  await visible(spy, '[data-to=beacon] .shield:not([hidden])')
  await screenshot(host, 'shield')
  console.log('Refresh preserved the player. Ping, disruption and temporary shield reached peers.')
  await crewAction(b, 'repair')
  // Load both crew members, split the next four repairs, then finish the lock.
  const team = [a, b]
  async function refill() {
    await each(team, p => go(p, 'depot'))
    await each(team, p => at(p, 'depot'))
    await each(team, p => crewAction(p, 'load'))
  }
  await refill()
  await each(team, p => go(p, 'relay'))
  await each(team, p => at(p, 'relay'))
  await crewAction(a, 'repair')
  await crewAction(b, 'repair')
  await crewAction(b, 'repair')
  await go(a, 'lock')
  await at(a, 'lock')
  await crewAction(a, 'repair')
  await refill()
  await each(team, p => go(p, 'lock'))
  await each(team, p => at(p, 'lock'))
  await crewAction(a, 'repair')
  await crewAction(b, 'repair')
  await each(team, p => go(p, 'ferry'))
  await each(team, p => at(p, 'ferry'))
  await crewAction(a, 'launch')
  await each(pages, p => visible(p, '#roomTitle:text-is("Crew wins")'))
  await each(pages, p => visible(p, '#seats .saboteur'))
  await screenshot(phone, 'reveal-mobile')
  console.log('All three stations restored. Crew launched and all players saw the reveal.')
  await act(host, 'restart')
  await each(pages, p => visible(p, '#roomCode'))
  await act(host, 'start')
  await each(pages, p => visible(p, '#match'))
  await each(pages, p => {
    const snapshot = captures.get(p)
    assert.equal(snapshot.round, 2)
    assert.equal(snapshot.me.cells, 0)
    assert.equal(snapshot.stations.beacon.progress, 0)
  })
  if (server) adjustment += 106_000
  await each(pages, p => get(p, '#roomTitle:text-is("Saboteur wins")').waitFor({ timeout: 115000 }))
  console.log('Restart reset the room. Second round timed out (' + (server ? 'injected server clock' : 'wall clock') + ').')
  await act(host, 'leave')
  await visible(host, '#home')
  await act(host, 'solo')
  await visible(host, '#match')
  assert.equal(captures.get(host).players.filter(p => p.bot).length, 2)
  await host.keyboard.press('Space')
  await visible(host, '#pack:has-text("2 / 2")')
  await visible(host, '[data-to=relay]:enabled')
  await host.keyboard.press('3')
  await at(host, 'relay')
  await visible(host, '#route')
  await act(host, 'leave')
  await visible(host, '#home')
  await sit(host, 'Captain')
  for (let i = 0; i < 5; i++) {
    await act(host, 'bot')
    await visible(host, '#seats .player:nth-child(' + (i + 2) + ')')
  }
  await act(host, 'start')
  await visible(host, '#match')
  assert.equal(captures.get(host).players.length, 6)
  await host.setViewportSize({ width: 320, height: 640 })
  await fits(host)
  await screenshot(host, 'smallest')
  await act(host, 'leave')
  await visible(host, '#home')
  await host.setViewportSize({ width: 1440, height: 900 })
  await playCrossing({ page:host, phone:await client(390,844), screenshot,
    advance: server ? ms => { adjustment += ms } : null })
  await playHarbor({ page:host, phone:await client(390,844), screenshot,url,
    advance: server ? ms => { adjustment += ms } : null })
  await playNightWatch({host,guest:await client(390,844),screenshot,url,
    advance: server ? ms => { adjustment += ms } : null })
  assert.deepEqual(errors, [])
  console.log('Practice, keyboard, touch and six seats passed. No page errors or console errors.')
} catch (error) {
  console.error('Browser errors:', errors)
  await Promise.all(browser.contexts().flatMap(c => c.pages()).map((p, i) => screenshot(p, 'failure-' + i).catch(() => {})))
  throw error
} finally {
  await browser.close()
  server?.close()
}
