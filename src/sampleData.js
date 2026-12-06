// Sample data so the app doesn't open empty. "Reset to sample data" in the
// footer restores it; "Clear all" empties everything.
import { dayKey } from './storage.js'

const DAY = 24 * 60 * 60 * 1000
const now = Date.now()

export const sampleRepertoire = [
  { id: 'p1', title: 'Clair de lune', composer: 'Debussy', status: 'learning', lastPracticed: now - 4 * DAY },
  { id: 'p2', title: 'Prelude in C major, BWV 846', composer: 'J. S. Bach', status: 'polishing', lastPracticed: now - 1 * DAY },
  { id: 'p3', title: 'Gymnopédie No. 1', composer: 'Satie', status: 'ready', lastPracticed: now - 6 * DAY },
]

const s = (daysAgo, minutes, goal) => ({ id: 'seed' + daysAgo + goal, date: now - daysAgo * DAY, minutes, goal, instrument: 'piano' })
export const sampleSessions = [
  s(6, 25, 'technique'), s(5, 20, 'repertoire'), s(4, 30, 'sightreading'),
  s(2, 15, 'repertoire'), s(1, 35, 'performance'), s(1, 10, 'ear'),
]

export const sampleProfile = { instrument: 'piano', level: 'intermediate', goal: 'sightreading', minutes: 20 }
export const sampleWeeklyGoal = 150

// The sample schedule lines up with the sample sessions above, so the demo
// plan opens on track with today's session still to do.
const schedule = Array(7).fill(null)
const plan = (daysAgo, minutes, goal) => { schedule[new Date(now - daysAgo * DAY).getDay()] = { minutes, goal } }
plan(6, 25, 'technique'); plan(5, 20, 'repertoire'); plan(4, 25, 'sightreading')
plan(2, 15, 'repertoire'); plan(1, 30, 'performance'); plan(0, 20, 'technique')

export const samplePlans = [{
  id: 'plan1',
  name: 'Spring jury prep',
  start: dayKey(now - 6 * DAY),
  weeks: 8,
  schedule, // indexed like Date.getDay(): Sunday first
  milestones: [
    { id: 'm1', text: 'Clair de lune memorized', due: dayKey(now + 14 * DAY), done: false },
    { id: 'm2', text: 'Bach prelude at full tempo', due: dayKey(now + 28 * DAY), done: false },
    { id: 'm3', text: 'Mock jury for a friend', due: dayKey(now + 49 * DAY), done: false },
  ],
}]
