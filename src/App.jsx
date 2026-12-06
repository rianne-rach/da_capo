import { useState } from 'react'
import Practice from './components/Practice.jsx'
import Repertoire from './components/Repertoire.jsx'
import Progress from './components/Progress.jsx'
import Plans from './components/Plans.jsx'
import { useStored, uid } from './storage.js'
import { sampleRepertoire, sampleSessions, sampleProfile, sampleWeeklyGoal, samplePlans } from './sampleData.js'
import './App.css'

const TABS = [
  { id: 'practice', label: 'Practice' },
  { id: 'repertoire', label: 'Repertoire' },
  { id: 'plans', label: 'Plans' },
  { id: 'progress', label: 'Progress' },
]

export default function App() {
  const [tab, setTab] = useState('practice')
  const [profile, setProfile] = useStored('profile', sampleProfile)
  const [repertoire, setRepertoire] = useStored('repertoire', sampleRepertoire)
  const [sessions, setSessions] = useStored('sessions', sampleSessions)
  const [weeklyGoal, setWeeklyGoal] = useStored('weeklyGoal', sampleWeeklyGoal)
  const [plans, setPlans] = useStored('plans', samplePlans)

  function logSession({ minutes, goal, instrument, pieceId }) {
    const date = Date.now()
    setSessions([...sessions, { id: uid(), date, minutes, goal, instrument }])
    if (pieceId) setRepertoire(repertoire.map((p) => (p.id === pieceId ? { ...p, lastPracticed: date } : p)))
  }

  function reset(sample) {
    setRepertoire(sample ? sampleRepertoire : [])
    setSessions(sample ? sampleSessions : [])
    setWeeklyGoal(sampleWeeklyGoal)
    setPlans(sample ? samplePlans : [])
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="11" cy="23" rx="6" ry="4.5" transform="rotate(-20 11 23)" /><rect x="15.5" y="4" width="2.4" height="19" /><path d="M17.9 4c4 1.5 7 4 7 9-1.5-3-4-4-7-4z" /></svg>
          <h1>Practice Room</h1>
        </div>
        <nav role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'tab on' : 'tab'} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </nav>
      </header>

      <main>
        {tab === 'practice' && <Practice profile={profile} setProfile={setProfile} repertoire={repertoire} sessions={sessions} plans={plans} onLog={logSession} />}
        {tab === 'repertoire' && <Repertoire repertoire={repertoire} setRepertoire={setRepertoire} />}
        {tab === 'plans' && <Plans plans={plans} setPlans={setPlans} sessions={sessions} />}
        {tab === 'progress' && <Progress sessions={sessions} weeklyGoal={weeklyGoal} setWeeklyGoal={setWeeklyGoal} onDelete={(id) => setSessions(sessions.filter((s) => s.id !== id))} />}
      </main>

      <footer>
        <span>Opens with sample data. Your entries are saved in this browser only.</span>
        <span>
          <button className="ghost" onClick={() => reset(true)}>Reset to sample data</button>
          <button className="ghost" onClick={() => reset(false)}>Clear all</button>
        </span>
      </footer>
    </div>
  )
}
