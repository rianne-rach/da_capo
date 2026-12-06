import { useEffect, useRef, useState } from 'react'
import { INSTRUMENTS, LEVELS, GOALS } from '../engine/templates.js'
import { getRecommender } from '../engine/recommend.js'
import { scheduledToday } from '../engine/planTracker.js'
import Metronome from './Metronome.jsx'

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

export default function Practice({ profile, setProfile, repertoire, sessions, plans, onLog }) {
  const [plan, setPlan] = useState(null)
  const [idx, setIdx] = useState(0)
  const [left, setLeft] = useState(0)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [done, setDone] = useState(false)
  const tick = useRef(null)

  const today = scheduledToday(plans, sessions)

  // Fill the builder with what's left of today's planned session.
  function loadPlanned(day) {
    const left = Math.ceil((day.target.minutes - day.minutes) / 5) * 5
    setProfile({ ...profile, goal: day.target.goal, minutes: Math.min(90, Math.max(5, left)) })
  }

  const set = (k) => (e) => setProfile({ ...profile, [k]: k === 'minutes' ? Number(e.target.value) : e.target.value })

  function build(e) {
    e.preventDefault()
    const recommend = getRecommender()
    const p = recommend(profile, { repertoire, sessions })
    setPlan(p)
    setIdx(0)
    setLeft(p.segments[0].minutes * 60)
    setElapsed(0)
    setRunning(false)
    setDone(false)
  }

  // One-second countdown while running; moves to the next segment at zero.
  useEffect(() => {
    if (!running) return
    tick.current = setInterval(() => {
      setElapsed((x) => x + 1)
      setLeft((x) => x - 1)
    }, 1000)
    return () => clearInterval(tick.current)
  }, [running])

  useEffect(() => {
    if (!plan || left > 0 || !running) return
    next()
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    if (idx + 1 < plan.segments.length) {
      setIdx(idx + 1)
      setLeft(plan.segments[idx + 1].minutes * 60)
    } else {
      setRunning(false)
      setLeft(0)
    }
  }

  function finish() {
    setRunning(false)
    const minutes = Math.max(1, Math.round(elapsed / 60))
    onLog({ minutes, goal: plan.goal, instrument: plan.instrument, pieceId: plan.pieceId })
    setDone(true)
  }

  const seg = plan?.segments[idx]
  const segTotal = seg ? seg.minutes * 60 : 1
  const progress = seg ? 1 - left / segTotal : 0

  return (
    <div className="practice">
      {today.length > 0 && (
        <section className="card plan-today">
          {today.map(({ plan: p, s: { todayDay: d } }) => (
            <div key={p.id} className="today-row">
              <p>
                <b>{p.name}</b> · today: {d.target.minutes} min of {GOALS[d.target.goal]?.label}
                {d.status === 'done' ? <span className="ok"> · done</span> : d.minutes ? ` · ${d.minutes} logged, ${d.target.minutes - d.minutes} to go` : ' · not started'}
              </p>
              {d.status !== 'done' && <button onClick={() => loadPlanned(d)}>Load into planner</button>}
            </div>
          ))}
        </section>
      )}

      <div className="side">
        <form className="card builder" onSubmit={build}>
          <h2>Plan today's session</h2>
          <label>Instrument
            <select value={profile.instrument} onChange={set('instrument')}>
              {Object.entries(INSTRUMENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label>Level
            <select value={profile.level} onChange={set('level')}>
              {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label>Main goal
            <select value={profile.goal} onChange={set('goal')}>
              {Object.entries(GOALS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label>Time available: <strong>{profile.minutes} min</strong>
            <input type="range" min="5" max="90" step="5" value={profile.minutes} onChange={set('minutes')} />
          </label>
          <button className="primary" type="submit">{plan ? 'Rebuild plan' : 'Build my plan'}</button>
        </form>
        <Metronome />
      </div>

      <section className="card plan">
        {!plan && (
          <div className="empty">
            <Staff />
            <p>Choose your instrument, goal and time, then build a plan. It will use your repertoire and recent practice to decide what to focus on.</p>
          </div>
        )}
        {plan && (
          <>
            <h2>{plan.title}</h2>
            <ol className="segments">
              {plan.segments.map((s, i) => (
                <li key={i} className={i === idx ? 'now' : i < idx ? 'past' : ''}>
                  <span className="min">{s.minutes} min</span>
                  <div><strong>{s.title}</strong><p>{s.text}</p></div>
                </li>
              ))}
            </ol>

            <div className="timer">
              <div className="ring" style={{ '--p': progress }}>
                <span>{fmt(Math.max(0, left))}</span>
                <small>{seg?.title}</small>
              </div>
              <div className="controls">
                {!done && <button className="primary" onClick={() => setRunning(!running)}>{running ? 'Pause' : elapsed ? 'Resume' : 'Start'}</button>}
                {!done && <button onClick={next} disabled={idx + 1 >= plan.segments.length}>Next segment</button>}
                {!done && <button onClick={finish} disabled={elapsed < 1}>Finish &amp; log</button>}
                {done && <p className="logged">Logged {Math.max(1, Math.round(elapsed / 60))} min. Nice work.</p>}
              </div>
            </div>

            <details className="why">
              <summary>Why this plan?</summary>
              <ul>{plan.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
              <p className="note">Generated by a rule-based recommender (no AI model). See <code>src/engine/recommend.js</code>.</p>
            </details>
          </>
        )}
      </section>
    </div>
  )
}

function Staff() {
  return (
    <svg viewBox="0 0 240 90" className="staff" aria-hidden="true">
      {[20, 32, 44, 56, 68].map((y) => <line key={y} x1="0" x2="240" y1={y} y2={y} />)}
      {[[50, 56], [90, 44], [130, 50], [170, 32], [210, 38]].map(([x, y], i) => (
        <g key={i}><ellipse cx={x} cy={y} rx="7" ry="5" transform={`rotate(-20 ${x} ${y})`} /><line x1={x + 6} x2={x + 6} y1={y} y2={y - 30} className="stem" /></g>
      ))}
    </svg>
  )
}
