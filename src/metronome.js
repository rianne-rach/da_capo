import { useEffect, useRef, useState } from 'react'
import { useStored } from './storage.js'

export const MIN_BPM = 30
export const MAX_BPM = 240
const clamp = (n) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)))

const MARKINGS = [[60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [168, 'Allegro'], [200, 'Presto'], [Infinity, 'Prestissimo']]
export const marking = (bpm) => MARKINGS.find(([max]) => bpm < max)[1]

// A woodblock-style tick: a short pitched knock plus a sharp noise attack,
// both dying away in a few milliseconds. Built once per pitch and reused.
function makeTick(ctx, freq) {
  const rate = ctx.sampleRate
  const buf = ctx.createBuffer(1, Math.floor(rate * 0.04), rate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) {
    const t = i / rate
    d[i] = 0.8 * Math.sin(2 * Math.PI * freq * t) * Math.exp(-t / 0.007) + 0.5 * (Math.random() * 2 - 1) * Math.exp(-t / 0.0012)
  }
  return buf
}

// Metronome engine. Lives in App so it keeps playing while you move between
// pages or close the metronome sheet.
export function useMetronome() {
  const [bpm, setBpmRaw] = useStored('metronomeBpm', 80)
  const [meter, setMeter] = useStored('metronomeMeter', 4)
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(-1)
  const audio = useRef(null)
  const live = useRef({ bpm, meter })
  const taps = useRef([])

  // The scheduler reads tempo and meter from this ref, so changes apply mid-bar.
  useEffect(() => { live.current = { bpm, meter } }, [bpm, meter])

  // Look-ahead scheduling: ticks are queued on the audio clock slightly ahead
  // of time, which keeps them steady even when the page is busy.
  useEffect(() => {
    if (!running) return
    const { ctx, high, low } = audio.current
    const pending = new Set()
    let next = ctx.currentTime + 0.05
    let count = 0
    const id = setInterval(() => {
      while (next < ctx.currentTime + 0.1) {
        const n = count % live.current.meter
        const src = ctx.createBufferSource()
        src.buffer = n === 0 && live.current.meter > 1 ? high : low
        src.connect(ctx.destination)
        src.start(next)
        const t = setTimeout(() => { pending.delete(t); setBeat(n) }, Math.max(0, (next - ctx.currentTime) * 1000))
        pending.add(t)
        next += 60 / live.current.bpm
        count++
      }
    }, 25)
    return () => {
      clearInterval(id)
      pending.forEach(clearTimeout)
      setBeat(-1)
    }
  }, [running])

  useEffect(() => () => { audio.current?.ctx.close() }, [])

  function toggle() {
    // Browsers only allow audio to start inside a tap, so create/resume it here.
    if (!running) {
      if (!audio.current) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)()
        audio.current = { ctx, high: makeTick(ctx, 2000), low: makeTick(ctx, 1300) }
      }
      audio.current.ctx.resume()
    }
    setRunning(!running)
  }

  function tap() {
    const now = performance.now()
    const prev = taps.current
    const list = prev.length && now - prev[prev.length - 1] < 2000 ? [...prev, now].slice(-5) : [now]
    taps.current = list
    if (list.length >= 2) setBpmRaw(clamp(60000 / ((list[list.length - 1] - list[0]) / (list.length - 1))))
  }

  return { bpm, setBpm: (n) => setBpmRaw(clamp(n)), meter, setMeter, running, beat, toggle, tap }
}
