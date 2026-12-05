// Rule-based practice plan generator.
//
// ARCHITECTURE NOTE (for the project write-up):
// The rest of the app only calls `generatePlan(profile, context)` and gets back
// a plan object. That means this rule-based engine can later be swapped for a
// real AI model (for example a local model through Ollama) without changing the
// UI: write another function with the same input and output, and choose which
// one to call in `getRecommender()` below.

import { INSTRUMENTS, LEVELS, GOALS, REVIEW } from './templates.js'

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
    { title: 'Warm-up', minutes: split.warmup, text: inst.warmup },
    { title: g.label, minutes: split.focus, text: fill(g.focus) },
    split.support && { title: supportTitle, minutes: split.support, text: fill(supportText) },
    { title: 'Review', minutes: split.review, text: REVIEW },
  ].filter(Boolean)

  return {
    title: `${minutes}-minute ${inst.label.toLowerCase()} session`,
    goal,
    instrument,
    pieceId: piece?.id ?? null,
    segments,
    reasons,
    source: 'rules',
  }
}

// Swap point for a future AI recommender.
export function getRecommender() {
  return generatePlan
}
