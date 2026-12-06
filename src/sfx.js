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

// Glass breaking: a few short, bright pings plus a crackle.
export function tinkle() {
  if (!ready()) return
  const t0 = ctx.currentTime
  for (let i = 0; i < 6; i++) {
    const t = t0 + i * 0.03 + Math.random() * 0.02
    const osc = ctx.createOscillator()
    osc.frequency.value = 2400 + Math.random() * 3200
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.08, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.2)
  }
  noiseBurst(0.12, 6000, 0.12)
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
