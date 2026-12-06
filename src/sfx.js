// Home-screen sound effects: goose voices, glass tinkle, snow splat.
// Browsers only allow audio after the first tap, so nothing plays until the
// page has been touched once.

let ctx = null
let master = null
let enabled = true
const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null

function unlock() {
  try {
    if (!ctx) {
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = enabled ? 1 : 0
      master.connect(ctx.destination)
    }
    ctx.resume()
  } catch { /* no audio */ }
}
if (AC) window.addEventListener('pointerdown', unlock, { capture: true })

const ready = () => enabled && ctx && ctx.state === 'running'

// Settings > Sound effects. Muting also silences anything already playing,
// like the plow engine.
export function setSoundEffects(on) {
  enabled = on
  if (master) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05)
}

// A goose call is a nasal, brassy vowel. Each call is built sample by sample:
// a harmonic-rich voice shaped by vocal formants (with a nasal dip), a pitch
// contour with the goose's characteristic upward "break" (a-HONK), a little
// vibrato and random wobble, then soft-clipped for brassiness. Built once per
// call type and replayed at slightly different speeds so it never repeats
// exactly.
const VOICES = {
  honk: {
    dur: 0.22, drive: 1.15, wobble: 0.06, noise: 0.02,
    f0: (u) => (u < 0.16 ? 290 + 40 * (u / 0.16) : u < 0.22 ? 330 + 200 * ((u - 0.16) / 0.06) : 530 + 30 * Math.sin(Math.min(1, (u - 0.22) / 0.4) * Math.PI) - 90 * Math.max(0, u - 0.7) / 0.3),
    amp: (u) => (u > 0.15 && u < 0.22 ? 0.6 : 1),
  },
  squawk: { dur: 0.13, drive: 1.35, wobble: 0.1, noise: 0.04, f0: (u) => 620 + 260 * Math.sin(Math.min(1, u * 1.5) * Math.PI) - 80 * u, amp: () => 1 },
  question: { dur: 0.2, drive: 1, wobble: 0.04, noise: 0.01, f0: (u) => (u < 0.55 ? 400 - 50 * (u / 0.55) : 350 + 260 * ((u - 0.55) / 0.45)), amp: () => 1 },
  huff: { dur: 0.12, drive: 1, wobble: 0.15, noise: 0.25, f0: (u) => 260 - 70 * u, amp: () => 1 },
}
const FORMANTS = [[560, 130, 1], [1180, 150, 0.85], [2650, 260, 0.35]]
const cache = {}

function voiceBuffer(kind) {
  if (cache[kind]) return cache[kind]
  const v = VOICES[kind]
  const sr = ctx.sampleRate
  const n = Math.floor(v.dur * sr)
  const buf = ctx.createBuffer(1, n, sr)
  const d = buf.getChannelData(0)
  let phase = 0
  let peak = 0
  let wob = 0
  let wobTarget = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const u = t / v.dur
    if (i % 400 === 0) wobTarget = (Math.random() * 2 - 1) * v.wobble
    wob += (wobTarget - wob) * 0.004
    const f = v.f0(u) * (1 + 0.018 * Math.sin(2 * Math.PI * 7 * t) + wob * 0.15)
    phase += (2 * Math.PI * f) / sr
    let s = 0
    for (let k = 1; k * f < 5000; k++) {
      const fk = k * f
      let g = 0.02 - 0.5 * Math.exp(-((fk - 900) ** 2) / (2 * 70 * 70)) * 0.04
      for (const [fc, bw, a] of FORMANTS) g += a * Math.exp(-((fk - fc) ** 2) / (2 * bw * bw))
      s += (Math.max(0.005, g) * Math.sin(k * phase)) / k ** 0.7
    }
    const env = Math.min(1, t / 0.008) * Math.min(1, (v.dur - t) / 0.045) * v.amp(u) * (1 + wob)
    const x = (s * 3 + v.noise * (Math.random() * 2 - 1)) * env
    d[i] = Math.tanh(x * v.drive)
    peak = Math.max(peak, Math.abs(d[i]))
  }
  for (let i = 0; i < n; i++) d[i] /= peak || 1
  return (cache[kind] = buf)
}

export function gooseSound(kind, { volume = 0.1, times = 1 } = {}) {
  if (!ready()) return
  try {
    const buf = voiceBuffer(kind)
    const rate = 0.93 + Math.random() * 0.14
    for (let i = 0; i < times; i++) {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = rate * (i ? 0.96 : 1)
      // Rounded off so it stays soft rather than buzzy.
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2300
      const g = ctx.createGain()
      g.gain.value = volume
      src.connect(lp).connect(g).connect(master)
      src.start(ctx.currentTime + i * (buf.duration / rate + 0.07))
    }
  } catch { /* ignore */ }
}

// Glass breaking: a few soft pings plus a crackle, kept quiet and rounded
// off so it isn't harsh.
const GLASS_VOLUME = 0.18
export function tinkle() {
  if (!ready()) return
  const t0 = ctx.currentTime
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 4200
  lp.connect(master)
  for (let i = 0; i < 5; i++) {
    const t = t0 + i * 0.035 + Math.random() * 0.02
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = 1600 + Math.random() * 1800
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.06 * GLASS_VOLUME, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
    osc.connect(g).connect(lp)
    osc.start(t)
    osc.stop(t + 0.18)
  }
  noiseBurst(0.1, 3200, 0.1 * GLASS_VOLUME)
}

// Snowplow: a diesel rumble that revs with speed and chugs, a scrape that
// grows with the snow being pushed, and a soft backup beeper while reversing.
export function plowEngine() {
  if (!ready()) return null
  const now = () => ctx.currentTime
  const out = ctx.createGain()
  out.gain.value = 0
  out.connect(master)
  const chug = ctx.createGain()
  chug.gain.value = 0.7
  chug.connect(out)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 240
  lp.Q.value = 2
  lp.connect(chug)
  const low = ctx.createOscillator()
  low.type = 'sawtooth'
  low.frequency.value = 40
  low.connect(lp)
  const mid = ctx.createOscillator()
  mid.type = 'square'
  mid.frequency.value = 80
  const midGain = ctx.createGain()
  midGain.gain.value = 0.35
  mid.connect(midGain).connect(lp)
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 9
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = 0.3
  lfo.connect(lfoDepth).connect(chug.gain)
  // Scrape: looping noise through a bandpass.
  const sr = ctx.sampleRate
  const nb = ctx.createBuffer(1, sr, sr)
  const nd = nb.getChannelData(0)
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = nb
  noise.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1300
  bp.Q.value = 0.7
  const scrape = ctx.createGain()
  scrape.gain.value = 0
  noise.connect(bp).connect(scrape).connect(master)
  ;[low, mid, lfo, noise].forEach((n) => n.start())
  // Starting up: a quick rev.
  out.gain.setTargetAtTime(0.07, now(), 0.05)
  low.frequency.setValueAtTime(40, now())
  low.frequency.linearRampToValueAtTime(62, now() + 0.25)
  low.frequency.linearRampToValueAtTime(42, now() + 0.6)

  let backing = false
  let beepTimer = 0
  return {
    set(speed, load) {
      const v = Math.min(1, speed / 320)
      const t = now()
      out.gain.setTargetAtTime(0.05 + v * 0.05, t, 0.12)
      low.frequency.setTargetAtTime(42 + v * 34, t, 0.15)
      mid.frequency.setTargetAtTime(84 + v * 68, t, 0.15)
      lfo.frequency.setTargetAtTime(9 + v * 12, t, 0.2)
      lp.frequency.setTargetAtTime(240 + v * 420, t, 0.15)
      scrape.gain.setTargetAtTime(Math.min(1, load / 500) * Math.min(1, speed / 90) * 0.035, t, 0.08)
    },
    // Classic backup alarm: a steady beep... beep... while reversing.
    reversing(on) {
      if (on === backing) return
      backing = on
      clearInterval(beepTimer)
      if (!on) return
      const beep = () => {
        const t = now()
        const o = ctx.createOscillator()
        o.frequency.value = 1040
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.016, t + 0.02)
        g.gain.setValueAtTime(0.016, t + 0.4)
        g.gain.linearRampToValueAtTime(0.0001, t + 0.44)
        o.connect(g).connect(master)
        o.start(t)
        o.stop(t + 0.46)
      }
      beep()
      beepTimer = setInterval(beep, 900)
    },
    stop() {
      clearInterval(beepTimer)
      const t = now()
      out.gain.setTargetAtTime(0, t, 0.15)
      scrape.gain.setTargetAtTime(0, t, 0.08)
      low.frequency.setTargetAtTime(30, t, 0.2)
      setTimeout(() => [low, mid, lfo, noise].forEach((n) => { try { n.stop() } catch { /* already stopped */ } }), 1200)
    },
  }
}

// Soft crunch of a snowball breaking.
export const splat = () => ready() && noiseBurst(0.14, 700, 0.07)

function noiseBurst(dur, freq, vol) {
  const sr = ctx.sampleRate
  const buf = ctx.createBuffer(1, Math.floor(sr * dur), sr)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * dur * 0.25))
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = freq
  const g = ctx.createGain()
  g.gain.value = vol
  src.connect(f).connect(g).connect(master)
  src.start()
}

// Segment alert for the practice timer. It's a practice tool like the
// metronome, so it plays even when Sound effects are off, and it's loud
// enough to hear over an instrument. A bell: a few inharmonic partials with
// a soft strike and a long decay.
function bell(t, freq, vol) {
  for (const [ratio, amp, decay] of [[1, 1, 1.6], [2.01, 0.45, 1], [2.76, 0.25, 0.7], [5.4, 0.12, 0.35]]) {
    const o = ctx.createOscillator()
    o.frequency.value = freq * ratio
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + decay + 0.05)
  }
}
export function chime(final = false) {
  if (!ctx || ctx.state !== 'running') return
  const t = ctx.currentTime + 0.02
  // Next segment: two notes, played twice. Session done: a rising three-note arpeggio.
  const notes = final ? [[0, 784], [0.18, 988], [0.36, 1175], [0.9, 1568]] : [[0, 988], [0.22, 784], [1.1, 988], [1.32, 784]]
  for (const [at, f] of notes) bell(t + at, f, 0.22)
}
