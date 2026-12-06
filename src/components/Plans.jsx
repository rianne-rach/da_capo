import { useState } from 'react'
import { GOALS } from '../engine/templates.js'
import { WEEKDAYS, WEEK_ORDER, parseDay, fmtDay, summarize, nudges } from '../engine/planTracker.js'
import { dayKey, uid } from '../storage.js'

const DEFAULT_DAY = { minutes: 20, goal: 'repertoire' }
const defaultSchedule = () => WEEKDAYS.map((_, d) => (d === 0 || d === 6 ? null : { ...DEFAULT_DAY }))
const STANDING = { new: 'Just started', 'on-track': 'On track', slipping: 'Slipping', behind: 'Behind', upcoming: 'Not started', finished: 'Finished' }
const LEGEND = [['done', 'Hit target'], ['partial', 'Fell short'], ['missed', 'Missed'], ['today', 'Today'], ['upcoming', 'Scheduled'], ['bonus', 'Extra practice']]

export default function Plans({ plans, setPlans, sessions }) {
  const [editing, setEditing] = useState(null) // null, 'new', or a plan id

  function save(plan) {
    setPlans(plans.some((p) => p.id === plan.id) ? plans.map((p) => (p.id === plan.id ? plan : p)) : [...plans, plan])
    setEditing(null)
  }
  const update = (id, patch) => setPlans(plans.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  function remove(plan) {
    if (window.confirm(`Delete "${plan.name}"? Your logged sessions are kept.`)) setPlans(plans.filter((p) => p.id !== plan.id))
  }

  return (
    <div className="plans">
      <section className="card plans-head">
        <div>
          <h2>Long-term plans</h2>
          <p>Set a weekly schedule for the coming weeks or months. Every session you log on the Practice tab counts toward it, and the plan shows where you're keeping up and where you're slipping.</p>
        </div>
        {editing !== 'new' && <button className="primary" onClick={() => setEditing('new')}>New plan</button>}
      </section>

      {editing === 'new' && <PlanForm onSave={save} onCancel={() => setEditing(null)} />}
      {plans.length === 0 && editing !== 'new' && <p className="card empty">No plans yet. Make one for a recital, jury, audition, or just a habit you want to build.</p>}

      {plans.map((p) => (editing === p.id
        ? <PlanForm key={p.id} initial={p} onSave={save} onCancel={() => setEditing(null)} />
        : <PlanCard key={p.id} plan={p} sessions={sessions} onUpdate={(patch) => update(p.id, patch)} onEdit={() => setEditing(p.id)} onDelete={() => remove(p)} />
      ))}
    </div>
  )
}

function PlanForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [start, setStart] = useState(initial?.start ?? dayKey(Date.now()))
  const [weeks, setWeeks] = useState(initial?.weeks ?? 8)
  const [schedule, setSchedule] = useState(initial?.schedule ?? defaultSchedule())
  const [error, setError] = useState('')

  const setDay = (d, patch) => setSchedule(schedule.map((s, i) => (i !== d ? s : patch === null ? null : { ...(s || DEFAULT_DAY), ...patch })))
  const active = schedule.filter(Boolean)

  function submit(e) {
    e.preventDefault()
    if (!name.trim()) return setError('Give the plan a name.')
    if (!active.length) return setError('Pick at least one practice day.')
    onSave({ milestones: [], ...initial, id: initial?.id ?? uid(), name: name.trim(), start, weeks, schedule })
  }

  return (
    <form className="card plan-form" onSubmit={submit}>
      <h2>{initial ? 'Edit plan' : 'New plan'}</h2>
      <div className="plan-fields">
        <label>Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Spring recital" />
        </label>
        <label>Starts
          <input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} required />
        </label>
        <label>Length (weeks)
          <input type="number" min="1" max="52" value={weeks} onChange={(e) => setWeeks(Math.min(52, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
      </div>

      <h3>Weekly schedule</h3>
      <ul className="week-sched">
        {WEEK_ORDER.map((d) => {
          const s = schedule[d]
          return (
            <li key={d} className={s ? '' : 'off'}>
              <label className="dayname">
                <input type="checkbox" checked={!!s} onChange={(e) => setDay(d, e.target.checked ? {} : null)} />
                {WEEKDAYS[d]}
              </label>
              {s ? (
                <>
                  <label className="mins">
                    <input type="number" min="5" max="90" step="5" value={s.minutes} onChange={(e) => setDay(d, { minutes: Math.min(90, Math.max(5, Number(e.target.value) || 5)) })} aria-label={`${WEEKDAYS[d]} minutes`} />
                    min
                  </label>
                  <select value={s.goal} onChange={(e) => setDay(d, { goal: e.target.value })} aria-label={`${WEEKDAYS[d]} focus`}>
                    {Object.entries(GOALS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </>
              ) : <span className="rest">Rest day</span>}
            </li>
          )
        })}
      </ul>
      <p className="sched-total">{active.length} day{active.length === 1 ? '' : 's'} a week · {active.reduce((a, s) => a + s.minutes, 0)} min a week · {weeks} week{weeks === 1 ? '' : 's'}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="plan-actions">
        <button className="primary" type="submit">{initial ? 'Save changes' : 'Create plan'}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function PlanCard({ plan, sessions, onUpdate, onEdit, onDelete }) {
  const s = summarize(plan, sessions)
  const notes = nudges(plan, s)

  return (
    <section className="card plan-card">
      <div className="plan-top">
        <div>
          <h2>{plan.name}</h2>
          <p className="dates">{fmtDay(plan.start)} – {fmtDay(s.end, { month: 'short', day: 'numeric', year: 'numeric' })} · {plan.weeks} weeks</p>
        </div>
        <span className={'standing ' + s.standing}>{STANDING[s.standing]}</span>
      </div>

      <div className="plan-stats">
        <div><b>{s.rate == null ? '–' : Math.round(s.rate * 100) + '%'}</b><small>sessions kept</small></div>
        <div><b>{s.streak}</b><small>in a row</small></div>
        <div><b>{s.weekNo == null ? '–' : `${s.weekHit}/${s.weekTarget}`}</b><small>{s.weekNo == null ? 'this week' : `week ${s.weekNo + 1} of ${plan.weeks}`}</small></div>
        <div><b>{s.minutes}</b><small>of {s.targetMinutes} min</small></div>
      </div>

      {notes.length > 0 && <ul className="nudges">{notes.map((n, i) => <li key={i} className={n.tone}>{n.text}</li>)}</ul>}

      <Calendar days={s.days} />
      <Milestones milestones={plan.milestones} today={s.today} onChange={(milestones) => onUpdate({ milestones })} />

      <div className="plan-actions">
        <button onClick={onEdit}>Edit schedule</button>
        <button className="ghost" onClick={onDelete}>Delete plan</button>
      </div>
    </section>
  )
}

function Calendar({ days }) {
  // Pad the start and end so every row runs Monday to Sunday.
  const lead = (parseDay(days[0].key).getDay() + 6) % 7
  const trail = (7 - ((lead + days.length) % 7)) % 7
  const cells = [...Array(lead).fill(null), ...days, ...Array(trail).fill(null)]

  return (
    <div className="cal-wrap">
      <div className="cal">
        {WEEK_ORDER.map((d) => <span key={d} className="cal-head">{WEEKDAYS[d][0]}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} className="day out" />
          const label = `${fmtDay(d.key, { weekday: 'short', month: 'short', day: 'numeric' })}: ${d.target ? `${d.minutes} of ${d.target.minutes} min, ${GOALS[d.target.goal]?.label}` : d.minutes ? `${d.minutes} min extra` : 'rest day'}`
          return <span key={d.key} className={'day ' + d.status} title={label} aria-label={label}>{parseDay(d.key).getDate()}</span>
        })}
      </div>
      <ul className="legend">
        {LEGEND.map(([k, v]) => <li key={k}><span className={'day ' + k} />{v}</li>)}
      </ul>
    </div>
  )
}

function Milestones({ milestones, today, onChange }) {
  const [text, setText] = useState('')
  const [due, setDue] = useState('')

  function add(e) {
    e.preventDefault()
    if (!text.trim()) return
    onChange([...milestones, { id: uid(), text: text.trim(), due: due || null, done: false }])
    setText('')
    setDue('')
  }
  const toggle = (id) => onChange(milestones.map((m) => (m.id === id ? { ...m, done: !m.done } : m)))
  const remove = (id) => onChange(milestones.filter((m) => m.id !== id))
  const sorted = [...milestones].sort((a, b) => a.done - b.done || (a.due || '9999').localeCompare(b.due || '9999'))

  return (
    <div className="milestones">
      <h3>Milestones</h3>
      {sorted.length === 0 && <p className="empty">Add checkpoints like "first page memorized", each with a due date.</p>}
      <ul>
        {sorted.map((m) => {
          const overdue = !m.done && m.due && m.due < today
          return (
            <li key={m.id} className={m.done ? 'done' : overdue ? 'overdue' : ''}>
              <label>
                <input type="checkbox" checked={m.done} onChange={() => toggle(m.id)} />
                <span>{m.text}</span>
              </label>
              <small>{m.done ? 'Done' : m.due ? `${overdue ? 'Overdue · ' : 'Due '}${fmtDay(m.due)}` : 'No date'}</small>
              <button className="ghost" onClick={() => remove(m.id)} aria-label={`Remove ${m.text}`}>Remove</button>
            </li>
          )
        })}
      </ul>
      <form className="addrow" onSubmit={add}>
        <input placeholder="New milestone" value={text} onChange={(e) => setText(e.target.value)} aria-label="Milestone" />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
        <button type="submit">Add milestone</button>
      </form>
    </div>
  )
}
