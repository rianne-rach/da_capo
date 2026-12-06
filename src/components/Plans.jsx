import { useState } from 'react'
import { INSTRUMENTS, LEVELS } from '../engine/templates.js'
import { daysUntil } from '../engine/recommend.js'
import { dayKey, uid } from '../storage.js'
import { Icon } from './ui.jsx'

const DAY = 86400000
const fmtDate = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function eventLabel(plan) {
  if (!plan.eventDate) return null
  const d = daysUntil(plan.eventDate)
  return d < 0 ? 'event passed' : d === 0 ? 'event today' : d === 1 ? 'event tomorrow' : `${d} days to go`
}

const pieceTitles = (plan, repertoire) => repertoire.filter((p) => plan.pieceIds.includes(p.id)).map((p) => p.title)

export default function Plans({ plans, setPlans, repertoire, setRepertoire, sessions, profile, onStart }) {
  const [editing, setEditing] = useState(null) // null, 'new', or a plan id

  if (editing) {
    const initial = plans.find((p) => p.id === editing) ?? null
    return (
      <PlanForm
        initial={initial}
        profile={profile}
        repertoire={repertoire}
        setRepertoire={setRepertoire}
        onCancel={() => setEditing(null)}
        onSave={(plan) => {
          setPlans(initial ? plans.map((p) => (p.id === plan.id ? plan : p)) : [...plans, plan])
          setEditing(null)
        }}
        onDelete={initial && (() => {
          if (!window.confirm(`Delete "${initial.name}"? Your logged sessions are kept.`)) return
          setPlans(plans.filter((p) => p.id !== initial.id))
          setEditing(null)
        })}
      />
    )
  }

  // Days practiced on each plan in the last 7 days.
  const weekAgo = Date.now() - 7 * DAY
  const daysOn = (id) => new Set(sessions.filter((s) => s.planId === id && s.date > weekAgo).map((s) => dayKey(s.date))).size

  return (
    <div>
      <p className="lede">Tell the app what you're working toward. Each day it builds a timed session from your pieces, moving from learning to polishing to performance as your event gets closer.</p>
      {plans.length === 0 && <p className="card empty">No plans yet. Make one for a concert, jury, audition, or just a daily routine.</p>}
      <ul className="plan-list">
        {plans.map((p) => {
          const titles = pieceTitles(p, repertoire)
          const n = daysOn(p.id)
          return (
            <li key={p.id} className="card plan-item">
              <div className="plan-info">
                <strong>{p.name}</strong>
                <span>{INSTRUMENTS[p.instrument]?.label} · {p.minutes} min a day · {titles.length ? titles.join(', ') : 'no pieces yet'}</span>
                <span>{p.eventDate ? `${fmtDate(p.eventDate)}, ${eventLabel(p)}` : 'No event date'} · practiced {n} of the last 7 days</span>
              </div>
              <div className="plan-buttons">
                <button onClick={() => setEditing(p.id)}>Edit</button>
                <button className="primary" onClick={() => onStart(p)}>Start</button>
              </div>
            </li>
          )
        })}
      </ul>
      <button className="primary with-icon" onClick={() => setEditing('new')}><Icon name="plus" />New plan</button>
    </div>
  )
}

function PlanForm({ initial, profile, repertoire, setRepertoire, onSave, onCancel, onDelete }) {
  const [f, setF] = useState(initial ?? {
    name: '', instrument: profile.instrument, level: profile.level, minutes: 30, pieceIds: [], eventDate: '',
  })
  const [newPiece, setNewPiece] = useState('')
  const set = (k, v) => setF({ ...f, [k]: v })
  const togglePiece = (id) => set('pieceIds', f.pieceIds.includes(id) ? f.pieceIds.filter((x) => x !== id) : [...f.pieceIds, id])

  function addPiece() {
    const title = newPiece.trim()
    if (!title) return
    const piece = { id: uid(), title, composer: '', status: 'learning', lastPracticed: null }
    setRepertoire([...repertoire, piece])
    set('pieceIds', [...f.pieceIds, piece.id])
    setNewPiece('')
  }

  function submit(e) {
    e.preventDefault()
    const name = f.name.trim() || (f.eventDate ? `Event on ${fmtDate(f.eventDate)}` : 'Daily practice')
    onSave({ ...f, id: f.id ?? uid(), name, eventDate: f.eventDate || null })
  }

  return (
    <form onSubmit={submit}>
      <h2>{initial ? 'Edit plan' : 'New plan'}</h2>

      <h3 className="group-label">Goal</h3>
      <div className="group">
        <label className="row">
          <span>Name</span>
          <input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Spring recital" />
        </label>
        <label className="row">
          <span>Event date</span>
          <input type="date" value={f.eventDate ?? ''} min={dayKey(Date.now())} onChange={(e) => set('eventDate', e.target.value)} />
        </label>
      </div>
      <p className="group-note">Optional. With a date, sessions shift from learning to polishing (4 weeks out) to performance (final week).</p>

      <h3 className="group-label">Daily practice</h3>
      <div className="group">
        <label className="row">
          <span>Instrument</span>
          <select value={f.instrument} onChange={(e) => set('instrument', e.target.value)}>
            {Object.entries(INSTRUMENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label className="row">
          <span>Level</span>
          <select value={f.level} onChange={(e) => set('level', e.target.value)}>
            {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label className="row stacked">
          <span>Time each day <b>{f.minutes} min</b></span>
          <input type="range" min="10" max="90" step="5" value={f.minutes} onChange={(e) => set('minutes', Number(e.target.value))} />
        </label>
      </div>

      <h3 className="group-label">Pieces</h3>
      <div className="group">
        {repertoire.map((p) => (
          <label key={p.id} className="row check">
            <span className="piece-name"><span><span className={'dot ' + p.status} />{p.title}</span>{p.composer && <small>{p.composer}</small>}</span>
            <input type="checkbox" checked={f.pieceIds.includes(p.id)} onChange={() => togglePiece(p.id)} />
            <span className="tick"><Icon name="check" /></span>
          </label>
        ))}
        <div className="row">
          <input className="add-piece" value={newPiece} onChange={(e) => setNewPiece(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addPiece())} placeholder="Add a new piece" aria-label="New piece title" />
          <button type="button" className="ghost" onClick={addPiece} disabled={!newPiece.trim()}>Add</button>
        </div>
      </div>
      <p className="group-note">The plan rotates through these, starting with whichever you practiced longest ago.</p>

      <div className="form-actions">
        <button className="primary wide" type="submit">{initial ? 'Save' : 'Create plan'}</button>
        <button type="button" className="wide" onClick={onCancel}>Cancel</button>
        {onDelete && <button type="button" className="ghost danger" onClick={onDelete}>Delete plan</button>}
      </div>
    </form>
  )
}

// Shown in a sheet when Practice is tapped and there is more than one plan.
export function PlanChooser({ plans, repertoire, onPick, onQuick }) {
  return (
    <div className="group chooser">
      {plans.map((p) => (
        <button key={p.id} className="row" onClick={() => onPick(p)}>
          <span className="choice">
            <strong>{p.name}</strong>
            <small>{[`${p.minutes} min`, pieceTitles(p, repertoire).join(', '), eventLabel(p)].filter(Boolean).join(' · ')}</small>
          </span>
          <Icon name="chevron" />
        </button>
      ))}
      <button className="row" onClick={onQuick}>
        <span className="choice"><strong>Quick session</strong><small>Build a one-off plan</small></span>
        <Icon name="chevron" />
      </button>
    </div>
  )
}
