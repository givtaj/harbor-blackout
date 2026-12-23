const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const byAction = action => $('[data-do="' + action + '"]')
const icons = {
  book: 'M12 6C8 3 4 4 2 4v15q5-1 10 1 5-2 10-1V4q-5-1-10 2v14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
  audio: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  people: 'M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4q6 3.5 0 7m1 2q5 1 5 7',
  timer: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 2h6m-3 4V2m6 6 2-2m-8 8 3-4',
  spy: 'M2 7q10 3 20 0l-1 7q-2 7-9 2-7 5-9-2zM6 12l3 1m9-1-3 1',
  plus: 'M4 12h16M12 4v16',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  enter: 'M11 4h9v16h-9M3 12h12m-5-5 5 5-5 5',
  bot: 'M5 8h14l2 2v9H3v-9zM12 8V4m-1 0h2M8 13v2m8-2v2M1 12v3m22-3v3',
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 7l-7 3-3 7 7-3z',
  copy: 'M8 8h12v13H8zM15 5V3H3v13h2',
  play: 'M6 3l14 9-14 9z',
  again: 'M4 6v6h6m-6-1a8.6 8.6 0 1 1 1 6',
  exit: 'M13 4H4v16h9M9 12h12m-5-5 5 5-5 5',
  storm: 'M6 15a4 4 0 0 1 0-8 6 6 0 0 1 12 1 4 4 0 0 1 0 8m-5-6-4 6h6l-4 6',
  pin: 'M19 9a7 7 0 0 0-14 0q0 5 7 12 7-7 7-12M14 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  radio: 'M10 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0m-3-5q-5 5 0 10m10-10q5 5 0 10M4 2q-8 8 0 16M20 2q8 8 0 16M8 22l4-10 4 10M10 19h4',
  close: 'M5 5l14 14m0-14L5 19',
  cell: 'M9 2h6M5 5h14v17H5zM13 9l-3 5h4l-3 4',
  shield: 'M12 2q5 3 9 3 0 13-9 17Q3 18 3 5q4 0 9-3M8 12l3 3 5-6',
  boat: 'M6 17l-4-6 10-4 10 4-4 6M6 9V4h12v5M12 4V2m0 5v9M2 20q4 2 7-1 3 3 6 0 3 3 7 1',
  repair: 'M21 5l-4 4-3-3 4-4a6 6 0 0 0-8 7L2 17l5 5 8-8a6 6 0 0 0 6-9',
  check: 'M4 13l5 5L20 6'
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', icons[name])
  svg.append(path)
  return svg
}
function node(tag, className = '', content = '') {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = content
  return el
}
$$('[data-icon]').forEach(i => i.replaceWith(icon(i.dataset.icon)))

// Local synthesized feedback. Create the audio context only on explicit opt-in.
let audio
let sound = false
function cue(...notes) {
  if (!sound || document.hidden) return
  notes.forEach((hz, i) => {
    const oscillator = audio.createOscillator()
    const envelope = audio.createGain()
    const t = audio.currentTime + 0.095 * i
    oscillator.type = 'triangle'
    oscillator.frequency.value = hz
    envelope.gain.setValueAtTime(0.001, t)
    envelope.gain.exponentialRampToValueAtTime(0.11, t + 0.015)
    envelope.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
    oscillator.connect(envelope).connect(audio.destination)
    oscillator.start(t)
    oscillator.stop(t + 0.34)
  })
}

function toggleSound() {
  audio ??= new AudioContext()
  audio.resume()
  sound = !sound
  const button = byAction('audio')
  button.title = sound ? 'Turn sound off' : 'Turn sound on'
  button.setAttribute('aria-pressed', String(sound))
  button.replaceChildren(icon(sound ? 'audio' : 'mute'))
  cue(392, 523, 784)
}

// One short-lived seat per tab. Keep the bearer out of URLs and the DOM.
let token = sessionStorage.getItem('seat')
let state
let serverAt = 0
let busy = false
let offline = false
let revision = 0
let pendingNotice
let pollTimer
const now = () => state.now + performance.now() - serverAt
const seconds = ms => Math.ceil(Math.max(0, ms) / 1000)
const clock = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
const host = () => state.me.id === state.hostId
const saboteur = () => state.me.role === 'saboteur'
const restored = () => Object.values(state.stations).filter(s => s.progress === s.goal).length

function notify(message) {
  $('#notice').textContent = message
  $('#notice').hidden = !message
  clearTimeout(pendingNotice)
  pendingNotice = setTimeout(() => { $('#notice').hidden = true }, 3400)
}

async function request(path, data = {}) {
  const res = await fetch('/api/' + path, {
    method: 'POST', signal: AbortSignal.timeout(3500),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(data)
  })
  const json = await res.json()
  if (!res.ok) throw Object.assign(new Error(json.error), { status: res.status })
  return json
}

function show(name) {
  $('#loading').hidden = true
  for (const section of $$('main > section')) section.hidden = section.id !== name
  document.body.dataset.screen = name
  $('#brandName').textContent = name === 'home' ? 'Puerto Bruma' : 'Harbor Blackout'
  window.scrollTo(0, 0)
}
function home(message) {
  revision++
  clearTimeout(pollTimer)
  sessionStorage.removeItem('seat')
  state = token = null
  offline = false
  show('home')
  if (message) notify(message)
}
function nextPoll() {
  clearTimeout(pollTimer)
  if (token) pollTimer = setTimeout(refresh, offline || document.hidden ? 1600 : state?.phase === 'playing' ? 320 : 750)
}
function accept(snapshot) {
  const previous = state
  state = snapshot
  serverAt = performance.now()
  if (offline) notify('Connection restored.')
  offline = false
  const changed = previous?.phase !== state.phase || previous.round !== state.round
  if (changed) {
    if (state.phase === 'playing') {
      show('match')
      cue(247, 370, 494)
    } else {
      show('room')
      if (state.phase === 'over') state.winner === state.me.role ? cue(262, 392, 523, 784) : cue(294, 233, 147)
    }
  }
  if (state.phase === 'playing') {
    const last = state.log.at(-1)
    if (!changed && last && last.at !== previous.log.at(-1)?.at) {
      if (last.kind === 'sabotage') cue(165, 110)
      if (last.kind === 'shield') cue(523, 659, 784)
      if (last.kind === 'ping') cue(600, 600)
      if (last.kind === 'repair') cue(440, 554)
    }
    renderMatch(previous, changed)
  } else if (changed || previous.hostId !== state.hostId || JSON.stringify(previous.players) !== JSON.stringify(state.players)) {
    renderRoom()
  }
}
function failed(error) {
  if (error.status === 401) return home(error.message)
  if (error.status) return notify(error.message)
  if (!offline) notify('Connection lost. Reconnecting…')
  offline = true
}
async function refresh() {
  if (!token || busy) return
  const version = ++revision
  try {
    const snapshot = await request('state')
    if (version === revision) accept(snapshot)
  } catch (error) {
    if (version === revision) failed(error)
  } finally {
    if (version === revision) nextPoll()
  }
}

async function action(command) {
  if (busy || offline || !state) return
  busy = true
  revision++
  try {
    if (command.type === 'leave') {
      await request('leave')
      home()
    } else {
      const result = await request('action', { seq: state.seq + 1, action: command })
      accept(result)
      if (['move', 'load'].includes(command.type)) cue(294, 392)
    }
  } catch (error) { failed(error) }
  finally { busy = false; nextPoll() }
}

const form = $('#entry form')
function entry(mode) {
  const join = mode === 'join'
  form.dataset.mode = mode
  form.elements.name.value = sessionStorage.getItem('callsign') || ''
  form.elements.code.value = ''
  form.elements.code.required = join
  $('#codeLabel').hidden = !join
  $('#entry h2').textContent = join ? 'Join room' : 'Create room'
  $('#entry .primary').replaceChildren(join ? 'Join room' : 'Create room', icon('arrow'))
  $('.error').textContent = ''
  $('#entry').showModal()
  form.elements.name.focus()
}

async function enter(mode) {
  if (busy) return
  const solo = mode === 'solo'
  busy = true
  const button = solo ? byAction('solo') : $('#entry .primary')
  button.disabled = true
  const body = { name: solo ? 'Skipper' : form.elements.name.value.trim() }
  if (mode === 'join') body.code = form.elements.code.value.toUpperCase().trim()
  token = crypto.randomUUID()
  try {
    const endpoint = mode === 'join' ? 'join' : 'create'
    let result
    try { result = await request(endpoint, body) }
    catch (error) {
      if (error.status) throw error
      result = await request(endpoint, body)
    }
    $('#entry').close()
    sessionStorage.setItem('seat', token)
    if (!solo) sessionStorage.setItem('callsign', body.name)
    if (solo) {
      for (const type of ['bot', 'bot', 'start']) {
        result = await request('action', { seq: result.seq + 1, action: { type } })
      }
    }
    accept(result)
  } catch (error) {
    if (!sessionStorage.getItem('seat')) token = null
    const message = error.status ? error.message : 'Harbor offline. Check the local server.'
    if ($('#entry').open) $('.error').textContent = message
    else notify(message)
  } finally {
    button.disabled = busy = false
    nextPoll()
  }
}
form.addEventListener('submit', event => { event.preventDefault(); enter(form.dataset.mode) })

const colors = ['#ffbd46', '#51ded2', '#f897bb', '#a8a2ff', '#85d869', '#6bb5ff']
function avatar(player) {
  const index = state.players.findIndex(p => p.id === player.id)
  const badge = node('span', 'avatar' + (player.id === state.me.id ? ' self' : ''), [...player.name][0].toUpperCase())
  badge.style.setProperty('--color', colors[index])
  badge.title = player.name
  return badge
}
function nameTag(player) {
  const tag = node('span', 'name')
  tag.append(node('bdi', '', player.name))
  if (player.id === state.me.id) tag.append(node('em', '', 'You'))
  else if (player.bot) tag.append(icon('bot'))
  return tag
}
function renderRoom() {
  const ended = state.phase === 'over'
  const { players, winner } = state
  const count = players.length
  $('#roomLabel').textContent = ended ? 'Round ' + state.round + ' • ' + (winner === state.me.role ? 'Victory' : 'Defeat') : 'Lobby • ' + count + ' / 6 seats'
  $('#roomTitle').textContent = ended ? winner === 'crew' ? 'Crew wins' : 'Saboteur wins' : 'Assemble your crew'
  $('#roomText').textContent = ended
    ? (winner === 'crew' ? 'The ferry made it out.' : 'The storm closed the harbor.') + ' ' + players.find(p => p.role === 'saboteur').name + ' was the saboteur.'
    : !host() ? 'Waiting for the host to start the round.'
      : count < 3 ? 'Open this game in a new tab and join with the code, or add bots to fill ' + (3 - count) + (count === 2 ? ' more seat.' : ' more seats.')
        : 'Ready to start. One of you will be the saboteur.'
  $('#roomCode').hidden = ended
  $('#roomCode strong').textContent = state.code
  $('#seats').replaceChildren(...players.map(p => {
    const row = node('div', 'player')
    const label = ended ? p.role : p.id === state.hostId ? 'Host' : p.bot ? 'Bot' : 'Joined'
    row.append(avatar(p), nameTag(p), node('small', label, label))
    if (host() && p.id !== state.me.id && !ended) {
      const remove = node('button', 'remove')
      remove.setAttribute('aria-label', 'Remove ' + p.name)
      remove.append(icon('close'))
      remove.dataset.dismiss = p.id
      row.append(remove)
    }
    return row
  }))
  $('#lobbyActions').hidden = !host()
  byAction('bot').hidden = ended || count === 6
  byAction('start').hidden = ended
  byAction('start').disabled = count < 3
  byAction('restart').hidden = !ended
  if (ended && !host()) $('#roomText').append(' Waiting for the host to reset.')
}

const places = {
  depot: ['Depot', 49, 41.4], beacon: ['Beacon', 18.5, 18.9],
  relay: ['Relay', 77, 16.4], lock: ['Lock', 17, 68.6], ferry: ['Ferry', 80.4, 68.9]
}
const points = {}
for (const [index, [id, [label, x, y]]] of Object.entries(places).entries()) {
  const button = node('button', 'point')
  button.dataset.to = id
  button.style.left = x + '%'
  button.style.top = y + '%'
  const title = node('span', 'pointName', label)
  title.prepend(node('kbd', '', index + 1))
  button.append(title, node('span', 'detail'), node('span', 'markers'), node('span', 'shield'))
  $('#points').append(button)
  points[id] = button
}

let trip = null
function plotTrip(origin, target) {
  const [, fromX, fromY] = places[origin]
  const [, toX, toY] = places[target]
  const path = $('#route path')
  const ax = fromX * 10, ay = fromY * 7 + 37, bx = toX * 10, by = toY * 7 + 37
  const cx = (ax + bx) / 2 + (by - ay) * .17
  const cy = (ay + by) / 2 - (bx - ax) * .17
  path.setAttribute('d', ['M', ax, ay, 'Q', cx, cy, bx, by].join(' '))
  $('#route').removeAttribute('hidden')
  trip = { path, length: path.getTotalLength(), end: state.me.busyUntil }
  requestAnimationFrame(animateTrip)
}
function animateTrip() {
  if (!trip) return
  const remaining = state?.phase === 'playing' ? trip.end - now() : 0
  if (remaining <= 0) {
    trip = null
    $('#route').setAttribute('hidden', '')
    return
  }
  const point = trip.path.getPointAtLength(trip.length * (1 - remaining / 3000))
  $('#route circle').setAttribute('cx', point.x)
  $('#route circle').setAttribute('cy', point.y)
  requestAnimationFrame(animateTrip)
}
function renderMatch(previous, changed) {
  const { me, players, log, round, code } = state
  const isSpy = saboteur()
  const done = restored()
  const here = me.location
  if (!changed && previous.me.location !== here) plotTrip(previous.me.location, here)
  if (changed) {
    $('#exitPractice').hidden = players.some(p => !p.bot && p.id !== me.id)
    $('.role').classList.toggle('traitor', isSpy)
    $('#roleIcon').replaceChildren(icon(isSpy ? 'spy' : 'shield'))
    $('#role').textContent = isSpy ? 'Saboteur' : 'Crew'
    $('#round').textContent = code + '  /  R' + String(round).padStart(2, '0')
  }
  $('#mission').textContent = isSpy
    ? 'Delay launch until the storm hits. Spend cells to sabotage.'
    : done === 3 ? 'Meet at the ferry. Two must arrive to launch.' : 'Restore all 3 systems, then launch the ferry with a partner.'
  $('#here').textContent = places[here][0]
  $('#pack').replaceChildren(icon('cell'), me.cells + ' / 2 cells')

  for (const [id, point] of Object.entries(points)) {
    const station = state.stations[id]
    const full = station && station.progress === station.goal
    point.classList.toggle('full', !!full || (id === 'ferry' && done === 3))
    point.classList.toggle('here', id === here)
    const detail = point.querySelector('.detail')
    let status
    if (station) {
      status = station.progress + '/' + station.goal
      const bars = node('span', 'bars')
      for (let i = 0; i < station.goal; i++) bars.append(node('b', i < station.progress ? 'on' : ''))
      detail.replaceChildren(bars, status)
    } else {
      status = id === 'depot' ? 'Load cells' : state.ferryReady + '/2 ready'
      detail.textContent = status
    }
    point.setAttribute('aria-label', places[id][0] + ' · ' + status + (id === here ? ' · You are here' : ' · Travel'))
    const present = players.filter(p => p.location === id)
    point.querySelector('.markers').replaceChildren(...present.map(avatar))
  }
  if (changed || JSON.stringify(previous.players) !== JSON.stringify(players)) {
    $('#crew').replaceChildren(...players.map(p => {
      const row = node('div', 'player')
      row.append(avatar(p), nameTag(p), node('span', 'location', places[p.location][0]))
      return row
    }))
  }
  if (changed || previous.log.at(-1)?.at !== log.at(-1)?.at || previous.log.length !== log.length) {
    const records = log.toReversed().map(entry => {
      const line = node('li', entry.kind)
      line.append(node('time', '', clock(seconds(state.endsAt - entry.at))), node('span', '', entry.text))
      return line
    })
    $('#log').replaceChildren(...records)
  }
  paintTime()
}

function updateButton(button, label, symbol, disabled) {
  button.disabled = !!disabled
  if (button.dataset.label === label) return
  button.dataset.label = label
  button.replaceChildren(icon(symbol), label)
}
function paintTime() {
  if (state?.phase !== 'playing') return
  const t = now()
  const { me, stations, endsAt, ferryReady } = state
  const left = seconds(endsAt - t)
  const work = seconds(me.busyUntil - t)
  const wait = seconds(me.pingUntil - t)
  const locked = offline || !left
  const done = restored() === 3
  const here = me.location
  const station = stations[here]
  const full = station && station.progress === station.goal
  const danger = byAction('sabotage')
  const canSabotage = saboteur() && station
  const cooldown = seconds((me.sabotageUntil || 0) - t)
  const refill = !me.cells && !done
  const timer = $('#time')
  if (timer.textContent !== clock(left)) {
    timer.textContent = clock(left)
    if (left <= 10 && left > 0) cue(330)
  }
  $('.clock').classList.toggle('urgent', left <= 20)
  $('#online').textContent = offline ? 'Offline' : 'Live'
  $('#online').classList.toggle('offline', offline)
  $('#radioTimer').textContent = wait ? wait + 's' : 'At ' + places[here][0]
  for (const button of $$('[data-ping]')) button.disabled = locked || !!wait

  for (const [id, point] of Object.entries(points)) {
    point.disabled = locked || !!work || here === id
    const shield = point.querySelector('.shield')
    const duration = seconds((stations[id]?.shieldUntil || 0) - t)
    if (duration && shield.textContent !== duration + 's') shield.replaceChildren(icon('shield'), duration + 's')
    shield.hidden = !duration
  }

  let label, description, type, symbol, disabled
  if (here === 'depot') {
    type = 'load'
    symbol = 'cell'
    disabled = me.cells === 2
    description = disabled ? 'Select a system on the map. Travel takes 3s.' : 'Take two cells to power the beacon, relay or lock.'
    label = disabled ? 'Pack full' : 'Load cells'
  } else if (here === 'ferry') {
    type = 'launch'
    symbol = 'boat'
    disabled = !done || ferryReady < 2
    label = 'Launch ferry'
    description = !done ? 'Restore all three systems to unlock the ferry.' : ferryReady < 2 ? 'Two players must arrive. Signal for help.' : 'Two aboard. Launch now for a crew win.'
  } else {
    type = 'repair'
    symbol = 'repair'
    disabled = full || !me.cells
    label = full ? 'System online' : 'Repair · 1 cell'
    description = full ? 'Choose the next system on the map.' : 'Repair within 10s of a teammate for a 15s shield.'
  }
  if (refill && here !== 'depot') {
    type = 'return'
    symbol = 'arrow'
    disabled = false
    label = 'Return to depot'
    description = 'Your pack is empty. Head back for more cells.'
  }
  if (done && here !== 'ferry' && !saboteur()) {
    type = 'board'
    symbol = 'boat'
    disabled = false
    label = 'Go to ferry'
    description = 'All three systems online. Head to the ferry together.'
  }
  if (canSabotage && me.cells) description = station.shieldUntil > t ? 'Shield active. Wait it out or change targets.' : 'Sabotage takes up to two bars. Costs one cell.'
  if (saboteur() && here === 'ferry') description = 'Launching wins for the crew. Disrupt a system to stop them.'
  if (saboteur() && !station && cooldown) description = 'Sabotage ready in ' + cooldown + 's. ' + (me.cells ? 'Watch for unshielded systems.' : 'Load cells at the depot.')
  const main = $('#primaryAction')
  main.dataset.do = type
  if (locked) label = offline ? 'Reconnecting…' : 'Storm arriving…'
  else if (work) label = trip ? 'To ' + places[here][0] + ' · ' + work + 's' : 'Ready in ' + work + 's'
  main.classList.toggle('working', !!work && !locked)
  if (work) main.style.setProperty('--ready', 100 * (1 - (me.busyUntil - t) / (trip ? 3000 : 2000)) + '%')
  updateButton(main, label, work || locked ? 'timer' : symbol, locked || work || disabled)
  $('#hint').textContent = description
  danger.hidden = !canSabotage
  if (canSabotage) {
    const shield = seconds(station.shieldUntil - t)
    const hint = shield ? 'Shielded · ' + shield + 's' : cooldown ? 'Sabotage · ' + cooldown + 's' : 'Sabotage'
    updateButton(danger, hint, 'spy', locked || work || cooldown || shield || !me.cells || !station.progress)
  }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(state.code)
    notify('Room code copied.')
  } catch { notify('Room code ' + state.code) }
}
document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button || button.disabled) return
  const { do: type, to, ping, dismiss } = button.dataset
  if (to) return action({ type: 'move', to })
  if (ping) return action({ type: 'ping', ping })
  if (dismiss) return action({ type: 'dismiss', target: dismiss })
  if (type === 'guide') return $('#guide').showModal()
  if (type === 'close') return button.closest('dialog').close()
  if (type === 'audio') return toggleSound()
  if (type === 'create' || type === 'join') return entry(type)
  if (type === 'solo') return enter('solo')
  if (type === 'copy') return copyCode()
  if (type === 'return' || type === 'board') return action({ type: 'move', to: type === 'return' ? 'depot' : 'ferry' })
  if (type) action({ type })
})
document.addEventListener('keydown', event => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || $('dialog[open]') || state?.phase !== 'playing') return
  const destination = points[Object.keys(places)[Number(event.key) - 1]]
  let button = destination
  if (event.key === ' ' && !event.target.matches('button:focus-visible')) button = $('#primaryAction')
  if (event.key.toLowerCase() === 'x') button = byAction('sabotage')
  if (button && !button.hidden) {
    event.preventDefault()
    button.click()
  }
})
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
setInterval(paintTime, 120)
if (token) refresh()
else home()

// Two layers of angled rain. No animation frames while the chart is in use.
const rain = $('#rain')
const ctx = rain.getContext('2d')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let frame, lastFrame = 0
function startRain() {
  cancelAnimationFrame(frame)
  const width = rain.width = innerWidth
  const height = rain.height = innerHeight
  if (reduced.matches || document.hidden || $('#match').hidden === false) return
  const drops = Array.from({ length: Math.round(width * height / 4500) }, () =>
    ({ x: Math.random() * width, y: Math.random() * height, speed: 500 + Math.random() * 480 }))
  function draw(t) {
    frame = requestAnimationFrame(draw)
    const dt = Math.min(0.08, (t - lastFrame) / 1000)
    if (dt < 0.028) return
    lastFrame = t
    ctx.clearRect(0, 0, width, height)
    ctx.lineWidth = 0.9
    for (const drop of drops) {
      const length = drop.speed / 55
      drop.x -= drop.speed * dt * 0.34
      drop.y += drop.speed * dt
      if (drop.y > height) drop.y -= height
      if (drop.x < 0) drop.x += width
      ctx.strokeStyle = drop.speed > 800 ? '#d9f6ff38' : '#dcf8ff20'
      ctx.beginPath()
      ctx.moveTo(drop.x, drop.y)
      ctx.lineTo(drop.x - length * 0.34, drop.y + length)
      ctx.stroke()
    }
  }
  frame = requestAnimationFrame(draw)
}
new MutationObserver(startRain).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] })
window.addEventListener('resize', startRain)
document.addEventListener('visibilitychange', startRain)
reduced.addEventListener('change', startRain)
startRain()
