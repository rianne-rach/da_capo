// Sample data so the app doesn't open empty. "Reset to sample data" in
// Settings restores it; "Clear all data" empties everything.
import { dayKey } from './storage.js'

const DAY = 24 * 60 * 60 * 1000
const now = Date.now()

export const sampleRepertoire = [
  { id: 'p1', title: 'Clair de lune', composer: 'Debussy', status: 'learning', lastPracticed: now - 4 * DAY },
  { id: 'p2', title: 'Prelude in C major, BWV 846', composer: 'J. S. Bach', status: 'polishing', lastPracticed: now - 1 * DAY },
  { id: 'p3', title: 'Gymnopédie No. 1', composer: 'Satie', status: 'ready', lastPracticed: now - 6 * DAY },
]

const s = (daysAgo, minutes, goal, planId) => ({ id: 'seed' + daysAgo + goal, date: now - daysAgo * DAY, minutes, goal, instrument: 'piano', ...(planId && { planId }) })
export const sampleSessions = [
  s(6, 25, 'technique'), s(5, 20, 'repertoire', 'plan1'), s(4, 30, 'sightreading'),
  s(2, 15, 'repertoire', 'plan1'), s(1, 35, 'repertoire', 'plan1'), s(1, 10, 'ear'),
]

export const sampleProfile = { instrument: 'piano', level: 'intermediate', goal: 'sightreading', minutes: 20 }
export const sampleWeeklyGoal = 150

export const samplePlans = [{
  id: 'plan1',
  name: 'Spring recital',
  instrument: 'piano',
  level: 'intermediate',
  minutes: 30,
  pieceIds: ['p1', 'p2'],
  eventDate: dayKey(now + 45 * DAY),
}]
