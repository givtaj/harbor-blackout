// All sounds are generated locally. No AudioContext exists until the player opts in.
export function createSound() {
  let audio, mix, enabled = false, paused = false

  function sync() {
    if (!audio) return
    const audible = enabled && !paused && !globalThis.document?.hidden
    if (audible) audio.resume().catch(() => {})
    mix.gate(audible)
  }

  function setEnabled(value) {
    if (value && !audio) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context) return false
      try {
        audio = new Context()
        mix = createMix(audio)
      } catch {
        audio?.close().catch(() => {})
        audio = null
        return false
      }
    }
    enabled = Boolean(value)
    if (enabled) globalThis.document?.addEventListener('visibilitychange', sync)
    else globalThis.document?.removeEventListener('visibilitychange', sync)
    sync()
    return enabled
  }

  return {
    setEnabled,
    update(state) {
      if (paused !== Boolean(state.paused)) {
        paused = Boolean(state.paused)
        sync()
      }
      if (enabled && !paused && !globalThis.document?.hidden) mix.update(state)
    },
    cue(name) {
      if (enabled && !paused && !globalThis.document?.hidden) mix.cue(name)
    }
  }
}

function createMix(audio) {
  const master = audio.createGain()
  master.gain.value = 0
  const weather = audio.createGain()
  weather.gain.value = 0.55
  weather.connect(master)
  const limiter = audio.createDynamicsCompressor()
  limiter.threshold.value = -17
  limiter.knee.value = 10
  limiter.ratio.value = 8
  limiter.attack.value = 0.003
  master.connect(limiter).connect(audio.destination)

  // Two independent stereo textures. The pitched, short drops pick out individual
  // impacts on the roof above a continuous bed of filtered wind and surf.
  const rate = audio.sampleRate
  const noise = audio.createBuffer(2, Math.floor(rate * 6.7), rate)
  const drops = audio.createBuffer(2, Math.floor(rate * 4.3), rate)
  for (let channel = 0; channel < 2; channel++) {
    const white = noise.getChannelData(channel)
    const rain = drops.getChannelData(channel)
    for (let i = 0; i < white.length; i++) white[i] = Math.random() * 2 - 1
    for (let i = 0; i < rain.length - rate * 0.03; i += 1 + Math.floor(Math.random() * rate * 0.023)) {
      const frequency = 850 + Math.random() * 2700
      const strength = 0.06 + Math.random() ** 3 * 0.44
      for (let j = 0; j < rate * 0.03; j++) {
        const t = j / rate
        rain[i + j] += strength * Math.exp(-250 * t) * Math.sin(6.283 * frequency * t * (1 + 12 * t))
      }
    }
  }

  function band(source, hz, q) {
    const filter = audio.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    source.connect(filter)
    return filter
  }

  function loop(buffer, hz, q, speed) {
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = speed
    const filter = band(source, hz, q)
    const amp = audio.createGain()
    amp.gain.value = 0
    filter.connect(amp).connect(weather)
    source.start(0, Math.random() * buffer.duration)
    return (gain, frequency = hz) => {
      amp.gain.setTargetAtTime(gain, audio.currentTime, 0.12)
      filter.frequency.setTargetAtTime(frequency, audio.currentTime, 0.2)
    }
  }
  const wind = loop(noise, 165, 1.8, 0.83)
  const sea = loop(noise, 295, 0.64, 1)
  const spray = loop(noise, 2600, 0.85, 1.17)
  const patter = loop(drops, 2400, 0.7, 1)

  const voices = new Set()
  function play(source, tail, t, gain, length, attack, hold = 0) {
    const amp = audio.createGain()
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(gain, t + attack)
    if (hold) amp.gain.setValueAtTime(gain, t + attack + hold)
    amp.gain.exponentialRampToValueAtTime(0.00001, t + length)
    tail.connect(amp).connect(master)
    voices.add(source)
    source.onended = () => voices.delete(source)
    if (source.buffer) source.start(t, Math.random() * (noise.duration - length))
    else source.start(t)
    source.stop(t + length)
  }

  function tone(t, hz, gain, length, end = hz, attack = 0.008, hold = 0) {
    const source = audio.createOscillator()
    source.frequency.setValueAtTime(hz, t)
    source.frequency.exponentialRampToValueAtTime(end, t + length)
    play(source, source, t, gain, length, attack, hold)
  }
  function burst(t, hz, gain, length, q = 0.75, attack = 0.005) {
    const source = audio.createBufferSource()
    source.buffer = noise
    play(source, band(source, hz, q), t, gain, length, attack)
  }

  function step(t, wood, carrying) {
    const pitch = (wood ? 158 : 111) * (0.9 + Math.random() * 0.2)
    tone(t, pitch, 0.041, 0.17, pitch * 0.58)
    burst(t, wood ? 460 : 310, 0.33, 0.22, wood ? 3 : 1)
    burst(t + 0.034, wood ? 1210 : 2400, wood ? 0.057 : 0.092, wood ? 0.12 : 0.29)
    if (carrying) tone(t + 0.073, 826, 0.004, 0.17)
  }

  function thunder(t, volume) {
    burst(t, 138, 0.72 * volume, 2.4, 1, 0.17)
    burst(t + 0.32, 73, 1.1 * volume, 4.6, 0.85, 0.52)
    burst(t + 1.13, 97, 0.53 * volume, 3.6, 1.3, 0.43)
  }

  // A pair of slightly detuned harbor horns, blooming into their upper partials.
  function horn(t, hz, volume) {
    for (const [multiple, level] of [[1, 0.057], [1.01, 0.011], [2, 0.026], [3, 0.012], [4, 0.005]]) {
      tone(t, hz * multiple, level * volume, 2.8, hz * multiple * 0.977, 0.13, 0.64)
    }
    burst(t, hz * 2, 0.17 * volume, 2.3, 3, 0.14)
  }

  const lastCue = new Map()
  function cue(name) {
    const t = audio.currentTime
    if (t - lastCue.get(name) < 0.18) return
    lastCue.set(name, t)
    switch (name) {
      case 'swish':
        burst(t, 1640, .13, .22, .58, .032)
        break
      case 'breaker':
        burst(t, 327, .48, 2.98, .51, .93)
        burst(t + .51, 1104, .26, 2.55, .81, 1.52)
        break
      case 'snarl':
        burst(t, 380, .19, .45, 1.8, .047)
        tone(t, 119, .038, .43, 62)
        break
      case 'impact':
        burst(t, 286, .3, .24, .71)
        tone(t, 142, .065, .18, 54)
        break
      case 'blast':
        burst(t, 1112, .38, .44, .68)
        burst(t + .06, 144, .43, .83)
        break
      case 'snap':
        burst(t, 742, .22, .12)
        burst(t + .083, 1418, .16, .21)
        break
      case 'thunder':
        thunder(t, .84)
        break
      case 'call':
        tone(t, 780, .018, .22, 1110, .04, .04)
        tone(t + .2, 1080, .014, .34, 840, .04, .09)
        break
      case 'pickup':
        burst(t, 960, 0.11, 0.15)
        tone(t, 526, 0.038, 1.16)
        tone(t + 0.04, 792, 0.021, 1.48)
        tone(t + 0.035, 1320, 0.008, 0.65)
        break
      case 'signal':
        burst(t, 740, 0.22, 0.12)
        burst(t + 0.09, 390, 0.32, 0.16)
        tone(t + 0.09, 329, 0.036, 1.2)
        tone(t + 0.1, 663, 0.015, 0.83)
        horn(t + .5, 120, .47)
        break
      case 'door':
        burst(t, 530, 0.24, 0.17)
        burst(t + 0.04, 690, 0.13, 0.6, 8, 0.07)
        tone(t + 0.32, 121, 0.056, 0.31, 63)
        break
      case 'hit':
        burst(t, 810, 0.35, 1.2, 0.66, 0.06)
        tone(t, 115, 0.072, 0.55, 42)
        break
      case 'win':
        horn(t + 0.1, 147, 1)
        horn(t + 0.24, 184, 0.72)
        break
      case 'loss':
        thunder(t, 1)
        tone(t + 0.24, 246, 0.043, 3.9, 225, 0.04)
        break
    }
  }

  let lastMix = -1, nextThunder = 9, nextStep = 0, sleep
  function update({ indoors, wave = 0, moving = 0, carrying, wood }) {
    const t = audio.currentTime
    if (t - lastMix >= 0.065) {
      lastMix = t
      const gust = Math.sin(t * 0.83) * 0.65 + Math.sin(t * 1.39) * 0.35
      const swell = 0.5 + 0.5 * Math.sin(t * 1.72)
      wind(indoors ? 0.091 : 0.17 + gust * 0.05, 186 + gust * 55)
      sea(indoors ? 0.077 : 0.2 + wave * 0.24 + swell * 0.05, indoors ? 125 : 240 + wave * 370)
      spray(indoors ? 0.014 : 0.034 + wave * 0.048, indoors ? 770 : 2500 + gust * 380)
      patter(indoors ? 0.069 : 0.097, indoors ? 1110 : 2550)
    }
    if (t >= nextThunder) {
      thunder(t, indoors ? 0.3 : 0.66)
      nextThunder = t + 16 + Math.random() * 22
    }
    if (moving > 0.08 && t >= nextStep) {
      step(t, indoors || wood, carrying)
      nextStep = t + 0.48 - 0.23 * moving + (carrying ? 0.04 : 0)
    }
  }

  function gate(on) {
    clearTimeout(sleep)
    const t = audio.currentTime
    master.gain.setTargetAtTime(on ? 0.65 : 0, t, on ? 0.07 : 0.012)
    if (!on) {
      for (const source of voices) source.stop(t + 0.075)
      lastCue.clear()
      sleep = setTimeout(() => audio.suspend().catch(() => {}), 125)
    }
  }
  return { gate, update, cue }
}
