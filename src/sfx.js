// Home-screen sound effects: goose voices, glass tinkle, snow splat.
// Browsers only allow audio after the first tap, so nothing plays until the
// page has been touched once.

let ctx = null
const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null

function unlock() {
  try {
    ctx ??= new AC()
    ctx.resume()
  } catch { /* no audio */ }
}
if (AC) window.addEventListener('pointerdown', unlock, { capture: true })

const ready = () => ctx && ctx.state === 'running'

// A goose call is a nasal, buzzy vowel: a harmonic-rich tone shaped by vocal
// formants, with a fast pitch swoop and a raspy flutter. Built sample by
// sample once per call type, then replayed at slightly different speeds.
const VOICES = {
  honk: { dur: 0.3, rough: 0.55, noise: 0.05, f0: (u) => 300 + 230 * Math.min(1, u * 4) - 150 * Math.max(0, u - 0.3) },
  squawk: { dur: 0.17, rough: 0.9, noise: 0.14, f0: (u) => 480 + 330 * Math.sin(Math.min(1, u * 1.6) * Math.PI) },
  question: { dur: 0.24, rough: 0.35, noise: 0.03, f0: (u) => 360 - 40 * Math.min(1, u * 2) + 260 * Math.max(0, u - 0.55) },
  huff: { dur: 0.14, rough: 0.7, noise: 0.25, f0: (u) => 260 - 60 * u },
}
const FORMANTS = [[720, 170, 1], [1320, 240, 0.75], [2600, 360, 0.3]]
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
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const u = t / v.dur
    const f = v.f0(u) * (1 + (Math.random() - 0.5) * 0.03)
    phase += (2 * Math.PI * f) / sr
    let s = 0
    for (let k = 1; k * f < 5200; k++) {
      let g = 0.03
      for (const [fc, bw, a] of FORMANTS) g += a * Math.exp(-((k * f - fc) ** 2) / (2 * bw * bw))
      s += (g * Math.sin(k * phase)) / Math.sqrt(k)
    }
    const flutter = 1 - v.rough * 0.5 * (1 + Math.sin(2 * Math.PI * 58 * t + Math.sin(2 * Math.PI * 7 * t)))
    const env = Math.min(1, t / 0.015) * Math.min(1, (v.dur - t) / 0.06)
    d[i] = (s * flutter + v.noise * (Math.random() * 2 - 1)) * env
    peak = Math.max(peak, Math.abs(d[i]))
  }
  for (let i = 0; i < n; i++) d[i] /= peak || 1
  return (cache[kind] = buf)
}

export function gooseSound(kind, { volume = 0.32, times = 1 } = {}) {
  if (!ready()) return
  try {
    const buf = voiceBuffer(kind)
    const rate = 0.93 + Math.random() * 0.14
    for (let i = 0; i < times; i++) {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = rate * (i ? 0.96 : 1)
      const g = ctx.createGain()
      g.gain.value = volume
      src.connect(g).connect(ctx.destination)
      src.start(ctx.currentTime + i * (buf.duration / rate + 0.07))
    }
  } catch { /* ignore */ }
}

// Glass breaking: a few soft pings plus a crackle, kept quiet and rounded
// off so it isn't harsh.
const GLASS_VOLUME = 0.3
export function tinkle() {
  if (!ready()) return
  const t0 = ctx.currentTime
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 4200
  lp.connect(ctx.destination)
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
// grows with the snow being pushed, and a beep-beep when it changes direction.
export function plowEngine() {
  if (!ready()) return null
  const now = () => ctx.currentTime
  const out = ctx.createGain()
  out.gain.value = 0
  out.connect(ctx.destination)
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
  noise.connect(bp).connect(scrape).connect(ctx.destination)
  ;[low, mid, lfo, noise].forEach((n) => n.start())
  // Starting up: a quick rev.
  out.gain.setTargetAtTime(0.16, now(), 0.05)
  low.frequency.setValueAtTime(40, now())
  low.frequency.linearRampToValueAtTime(62, now() + 0.25)
  low.frequency.linearRampToValueAtTime(42, now() + 0.6)

  return {
    set(speed, load) {
      const v = Math.min(1, speed / 320)
      const t = now()
      out.gain.setTargetAtTime(0.1 + v * 0.1, t, 0.12)
      low.frequency.setTargetAtTime(42 + v * 34, t, 0.15)
      mid.frequency.setTargetAtTime(84 + v * 68, t, 0.15)
      lfo.frequency.setTargetAtTime(9 + v * 12, t, 0.2)
      lp.frequency.setTargetAtTime(240 + v * 420, t, 0.15)
      scrape.gain.setTargetAtTime(Math.min(1, load / 500) * Math.min(1, speed / 90) * 0.07, t, 0.08)
    },
    beep() {
      for (let i = 0; i < 2; i++) {
        const t = now() + i * 0.26
        const o = ctx.createOscillator()
        o.type = 'square'
        o.frequency.value = 1100
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.035, t + 0.01)
        g.gain.setValueAtTime(0.035, t + 0.13)
        g.gain.linearRampToValueAtTime(0.0001, t + 0.15)
        o.connect(g).connect(ctx.destination)
        o.start(t)
        o.stop(t + 0.16)
      }
    },
    stop() {
      const t = now()
      out.gain.setTargetAtTime(0, t, 0.15)
      scrape.gain.setTargetAtTime(0, t, 0.08)
      low.frequency.setTargetAtTime(30, t, 0.2)
      setTimeout(() => [low, mid, lfo, noise].forEach((n) => { try { n.stop() } catch { /* already stopped */ } }), 1200)
    },
  }
}

// Soft crunch of a snowball breaking.
export const splat = () => ready() && noiseBurst(0.16, 900, 0.22)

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
  src.connect(f).connect(g).connect(ctx.destination)
  src.start()
}
