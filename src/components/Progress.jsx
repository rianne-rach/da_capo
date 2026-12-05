import { GOALS } from '../engine/templates.js'
import { dayKey } from '../storage.js'

const DAY = 86400000

export default function Progress({ sessions, weeklyGoal, setWeeklyGoal, onDelete }) {
  const now = Date.now()

  // Last 7 calendar days, oldest first.
  const days = Array.from({ length: 7 }, (_, i) => {
    const ts = now - (6 - i) * DAY
    const key = dayKey(ts)
    const minutes = sessions.filter((s) => dayKey(s.date) === key).reduce((a, s) => a + s.minutes, 0)
    return { key, label: new Date(ts).toLocaleDateString(undefined, { weekday: 'short' }), minutes }
  })
  const week = days.reduce((a, d) => a + d.minutes, 0)
  const max = Math.max(30, ...days.map((d) => d.minutes))
  const pct = Math.min(100, Math.round((week / weeklyGoal) * 100))

  // Streak: consecutive days with practice, counting back from today
  // (or from yesterday if nothing logged yet today).
  const practiced = new Set(sessions.map((s) => dayKey(s.date)))
  let streak = 0
  let t = practiced.has(dayKey(now)) ? now : now - DAY
  while (practiced.has(dayKey(t))) { streak++; t -= DAY }

  const byGoal = Object.entries(GOALS)
    .map(([k, g]) => ({ k, label: g.label, minutes: sessions.filter((s) => s.goal === k && now - s.date < 7 * DAY).reduce((a, s) => a + s.minutes, 0) }))
    .filter((g) => g.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
  const goalMax = Math.max(1, ...byGoal.map((g) => g.minutes))

  return (
    <div className="progress">
      <div className="stats">
        <div className="stat"><span>{week}</span><small>minutes this week</small></div>
        <div className="stat"><span>{streak}</span><small>day streak</small></div>
        <div className="stat"><span>{sessions.length}</span><small>sessions logged</small></div>
      </div>

      <section className="card">
        <div className="goalhead">
          <h2>Weekly goal</h2>
          <label>Target
            <input type="number" min="10" step="10" value={weeklyGoal} onChange={(e) => setWeeklyGoal(Math.max(10, Number(e.target.value) || 10))} /> min
          </label>
        </div>
        <div className="meter" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100"><div style={{ width: pct + '%' }} /></div>
        <p>{week} of {weeklyGoal} minutes ({pct}%){pct >= 100 ? ' — goal reached!' : `, ${weeklyGoal - week} to go`}</p>
      </section>

      <section className="card">
        <h2>Last 7 days</h2>
        <div className="bars">
          {days.map((d) => (
            <div key={d.key} className="bar">
              <span className="val">{d.minutes || ''}</span>
              <div className="col"><div style={{ height: (d.minutes / max) * 100 + '%' }} /></div>
              <span className="lbl">{d.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Time by goal, last 7 days</h2>
        {byGoal.length === 0 ? <p className="empty">Log a session to see this.</p> : (
          <ul className="hbars">
            {byGoal.map((g) => (
              <li key={g.k}><span>{g.label}</span><div><div style={{ width: (g.minutes / goalMax) * 100 + '%' }} /></div><b>{g.minutes} min</b></li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Session history</h2>
        {sessions.length === 0 ? <p className="empty">No sessions yet.</p> : (
          <ul className="history">
            {[...sessions].sort((a, b) => b.date - a.date).slice(0, 15).map((s) => (
              <li key={s.id}>
                <span>{new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                <span>{GOALS[s.goal]?.label}</span>
                <b>{s.minutes} min</b>
                <button className="ghost" onClick={() => onDelete(s.id)} aria-label="Delete session">Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
