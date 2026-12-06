import { MIN_BPM, MAX_BPM, marking } from '../metronome.js'

const METERS = [1, 2, 3, 4, 5, 6, 7, 9, 12]

// Controls for the metronome engine (src/metronome.js), shown in a bottom sheet.
export default function Metronome({ bpm, setBpm, meter, setMeter, running, beat, toggle, tap }) {
  return (
    <div className="metronome">
      <div className="beats" aria-hidden="true">
        {Array.from({ length: meter }, (_, i) => (
          <span key={i} className={[i === beat && 'on', i === 0 && meter > 1 && 'accent'].filter(Boolean).join(' ')} />
        ))}
      </div>
      <div className="bpm">
        <button className="round" onClick={() => setBpm(bpm - 4)} aria-label="Slower by 4 bpm">−4</button>
        <div>
          <output aria-live="polite">{bpm}</output>
          <small>bpm · {marking(bpm)}</small>
        </div>
        <button className="round" onClick={() => setBpm(bpm + 4)} aria-label="Faster by 4 bpm">+4</button>
      </div>
      <input type="range" min={MIN_BPM} max={MAX_BPM} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} aria-label="Tempo in beats per minute" />
      <div className="metro-row">
        <label>Beats per bar
          <select value={meter} onChange={(e) => setMeter(Number(e.target.value))}>
            {METERS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <button onClick={tap}>Tap tempo</button>
      </div>
      <button className="primary wide" onClick={toggle}>{running ? 'Stop' : 'Start'}</button>
    </div>
  )
}
