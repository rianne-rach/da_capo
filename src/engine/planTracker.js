// Long-term plan tracking.
//
// A plan is { id, name, start: 'YYYY-MM-DD', weeks, schedule, milestones }.
// `schedule` has 7 entries indexed like Date.getDay() (0 = Sunday); each is
// null (rest day) or { minutes, goal }. Progress is never stored: it is worked
// out from the logged sessions every time, so anything logged on the Practice
// tab counts automatically.

import { dayKey } from '../storage.js'
import { GOALS } from './templates.js'

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first

// 'YYYY-MM-DD' as a local date (new Date('YYYY-MM-DD') would be UTC).
export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(key, n) {
  const d = parseDay(key)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

export const fmtDay = (key, opts = { month: 'short', day: 'numeric' }) => parseDay(key).toLocaleDateString(undefined, opts)

// Every day of the plan with its target, what was logged, and a status:
// done, partial, missed, today, upcoming, rest, or bonus (practiced on a rest day).
export function planDays(plan, sessions, today) {
  const logged = {}
  for (const s of sessions) {
    const k = dayKey(s.date)
    logged[k] = (logged[k] || 0) + s.minutes
  }
  return Array.from({ length: plan.weeks * 7 }, (_, i) => {
    const key = addDays(plan.start, i)
    const target = plan.schedule[parseDay(key).getDay()]
    const minutes = logged[key] || 0
    let status
    if (!target) status = minutes ? 'bonus' : 'rest'
    else if (minutes >= target.minutes) status = 'done'
    else if (key === today) status = 'today'
    else if (key > today) status = 'upcoming'
    else status = minutes ? 'partial' : 'missed'
    return { key, target, minutes, status }
  })
}

export function summarize(plan, sessions, now = Date.now()) {
  const today = dayKey(now)
  const days = planDays(plan, sessions, today)
  const end = days[days.length - 1].key
  const phase = today < plan.start ? 'upcoming' : today > end ? 'finished' : 'active'

  // Scheduled days that count so far: everything before today, plus today once it's done.
  const due = days.filter((d) => d.target && (d.key < today || d.status === 'done'))
  const hit = due.filter((d) => d.status === 'done').length
  const rate = due.length ? hit / due.length : null
  let streak = 0
  for (let i = due.length - 1; i >= 0 && due[i].status === 'done'; i--) streak++

  const idx = days.findIndex((d) => d.key === today)
  const weekNo = idx >= 0 ? Math.floor(idx / 7) : null
  const week = weekNo == null ? [] : days.slice(weekNo * 7, weekNo * 7 + 7).filter((d) => d.target)

  let standing = phase
  if (phase === 'active') standing = due.length < 3 ? 'new' : rate >= 0.85 ? 'on-track' : rate >= 0.6 ? 'slipping' : 'behind'

  return {
    days, end, today, phase, standing, rate, streak, weekNo,
    weekHit: week.filter((d) => d.status === 'done').length,
    weekTarget: week.length,
    weekLeft: week.filter((d) => d.status === 'today' || d.status === 'upcoming').length,
    todayDay: idx >= 0 ? days[idx] : null,
    lastPast: due.filter((d) => d.key < today).pop() ?? null,
    minutes: days.reduce((a, d) => a + d.minutes, 0),
    targetMinutes: days.reduce((a, d) => a + (d.target?.minutes || 0), 0),
    overdue: plan.milestones.filter((m) => !m.done && m.due && m.due < today),
  }
}

const goalName = (goal) => (GOALS[goal]?.label ?? goal).toLowerCase()
const weekday = (key) => fmtDay(key, { weekday: 'long' })

// Accountability notes shown on the plan. Each is { tone: good | warn | info, text }.
export function nudges(plan, s) {
  const pct = s.rate == null ? null : Math.round(s.rate * 100)
  if (s.phase === 'upcoming') return [{ tone: 'info', text: `Starts ${weekday(plan.start)}, ${fmtDay(plan.start)}.` }]
  if (s.phase === 'finished') {
    return [{ tone: 'info', text: `Plan finished. You kept ${pct ?? 0}% of scheduled sessions and logged ${s.minutes} minutes.` }]
  }

  const out = []
  const t = s.todayDay
  if (t?.status === 'today') {
    out.push({ tone: 'warn', text: t.minutes
      ? `Today: ${t.minutes} of ${t.target.minutes} min logged, ${t.target.minutes - t.minutes} to go.`
      : `Today: ${t.target.minutes} min of ${goalName(t.target.goal)}. Not started yet.` })
  }
  if (t?.status === 'done') out.push({ tone: 'good', text: "Today's session is done." })

  const last = s.lastPast
  if (last && (last.status === 'missed' || last.status === 'partial') && t?.status !== 'done') {
    out.push({ tone: 'warn', text: `You ${last.status === 'missed' ? 'missed' : 'fell short on'} ${weekday(last.key)}'s session. Missing once is normal; don't let it turn into twice.` })
  }

  if (s.weekTarget) {
    const need = s.weekTarget - s.weekHit
    if (need === 0) out.push({ tone: 'good', text: `Every session in week ${s.weekNo + 1} is done.` })
    else if (s.weekLeft < need) out.push({ tone: 'warn', text: `${s.weekHit} of ${s.weekTarget} sessions done this week, and only ${s.weekLeft} scheduled day${s.weekLeft === 1 ? '' : 's'} left. Add an extra day to make up the time.` })
    else out.push({ tone: 'info', text: `${s.weekHit} of ${s.weekTarget} sessions done this week, ${need} to go.` })
  }

  for (const m of s.overdue) out.push({ tone: 'warn', text: `"${m.text}" was due ${fmtDay(m.due)}. Finish it or set a new date.` })

  if (s.standing === 'behind') {
    out.push({ tone: 'warn', text: `You've kept ${pct}% of scheduled sessions. If the schedule is too much, edit it: a smaller plan you follow beats a big one you don't.` })
  }
  if (s.streak >= 5) out.push({ tone: 'good', text: `${s.streak} scheduled sessions in a row. Keep it going.` })
  return out
}

// Plans that have a session scheduled today, for the Practice tab.
export function scheduledToday(plans, sessions) {
  return plans
    .map((plan) => ({ plan, s: summarize(plan, sessions) }))
    .filter(({ s }) => s.phase === 'active' && s.todayDay?.target)
}
