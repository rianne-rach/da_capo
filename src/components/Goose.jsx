import { useEffect, useRef, useState } from 'react'

// The home-screen goose. He wanders, pecks, honks, and now and then dives into
// a puddle and pops up out of another one. Drag him anywhere; tap him to honk.
// Movement runs in a requestAnimationFrame loop that writes the transform
// directly, so React only re-renders when his mood (mode) changes.

const SIZE = 96
const SPEED = 55 // px per second
const rand = (a, b) => a + Math.random() * (b - a)

let honkCtx = null
// Two nasal "HONK"s: sawtooth + square through a bandpass, pitch bending down.
function honkSound() {
  try {
    honkCtx ??= new (window.AudioContext || window.webkitAudioContext)()
    honkCtx.resume()
    const ctx = honkCtx
    for (const delay of [0, 0.24]) {
      const t = ctx.currentTime + delay
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1100
      bp.Q.value = 1.3
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)
      bp.connect(gain).connect(ctx.destination)
      for (const [type, mult] of [['sawtooth', 1], ['square', 1.012]]) {
        const osc = ctx.createOscillator()
        osc.type = type
        osc.frequency.setValueAtTime(430 * mult, t)
        osc.frequency.linearRampToValueAtTime(560 * mult, t + 0.04)
        osc.frequency.exponentialRampToValueAtTime(320 * mult, t + 0.18)
        osc.connect(bp)
        osc.start(t)
        osc.stop(t + 0.2)
      }
    }
  } catch { /* no audio available: he honks silently */ }
}

function bounds() {
  const top = (document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60) + 40
  return { minX: 8, maxX: window.innerWidth - SIZE - 8, minY: top, maxY: window.innerHeight - SIZE - 16 }
}
const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export default function Goose() {
  const el = useRef(null)
  const st = useRef({ x: 0, y: 0, tx: 0, ty: 0, dir: 1, mode: 'walk', drag: null })
  const timers = useRef([])
  const [mode, setModeState] = useState('walk')
  const [puddles, setPuddles] = useState([])

  useEffect(() => {
    const s = st.current
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const later = (ms, fn) => timers.current.push(setTimeout(fn, ms))
    const setMode = (m) => { s.mode = m; setModeState(m) }
    const place = () => {
      if (!el.current) return
      el.current.style.transform = `translate(${s.x}px, ${s.y}px)`
      el.current.dataset.dir = s.dir
    }

    function walk() {
      if (still) return setMode('idle')
      const b = bounds()
      s.tx = rand(b.minX, b.maxX)
      s.ty = rand(b.minY, b.maxY)
      setMode('walk')
    }

    function honk(withSound) {
      setMode('honk')
      if (withSound) honkSound()
      later(1200, walk)
    }

    function addPuddle(x, y) {
      const id = Math.random()
      setPuddles((p) => [...p, { id, x, y, closing: false }])
      return id
    }
    const closePuddle = (id) => {
      setPuddles((p) => p.map((q) => (q.id === id ? { ...q, closing: true } : q)))
      later(600, () => setPuddles((p) => p.filter((q) => q.id !== id)))
    }

    function puddleTrip() {
      const first = addPuddle(s.x + SIZE / 2, s.y + SIZE - 8)
      later(450, () => setMode('sink'))
      later(1350, () => { setMode('hidden'); closePuddle(first) })
      later(2100, () => {
        const b = bounds()
        s.x = rand(b.minX, b.maxX)
        s.y = rand(b.minY + 40, b.maxY)
        place()
        const second = addPuddle(s.x + SIZE / 2, s.y + SIZE - 8)
        later(450, () => setMode('emerge'))
        later(1400, () => { closePuddle(second); honk(false) })
      })
    }

    // When he reaches where he was going, pick what to do next.
    function decide() {
      const r = Math.random()
      if (r < 0.35) { setMode('idle'); later(rand(1500, 3200), walk) }
      else if (r < 0.55) { setMode('peck'); later(1500, walk) }
      else if (r < 0.78) honk(false)
      else puddleTrip()
    }
    s.decide = decide
    s.honk = honk
    s.walk = walk
    s.setMode = setMode
    s.place = place
    s.clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = [] }

    // Waddle in from the left edge.
    const b = bounds()
    s.y = rand(b.minY + (b.maxY - b.minY) * 0.4, b.maxY)
    s.x = still ? b.minX + 20 : -SIZE
    walk()
    place()

    let raf
    let last = performance.now()
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (s.mode === 'walk') {
        const dx = s.tx - s.x
        const dy = s.ty - s.y
        const dist = Math.hypot(dx, dy)
        if (dist < 2) decide()
        else {
          const step = Math.min(dist, SPEED * dt)
          s.x += (dx / dist) * step
          s.y += (dy / dist) * step
          if (Math.abs(dx) > 1) s.dir = dx > 0 ? 1 : -1
          place()
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); s.clearTimers() }
  }, [])

  // Dragging: a press that doesn't move is a tap (honk); otherwise pick him up.
  function down(e) {
    const s = st.current
    if (['sink', 'hidden', 'emerge'].includes(s.mode)) return
    e.preventDefault()
    try { el.current.setPointerCapture(e.pointerId) } catch { /* synthetic or already-released pointer */ }
    s.drag = { ox: e.clientX - s.x, oy: e.clientY - s.y, sx: e.clientX, sy: e.clientY, moved: false }
  }
  function move(e) {
    const s = st.current
    const d = s.drag
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) {
      d.moved = true
      s.clearTimers()
      s.setMode('held')
    }
    if (d.moved) {
      s.x = clampTo(e.clientX - d.ox, -20, window.innerWidth - SIZE + 20)
      s.y = clampTo(e.clientY - d.oy, 40, window.innerHeight - SIZE)
      s.place()
    }
  }
  function up() {
    const s = st.current
    const d = s.drag
    s.drag = null
    if (!d) return
    s.clearTimers()
    if (!d.moved) return s.honk(true)
    // Put down: a moment to recover his dignity, then an indignant honk.
    s.setMode('idle')
    timers.current.push(setTimeout(() => s.honk(false), 500))
  }

  return (
    <>
      {puddles.map((p) => (
        <div key={p.id} className={'puddle' + (p.closing ? ' closing' : '')} style={{ left: p.x, top: p.y }} aria-hidden="true" />
      ))}
      <div
        ref={el}
        className={'goose ' + mode}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label="A goose. Drag him around or tap him to honk."
      >
        {mode === 'honk' && <span className="honk-bubble">HONK!</span>}
        <div className="goose-clip">
          <div className="goose-flip">
            <svg viewBox="0 0 100 100" className="goose-svg" aria-hidden="true">
              <ellipse className="g-shadow" cx="48" cy="94" rx="24" ry="4" />
              <g className="g-leg g-leg-back"><path d="M44 74 L42 91" /><path className="g-foot" d="M42 90 L35 93.5 L48 93.5 Z" /></g>
              <g className="g-leg g-leg-front"><path d="M55 74 L57 91" /><path className="g-foot" d="M57 90 L51 93.5 L63 93.5 Z" /></g>
              <g className="g-body">
                <path d="M15 49 C21 52 26 54 31 54 C43 46 62 48 70 58 C77 67 70 79 52 80 C33 81 22 72 20 62 C18 58 13 54 15 49 Z" />
                <path className="g-wing" d="M31 58 C41 52 56 54 63 62 C55 71 40 71 31 64 Z" />
              </g>
              <g className="g-neckwrap">
                <path className="g-neck-line" d="M64 60 C66 49 68 39 70 30" />
                <path className="g-neck" d="M64 60 C66 49 68 39 70 30" />
                <g className="g-head">
                  <circle cx="71" cy="26" r="8.5" />
                  <path className="g-beak g-beak-top" d="M78 22 L92 25 L78.5 27.5 Z" />
                  <path className="g-beak g-beak-bottom" d="M78.5 27.5 L90 27.5 L78 31 Z" />
                  <circle className="g-eye" cx="73.5" cy="23.5" r="1.7" />
                </g>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </>
  )
}
