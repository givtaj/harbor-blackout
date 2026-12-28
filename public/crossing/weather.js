// All coordinates follow the 1672 × 941 quay painting. Only the water we add
// moves. The stones, boat, figures and their edges stay crisp as the sea rises.
const turn = Math.PI * 2
const { sin, cos, abs, floor, max, min } = Math
const clamp = n => min(1, max(0, n))
const cycle = n => n - floor(n)

function noiseField(random) {
  const values = Float32Array.from({ length: 256 * 256 }, random)
  return (x, y) => {
    const ix = floor(x), iy = floor(y)
    const a = ix & 255, b = (ix + 1) & 255
    const c = (iy & 255) << 8, d = ((iy + 1) & 255) << 8
    const f = x - ix, g = y - iy
    const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g)
    return (values[a + c] * (1 - u) + values[b + c] * u) * (1 - v) +
      (values[a + d] * (1 - u) + values[b + d] * u) * v - .5
  }
}

// Paint a translucent sheet of water once, with broken froth along its lip.
// A shorter, denser version gives the rollers breaking on the sea wall.
function foam(random, breaker) {
  const canvas = document.createElement('canvas')
  const w = canvas.width = breaker ? 220 : 1120
  const h = canvas.height = breaker ? 152 : 448
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(w, h)
  const noise = noiseField(random)
  const scale = breaker ? .32 : 1
  for (let row = 0, i = 0; row < h; row++) {
    for (let col = 0; col < w; col++, i += 4) {
      const x = col / scale, y = row / scale
      const curl = noise(x / 88, y / 75) * 108 + noise(x / 40, y / 22) * 38
      const chop = noise((x + curl) / 15, y / 9) * 13 + noise(x / 5, y / 4) * 4
      const front = (w - col) / scale - 125 - curl - chop - (y - 224) ** 2 * .0014
      // The quay rises at y≈475. Let foam curl and naturally stop there
      // instead of cutting the surge straight across the upper cobbles.
      const edge = breaker ? front : min(front, row - 164 - .33 * (col - 990) + curl * .31 + chop)
      if (edge < -12) continue
      const fade = min(1, row / 45, (h - row) / 45, col / (breaker ? 115 : 56))
      const crest = clamp(1 - abs(edge - 8) / 23)
      const turbulence = noise((x + curl * .35 + chop) / 83, (y + curl * .2) / 63) +
        noise(x / 28, (y + chop) / 17) * .19 + chop * .013
      const lacing = clamp(1.7 - 14 * abs(turbulence))
      const froth = clamp(lacing + crest + chop * .048 - .23 + random() * .2)
      const light = clamp(froth + .24 * turbulence + random() * .1)
      pixels.data[i] = 4 + light * 196
      pixels.data[i + 1] = 69 + light * 156
      pixels.data[i + 2] = 92 + light * 161
      pixels.data[i + 3] = 255 * fade * clamp((edge + 12) / 14) *
        ((breaker ? .23 : .34) + .36 * froth + .2 * crest)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

// Spray is thrown up along the rocks in staggered groups. Each tuple gives
// the point of impact, its horizontal reach, height and period in seconds.
const breaks = [
  [665, 83, 63, 24, 2.8], [790, 263, 79, 27, 2.1], [887, 318, 106, 52, 2.7],
  [595, 430, 126, 67, 2.5], [651, 401, 85, 49, 3.2], [506, 470, 48, 30, 2.2],
  [381, 581, 75, 36, 1.8], [332, 612, 54, 41, 2.5], [67, 402, 65, 24, 2.1],
  [1074, 718, 96, 66, 3.1], [1149, 685, 92, 48, 2.4], [1444, 593, 93, 73, 2],
  [1575, 561, 122, 114, 2.7], [1647, 588, 77, 65, 2.3], [969, 875, 55, 55, 2.1]
]
const shine = [
  [569, 815, 65, 82], [776, 507, 24, 96], [925, 463, 33, 65],
  [1260, 465, 57, 55], [1568, 283, 52, 35], [152, 593, 63, 71],
  [592, 222, 29, 22], [909, 117, 29, 16]
]

export function createWeather() {
  let seed = 89456
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const samples = (count, generate) => Array.from({ length: count }, generate)
  const wash = foam(rand, false)
  const swell = foam(rand, true)
  const street = new Path2D(`
    M0 924 L134 817 L0 784 V736 Q79 762 145 734 T247 700
    L269 634 L358 623 L452 592 L530 562 L573 550 L620 525
    L719 440 L806 409 L1039 338 L1296 388 L1360 474 L974 622
    L885 680 Q839 667 815 692 L815 711 L745 764 L651 852 L559 945 H0 Z`)
  const drops = samples(650, () => ({ x: rand() * 1750, y: rand() * 1030, z: rand() }))
  const spray = samples(75, () => ({
    offset: rand() - .5, delay: rand() * .24, velocity: rand(), drift: rand() - .45, size: .4 + rand() * 1.7
  }))
  const glints = samples(98, (_, i) => {
    const [x, y, w, h] = shine[i % shine.length]
    const v = (rand() * 2 - 1) * h
    return [x + (rand() - .5) * w - v * .16, y + v, 3 + rand() * 15, rand() * turn]
  })

  function water(ctx, t, wave) {
    ctx.save()
    // White water runs up the wall, then falls back and disperses.
    ctx.fillStyle = '#d7f0ff'
    for (const [x, y, width, height, period] of breaks) {
      const a = cycle(t / period + x * .014)
      const crest = sin(Math.PI * a) ** 2
      ctx.save()
      ctx.translate(x + 13 * cos(a * turn), y + height * (.46 - crest * .68))
      ctx.rotate(-1.3 + .24 * cos(a * turn))
      ctx.globalAlpha = crest * .96
      ctx.drawImage(swell, -height * 1.65, -width * .84, height * 2, width * 1.68)
      ctx.restore()
      if (a < .24 || a > .99) continue
      ctx.globalAlpha = crest * .82
      ctx.beginPath()
      for (const p of spray) {
        const age = (a - .24 - p.delay) * 1.95
        const rise = 4 * age * (p.velocity - age)
        if (rise < 0) continue
        const px = x + width * (.94 * p.offset + p.drift * age * .8)
        const py = y - rise * height - p.offset * width * .23 + height * .13
        const r = p.size * (1.15 - age) * min(1, height / 50)
        ctx.moveTo(px + r, py)
        ctx.arc(px, py, r, 0, turn)
      }
      ctx.fill()
    }

    // Successive tongues of foam travel at different speeds, exposing
    // cobbles at the sides. Avoid drifting over either walkway or bollards.
    if (wave > .001) {
      ctx.save()
      ctx.clip(street)
      for (let i = 0; i < 2; i++) {
        const reach = wave ** (1 + i * .45)
        const x = 225 + reach * (811 - i * 95) + sin(t * 3 + i) * 14
        const y = 787 - reach * 253 + cos(t * 4 + i * 4) * 9
        ctx.save()
        ctx.transform(1, -.33, i ? -.1 : .28, 1, x, y)
        ctx.globalAlpha = min(1, wave * 2) * (i ? .37 : .84)
        ctx.drawImage(wash, -990, -224)
        ctx.restore()
      }
      ctx.restore()
    }
    ctx.fillStyle = '#fff3bb'
    for (const [x, y, w, phase] of glints) {
      const flash = sin(t * (2.1 + phase * .4) + phase * 25)
      if (flash < .4) continue
      ctx.globalAlpha = (flash - .4) ** 2
      ctx.fillRect(x, y, w * flash, 1.6)
    }
    ctx.restore()
  }

  function rain(ctx, t, wave) {
    ctx.save()
    const wind = .31 + .064 * sin(t * 1.32) + wave * .08
    ctx.strokeStyle = '#d8eaff'
    for (let layer = 0; layer < 3; layer++) {
      ctx.globalAlpha = .095 + layer * .018 + wave * .04
      ctx.lineWidth = .75 + layer * .33
      ctx.beginPath()
      for (let i = layer; i < drops.length; i += 3) {
        const p = drops[i]
        const d = t * (714 + layer * 243 + p.z * 351)
        const x = (p.x + .33 * d + 45 * sin(t * 1.32)) % 1750 - 57
        const y = (p.y + d) % 1030 - 65
        const length = 9 + layer * 8 + p.z * 18
        ctx.moveTo(x, y)
        ctx.lineTo(x + wind * length, y + length)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  function splash(ctx, x, y, t, speed, { dx = 0, dy = 1, phase = t * 9, height } = {}) {
    if (speed < .05) return
    const size = height ? height / 168 : .58 + y / 1300
    const tilt = sin(.50), yaw = Math.atan2(dx, dy / tilt)
    const side = cos(yaw), forward = sin(yaw)
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    ctx.fillStyle = '#f1f8ff'
    // Alternate footfalls in step with the runner's ankle joints. Let the spray
    // from the last contact fall behind as the next foot comes down.
    for (const sign of [-1, 1]) {
      const step = cycle(phase / turn + (sign > 0 ? 0 : .5)) * 2
      if (step > 1.65) continue
      const z = (6 + (step < 1 ? 35 * cos(Math.PI * step) : -35 - (step - 1) * 70)) * speed
      const u = side * sign * 11 + forward * z
      const v = (side * z - forward * sign * 11) * tilt
      ctx.globalAlpha = speed * clamp(step * 6) * clamp(1.65 - step)
      const w = 56 + step * 34
      ctx.drawImage(swell, u - w * .6, v - 15, w, 29)
      ctx.beginPath()
      for (const p of spray) {
        const age = step - p.delay * 2.7
        if (age <= 0 || age > p.velocity) continue
        const px = u + p.offset * 27 + p.drift * (10 + age * 110)
        const py = v - 125 * speed * age * (p.velocity - age) + p.offset * 10
        const r = p.size * (1.03 - age)
        ctx.moveTo(px + r, py)
        ctx.arc(px, py, r, 0, turn)
      }
      ctx.fill()
    }
    ctx.restore()
  }

  return { water, rain, splash }
}
