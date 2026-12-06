// Rule-based practice plan generator.
//
// ARCHITECTURE NOTE (for the project write-up):
// The rest of the app only calls `generatePlan(profile, context)` and gets back
// a plan object. That means this rule-based engine can later be swapped for a
// real AI model (for example a local model through Ollama) without changing the
// UI: write another function with the same input and output, and choose which
// one to call in `getRecommender()` below.

import { INSTRUMENTS, LEVELS, GOALS, REVIEW, PHASES, STATUS_PHASE } from './templates.js'

const DAY = 24 * 60 * 60 * 1000

// Split total minutes into segments. Short sessions drop the support block.
function allocate(total) {
  if (total <= 10) return { warmup: 2, focus: total - 4, support: 0, review: 2 }
  const warmup = Math.max(3, Math.round(total * 0.15))
  const review = Math.max(2, Math.round(total * 0.15))
  const support = Math.round(total * 0.2)
  return { warmup, focus: total - warmup - review - support, support, review }
}

// Pick the piece to name in the plan: prefer one that is still being learned
// and has gone the longest without practice.
function pickPiece(repertoire, wantReady) {
  const pool = repertoire.filter((p) => (wantReady ? p.status !== 'learning' : p.status !== 'ready'))
  const list = pool.length ? pool : repertoire
  if (!list.length) return null
  return [...list].sort((a, b) => (a.lastPracticed || 0) - (b.lastPracticed || 0))[0]
}

export function generatePlan(profile, context = {}) {
  const { instrument, level, goal, minutes } = profile
  const { repertoire = [], sessions = [] } = context
  const inst = INSTRUMENTS[instrument] || INSTRUMENTS.other
  const lvl = LEVELS[level] || LEVELS.intermediate
  const g = GOALS[goal] || GOALS.technique
  const reasons = []

  const piece = pickPiece(repertoire, goal === 'performance')
  const pieceName = piece ? `"${piece.title}"` : 'a piece you are working on'
  if (piece && (goal === 'repertoire' || goal === 'performance')) {
    reasons.push(`Named ${piece.title} because it has gone the longest without practice.`)
  }

  // Rule: if the student hasn't touched technique in 3+ days, use the support
  // block for technique instead of the goal's usual support activity.
  const now = Date.now()
  const lastTechnique = sessions.filter((s) => s.goal === 'technique').map((s) => s.date).sort().pop()
  const skippedTechnique = goal !== 'technique' && (!lastTechnique || now - lastTechnique > 3 * DAY)
  const split = allocate(minutes)
  let supportText = g.support
  let supportTitle = `${g.label}: support`
  if (skippedTechnique && sessions.length > 0 && split.support) {
    supportText = GOALS.technique.support
    supportTitle = 'Technique check-in'
    reasons.push('Added a technique block because you have not practiced technique in over 3 days.')
  }

  reasons.unshift(
    `${minutes} minutes split as warm-up ${split.warmup}, focus ${split.focus}${split.support ? `, support ${split.support}` : ''}, review ${split.review}.`,
    `Tempo advice set for the ${lvl.label.toLowerCase()} level.`,
  )
  if (!split.support) reasons.push('Short session, so the support block was dropped to protect focus time.')

  const fill = (t) => t.replace('{tempo}', lvl.tempo).replace('{piece}', pieceName)
  const segments = [
    { kind: 'warmup', title: 'Warm-up', minutes: split.warmup, text: inst.warmup },
    { kind: 'focus', title: g.label, minutes: split.focus, text: fill(g.focus) },
    split.support && { kind: 'support', title: supportTitle, minutes: split.support, text: fill(supportText) },
    { kind: 'review', title: 'Review', minutes: split.review, text: REVIEW },
  ].filter(Boolean)

  return {
    title: `${minutes}-minute ${inst.label.toLowerCase()} session`,
    goal,
    instrument,
    pieceIds: piece ? [piece.id] : [],
    segments,
    reasons,
    source: 'rules',
  }
}

// Whole days from today until an event date ('YYYY-MM-DD'), in local time.
export function daysUntil(dateKey, now = Date.now()) {
  const [y, m, d] = dateKey.split('-').map(Number)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(y, m - 1, d) - today) / DAY)
}

// Today's session for a long-term plan. Same output shape as generatePlan, so
// the session timer runs both the same way.
export function generateDailyPlan(plan, context = {}) {
  const { repertoire = [], now = Date.now() } = context
  const inst = INSTRUMENTS[plan.instrument] || INSTRUMENTS.other
  const lvl = LEVELS[plan.level] || LEVELS.intermediate
  const minutes = plan.minutes
  const split = allocate(minutes)
  const reasons = [
    `${minutes} minutes split as warm-up ${split.warmup}, pieces ${split.focus}${split.support ? `, support ${split.support}` : ''}, review ${split.review}.`,
  ]

  // Rotate through the plan's pieces: the ones practiced longest ago come first.
  const pieces = repertoire
    .filter((p) => plan.pieceIds.includes(p.id))
    .sort((a, b) => (a.lastPracticed || 0) - (b.lastPracticed || 0))
  const todays = pieces.length >= 2 && split.focus >= 12 ? pieces.slice(0, 2) : pieces.slice(0, 1)

  // With an event coming up, the calendar sets the minimum stage for every
  // piece; a piece that is already further along keeps its own stage.
  const days = plan.eventDate ? daysUntil(plan.eventDate, now) : null
  const eventPhase = days == null || days < 0 ? null : days <= 7 ? 'performance' : days <= 28 ? 'polishing' : 'learning'
  if (eventPhase) {
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
    reasons.push(`Your event is ${when}, so pieces are at least at the ${PHASES[eventPhase].label.toLowerCase()} stage (learning until 4 weeks out, polishing until 1 week out, then performance).`)
  } else if (days != null && days < 0) {
    reasons.push('Your event date has passed, so each piece is worked according to its repertoire status. Edit the plan to set a new date.')
  } else {
    reasons.push('No event date, so each piece is worked according to its repertoire status.')
  }
  const ORDER = ['learning', 'polishing', 'performance']
  const phaseOf = (piece) => {
    const own = STATUS_PHASE[piece.status] ?? 'learning'
    return eventPhase && ORDER.indexOf(eventPhase) > ORDER.indexOf(own) ? eventPhase : own
  }
  const fill = (t, piece) => t.replace('{tempo}', lvl.tempo).replace('{piece}', piece ? `"${piece.title}"` : 'your piece')

  const segments = [{ kind: 'warmup', title: 'Warm-up', minutes: split.warmup, text: inst.warmup }]
  if (todays.length) {
    const first = todays.length === 2 ? Math.round(split.focus * 0.6) : split.focus
    todays.forEach((piece, i) => segments.push({
      kind: 'focus',
      title: piece.title,
      minutes: i === 0 ? first : split.focus - first,
      text: fill(PHASES[phaseOf(piece)].focus, piece),
    }))
    reasons.push(`Picked ${todays.map((p) => p.title).join(' and ')} because ${todays.length > 1 ? 'they have' : 'it has'} gone the longest without practice.`)
  } else {
    segments.push({ kind: 'focus', title: 'Technique', minutes: split.focus, text: fill(GOALS.technique.focus) })
    reasons.push('This plan has no pieces yet, so the main block is technique. Add pieces to the plan to work on repertoire.')
  }

  if (split.support) {
    const phase = eventPhase ?? (todays[0] ? phaseOf(todays[0]) : 'learning')
    const light = days != null && days >= 0 && days <= 1
    segments.push({
      kind: 'support',
      title: light ? 'Keep it light' : `${PHASES[phase].label}: support`,
      minutes: split.support,
      text: light ? 'No drilling today. Play slowly and calmly so you go in fresh.' : fill(PHASES[phase].support, todays[0]),
    })
    if (light) reasons.push('The event is a day away or less, so the support block is kept light.')
  } else {
    reasons.push('Short session, so the support block was dropped to protect piece time.')
  }
  segments.push({ kind: 'review', title: 'Review', minutes: split.review, text: REVIEW })
  reasons.push(`Tempo advice set for the ${lvl.label.toLowerCase()} level.`)

  return {
    title: `${minutes}-minute ${inst.label.toLowerCase()} session`,
    planName: plan.name,
    planId: plan.id,
    goal: eventPhase === 'performance' ? 'performance' : todays.length ? 'repertoire' : 'technique',
    instrument: plan.instrument,
    pieceIds: todays.map((p) => p.id),
    segments,
    reasons,
    source: 'rules',
  }
}

// Swap point for a future AI recommender.
export function getRecommender() {
  return generatePlan
}
