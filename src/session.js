import { useEffect, useRef, useState } from 'react'
import { chime } from './sfx.js'

// The running practice session. It lives in App (not in a page) so the timer
// keeps going while you open other pages from the menu. When a segment's time
// runs out it chimes, vibrates (on phones that can) and shows what's next.
export function useSession(onLog, { alerts = true } = {}) {
  const [plan, setPlan] = useState(null)
  const [idx, setIdx] = useState(0)
  const [left, setLeft] = useState(0)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [done, setDone] = useState(false)
  const [cue, setCue] = useState(null) // { text, final, at }
  const tick = useRef(null)
  const alertsOn = useRef(alerts)
  useEffect(() => { alertsOn.current = alerts }, [alerts])

  function alert(text, final) {
    if (alertsOn.current) {
      chime(final)
      try { navigator.vibrate?.(final ? [300, 120, 300, 120, 500] : [250, 120, 250]) } catch { /* not supported */ }
    }
    setCue({ text, final, at: Date.now() })
  }

  function start(p) {
    setPlan(p)
    setIdx(0)
    setLeft(p.segments[0].minutes * 60)
    setElapsed(0)
    setRunning(false)
    setDone(false)
    setCue(null)
  }

  // One-second countdown while running; moves to the next segment at zero.
  useEffect(() => {
    if (!running) return
    tick.current = setInterval(() => {
      setElapsed((x) => x + 1)
      setLeft((x) => x - 1)
    }, 1000)
    return () => clearInterval(tick.current)
  }, [running])

  // Time's up on this segment: alert, then move on (or stop at the end).
  useEffect(() => {
    if (!plan || left > 0 || !running) return
    const upcoming = plan.segments[idx + 1]
    alert(upcoming ? `Time's up. Next: ${upcoming.title}` : 'Session complete. Finish & log when you are ready.', !upcoming)
    next()
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    if (idx + 1 < plan.segments.length) {
      setIdx(idx + 1)
      setLeft(plan.segments[idx + 1].minutes * 60)
    } else {
      setRunning(false)
      setLeft(0)
    }
  }

  function finish() {
    setRunning(false)
    onLog({ minutes: Math.max(1, Math.round(elapsed / 60)), goal: plan.goal, instrument: plan.instrument, pieceIds: plan.pieceIds, planId: plan.planId })
    setDone(true)
  }

  return {
    plan, idx, left, running, elapsed, done, cue,
    dismissCue: () => setCue(null),
    start, next, finish,
    toggle: () => setRunning(!running),
    end: () => { setRunning(false); setPlan(null) },
  }
}
