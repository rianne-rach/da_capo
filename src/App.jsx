import { useCallback, useEffect, useState } from 'react'
import Home from './components/Home.jsx'
import Session from './components/Session.jsx'
import QuickSession from './components/QuickSession.jsx'
import Plans, { PlanChooser } from './components/Plans.jsx'
import Repertoire from './components/Repertoire.jsx'
import Progress from './components/Progress.jsx'
import Settings, { DEFAULT_SETTINGS, useApplySettings } from './components/Settings.jsx'
import Metronome from './components/Metronome.jsx'
import { Drawer, Icon, Sheet } from './components/ui.jsx'
import { generateDailyPlan } from './engine/recommend.js'
import { useMetronome } from './metronome.js'
import { useSession } from './session.js'
import { setSoundEffects } from './sfx.js'
import { useStored, uid } from './storage.js'
import { sampleRepertoire, sampleSessions, sampleProfile, sampleWeeklyGoal, samplePlans } from './sampleData.js'
import './App.css'

const PAGES = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'quick', label: 'Quick session', icon: 'bolt' },
  { id: 'plans', label: 'My plans', icon: 'calendar' },
  { id: 'repertoire', label: 'Repertoire', icon: 'notes' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'metronome', label: 'Metronome', icon: 'metronome' },
  { id: 'settings', label: 'Settings', icon: 'sliders' },
]

export default function App() {
  const [page, setPage] = useState('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const [sheet, setSheet] = useState(null) // 'metronome' | 'choose' | null
  const [profile, setProfile] = useStored('profile', sampleProfile)
  const [repertoire, setRepertoire] = useStored('repertoire', sampleRepertoire)
  const [sessions, setSessions] = useStored('sessions', sampleSessions)
  const [weeklyGoal, setWeeklyGoal] = useStored('weeklyGoal', sampleWeeklyGoal)
  const [plans, setPlans] = useStored('practicePlans', samplePlans)
  const [settings, setSettings] = useStored('settings', DEFAULT_SETTINGS)
  useApplySettings(settings)
  useEffect(() => setSoundEffects(settings.sounds !== false), [settings.sounds])
  const metronome = useMetronome()
  const session = useSession(({ minutes, goal, instrument, pieceIds = [], planId }) => {
    const date = Date.now()
    setSessions((prev) => [...prev, { id: uid(), date, minutes, goal, instrument, ...(planId && { planId }) }])
    if (pieceIds.length) setRepertoire((prev) => prev.map((p) => (pieceIds.includes(p.id) ? { ...p, lastPracticed: date } : p)))
  }, { alerts: settings.chime !== false })
  const closeSheet = useCallback(() => setSheet(null), [])

  function go(id) {
    setMenuOpen(false)
    if (id === 'metronome') setSheet('metronome')
    else setPage(id)
  }

  function start(plan) {
    session.start(plan)
    setSheet(null)
    setPage('home')
  }
  const startPlan = (plan) => start(generateDailyPlan(plan, { repertoire }))

  // Home's Practice button: ask which plan only when there's more than one.
  function practice() {
    if (!plans.length) setPage('quick')
    else if (plans.length === 1) startPlan(plans[0])
    else setSheet('choose')
  }

  function reset(sample) {
    session.end()
    setRepertoire(sample ? sampleRepertoire : [])
    setSessions(sample ? sampleSessions : [])
    setPlans(sample ? samplePlans : [])
    setWeeklyGoal(sampleWeeklyGoal)
  }

  const current = PAGES.find((p) => p.id === page)
  const items = PAGES.map((p) => (p.id === 'home' && session.plan ? { ...p, badge: 'In session' } : p))

  return (
    <div className="app">
      <header className="top">
        <button className="icon-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}><Icon name="menu" /></button>
        <button className="brand" onClick={() => go('home')}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="11" cy="23" rx="6" ry="4.5" transform="rotate(-20 11 23)" /><rect x="15.5" y="4" width="2.4" height="19" /><path d="M17.9 4c4 1.5 7 4 7 9-1.5-3-4-4-7-4z" /></svg>
          Practice Room
        </button>
        <button className={'icon-btn' + (metronome.running ? ' ticking' : '')} onClick={() => setSheet('metronome')} aria-label={metronome.running ? 'Metronome (playing)' : 'Metronome'}><Icon name="metronome" /></button>
      </header>

      <main>
        {page !== 'home' && <h1 className="page-title">{current.label}</h1>}
        {page === 'home' && (session.plan ? <Session session={session} /> : <Home plans={plans} settings={settings} onPractice={practice} />)}
        {page === 'quick' && <QuickSession profile={profile} setProfile={setProfile} repertoire={repertoire} sessions={sessions} onStart={start} />}
        {page === 'plans' && <Plans plans={plans} setPlans={setPlans} repertoire={repertoire} setRepertoire={setRepertoire} sessions={sessions} profile={profile} onStart={startPlan} />}
        {page === 'repertoire' && <Repertoire repertoire={repertoire} setRepertoire={setRepertoire} />}
        {page === 'progress' && <Progress sessions={sessions} weeklyGoal={weeklyGoal} setWeeklyGoal={setWeeklyGoal} onDelete={(id) => setSessions(sessions.filter((s) => s.id !== id))} />}
        {page === 'settings' && <Settings settings={settings} setSettings={setSettings} onReset={reset} />}
      </main>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} items={items} current={page} onPick={go} />
      <Sheet open={sheet === 'metronome'} onClose={closeSheet} title="Metronome">
        <Metronome {...metronome} />
      </Sheet>
      <Sheet open={sheet === 'choose'} onClose={closeSheet} title="Which plan?">
        <PlanChooser plans={plans} repertoire={repertoire} onPick={startPlan} onQuick={() => { setSheet(null); setPage('quick') }} />
      </Sheet>
    </div>
  )
}
