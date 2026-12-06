import { useEffect, useRef, useState } from 'react'
import { useStored } from '../storage.js'

const MIN = 30
const MAX = 240
const clamp = (n) => Math.min(MAX, Math.max(MIN, Math.round(n)))
const METERS = [1, 2, 3, 4, 5, 6, 7, 9, 12]

const MARKINGS = [[60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [168, 'Allegro'], [200, 'Presto'], [Infinity, 'Prestissimo']]
const marking = (bpm) => MARKINGS.find(([max]) => bpm < max)[1]

// A short sine blip; the downbeat is higher and louder.
function click(ctx, time, accent) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = accent ? 1600 : 1000
  gain.gain.setValueAtTime(0.0001, time)
  gain.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.5, time + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05)
  osc.connect(gain).connect(ctx.destination)
  osc.start(time)
  osc.stop(time + 0.06)
}

export default function Metronome() {
  const [bpm, setBpmRaw] = useStored('metronomeBpm', 80)
  const [meter, setMeter] = useStored('metronomeMeter', 4)
  const [running, setRunning] = useState(false)
  const [beat, setBeat] = useState(-1)
  const audio = useRef(null)
  const live = useRef({ bpm, meter })
  const taps = useRef([])

  const setBpm = (n) => setBpmRaw(clamp(n))

  // The scheduler reads tempo and meter from this ref, so changes apply mid-bar.
  useEffect(() => { live.current = { bpm, meter } }, [bpm, meter])

  // Look-ahead scheduling: clicks are queued on the audio clock slightly ahead
  // of time, which keeps them steady even when the page is busy.
  useEffect(() => {
    if (!running) return
    const ctx = audio.current
    const pending = new Set()
    let next = ctx.currentTime + 0.05
    let count = 0
    const id = setInterval(() => {
      while (next < ctx.currentTime + 0.1) {
        const n = count % live.current.meter
        click(ctx, next, n === 0 && live.current.meter > 1)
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

  useEffect(() => () => { audio.current?.close() }, [])

  function toggle() {
    // Browsers only allow audio to start inside a click, so create/resume it here.
    if (!running) {
      audio.current ??= new (window.AudioContext || window.webkitAudioContext)()
      audio.current.resume()
    }
    setRunning(!running)
  }

  function tap() {
    const now = performance.now()
    const prev = taps.current
    const list = prev.length && now - prev[prev.length - 1] < 2000 ? [...prev, now].slice(-5) : [now]
    taps.current = list
    if (list.length >= 2) setBpm(60000 / ((list[list.length - 1] - list[0]) / (list.length - 1)))
  }

  return (
    <section className="card metronome">
      <h2>Metronome</h2>
      <div className="beats" aria-hidden="true">
        {Array.from({ length: meter }, (_, i) => (
          <span key={i} className={[i === beat && 'on', i === 0 && meter > 1 && 'accent'].filter(Boolean).join(' ')} />
        ))}
      </div>
      <div className="bpm">
        <button onClick={() => setBpm(bpm - 4)} aria-label="Slower by 4 bpm">−4</button>
        <div>
          <output aria-live="polite">{bpm}</output>
          <small>bpm · {marking(bpm)}</small>
        </div>
        <button onClick={() => setBpm(bpm + 4)} aria-label="Faster by 4 bpm">+4</button>
      </div>
      <input type="range" min={MIN} max={MAX} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} aria-label="Tempo in beats per minute" />
      <div className="metro-row">
        <label>Beats per bar
          <select value={meter} onChange={(e) => setMeter(Number(e.target.value))}>
            {METERS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <button onClick={tap}>Tap tempo</button>
      </div>
      <button className="primary" onClick={toggle}>{running ? 'Stop' : 'Start metronome'}</button>
    </section>
  )
}
