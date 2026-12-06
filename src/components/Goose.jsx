import { useEffect, useId, useRef, useState } from 'react'
import { scene } from '../scene.js'
import { gooseSound } from '../sfx.js'

// The home-screen goose: a chubby, hand-drawn blue goose who walks, swims,
// pecks, stretches up to honk, and dives into puddles. Tap him for a
// questioning look; pick him up and he flaps and squawks.
//
// Motion is driven by springs: each part of his pose (body tilt, neck
// stretch, wings, beak...) eases toward a target every frame, so moves
// blend into each other instead of snapping. The loop writes SVG transforms
// directly; React only re-renders when his face or mode changes.

const SIZE = 110
const K = SIZE / 120 // px per SVG unit
const FEET = 111 // ground line in SVG units
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const lerp = (a, b, t) => a + (b - a) * t
const IDLE_FACES = ['neutral', 'happy', 'sleepy', 'smug', 'curious', 'neutral', 'happy']

const NECK_BASE = [80, 72]
const HEAD_REST = [90, 42]
const HEAD_UP = [100, 13]
const HEAD_PECK = [106, 99]

// Spring stiffness/damping per pose part: neck and tilt overshoot a little.
const SPRINGS = { tilt: [140, 13], lift: [180, 16], neck: [110, 11], peck: [260, 20], headTilt: [120, 12], wing: [220, 18], beak: [400, 24], swim: [40, 12], squash: [260, 14] }
const REST = { tilt: 0, lift: 0, neck: 0, peck: 0, headTilt: 0, wing: 0, beak: 0, swim: 0, squash: 1 }

function bounds() {
  const top = (document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60) + 30
  return { minX: 4, maxX: window.innerWidth - SIZE - 4, minY: top, maxY: window.innerHeight - SIZE - 10 }
}

export default function Goose({ hat, sound = true }) {
  const id = useId().replace(/:/g, '')
  const root = useRef(null)
  const parts = useRef({})
  const turb = useRef(null)
  const st = useRef(null)
  const timers = useRef([])
  const soundOn = useRef(sound)
  const [face, setFace] = useState('happy')
  const [mode, setModeState] = useState('walk')
  const [puddles, setPuddles] = useState([])
  const [splashes, setSplashes] = useState([])

  useEffect(() => { soundOn.current = sound }, [sound])

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const s = (st.current = {
      x: 0, y: 0, tx: 0, ty: 0, dir: 1, speed: 0, maxSpeed: 60, phase: 0, mode: 'walk',
      pose: { ...REST, v: {} }, target: { ...REST }, drag: null, swimUntil: 0, flapping: false,
    })
    const later = (ms, fn) => timers.current.push(setTimeout(fn, ms))
    const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = [] }
    const setMode = (m) => { s.mode = m; setModeState(m) }
    const say = (kind, opts) => soundOn.current && gooseSound(kind, opts)
    const aim = (patch) => Object.assign(s.target, patch)
    const kick = (key, v) => { s.pose.v[key] = (s.pose.v[key] ?? 0) + v }
    const feet = () => ({ x: s.x + 60 * K, y: s.y + FEET * K })

    function splash(x, y, n = 9) {
      const sid = Math.random()
      setSplashes((l) => [...l, { id: sid, x, y, drops: Array.from({ length: n }, () => ({ dx: rand(-36, 36), dy: rand(-46, -16), r: rand(3, 6) })) }])
      later(800, () => setSplashes((l) => l.filter((q) => q.id !== sid)))
    }
    function addPuddle(x, y) {
      const pid = Math.random()
      setPuddles((l) => [...l, { id: pid, x, y, closing: false }])
      return pid
    }
    function drain(pid) {
      setPuddles((l) => l.map((q) => (q.id === pid ? { ...q, closing: true } : q)))
      later(900, () => setPuddles((l) => l.filter((q) => q.id !== pid)))
    }

    // ---- behaviours ----
    function walk(speed = rand(45, 70)) {
      if (still) return idle()
      const b = bounds()
      s.tx = rand(b.minX, b.maxX)
      s.ty = rand(b.minY, b.maxY)
      s.maxSpeed = speed
      aim({ ...REST, swim: 0 })
      setFace(pick(['neutral', 'happy', 'neutral']))
      setMode('walk')
    }

    function idle() {
      setMode('idle')
      aim({ ...REST })
      const cycle = (n) => {
        if (s.mode !== 'idle') return
        setFace(pick(IDLE_FACES))
        aim({ headTilt: rand(-12, 10), neck: Math.random() < 0.3 ? 0.35 : 0 })
        if (n > 0) later(rand(900, 1800), () => cycle(n - 1))
        else later(rand(600, 1200), () => s.mode === 'idle' && walk())
      }
      cycle(Math.floor(rand(1, 4)))
    }

    function peck() {
      setMode('peck')
      setFace(pick(['neutral', 'happy']))
      const times = Math.floor(rand(2, 5))
      for (let i = 0; i < times; i++) {
        later(250 + i * 330, () => aim({ peck: 1 }))
        later(420 + i * 330, () => aim({ peck: 0 }))
      }
      later(500 + times * 330, () => s.mode === 'peck' && walk())
    }

    function honk(withSound, then = walk) {
      setMode('honk')
      setFace(pick(['happy', 'smug', 'neutral']))
      aim({ neck: 1, tilt: -7, headTilt: -8 })
      const times = Math.random() < 0.5 ? 2 : 1
      for (let i = 0; i < times; i++) {
        later(240 + i * 340, () => { aim({ beak: 1 }); kick('lift', -40) })
        later(420 + i * 340, () => aim({ beak: 0 }))
      }
      later(240, () => (withSound ? say('honk', { times }) : say('honk', { times, volume: 0.16 })))
      later(600 + times * 340, () => { aim({ neck: 0, tilt: 0, headTilt: 0 }); if (s.mode === 'honk') later(300, then) })
    }

    function swim() {
      if (still) return idle()
      setMode('swim')
      setFace('happy')
      aim({ ...REST, swim: 1 })
      s.swimUntil = performance.now() + rand(6000, 11000)
      s.maxSpeed = 26
      pickSwimTarget()
    }
    function pickSwimTarget() {
      const b = bounds()
      s.tx = clamp(s.x + rand(-160, 160), b.minX, b.maxX)
      s.ty = clamp(s.y + rand(-90, 90), b.minY, b.maxY)
      if (Math.random() < 0.4) setFace(pick(['happy', 'sleepy', 'smug', 'neutral']))
    }
    function leaveWater() {
      aim({ swim: 0 })
      kick('lift', -160)
      setFace('happy')
      later(600, walk)
    }

    function dive() {
      if (still) return idle()
      setMode('dive')
      setFace('smug')
      const f = feet()
      const b = bounds()
      const px = clamp(f.x + s.dir * 55, b.minX + 40, b.maxX + SIZE - 40)
      const first = addPuddle(px, f.y)
      later(500, () => {
        setFace('happy')
        s.tx = px - 60 * K
        s.ty = s.y
        s.maxSpeed = 120
        kick('lift', -220) // hop
        aim({ neck: 0.4 })
      })
      later(950, () => {
        setMode('under')
        aim({ tilt: 75, lift: 150, neck: 0.6 })
        splash(px, f.y)
      })
      later(1700, () => { setMode('hidden'); drain(first) })
      later(2500, () => {
        const bb = bounds()
        s.x = rand(bb.minX, bb.maxX)
        s.y = rand(bb.minY + 30, bb.maxY)
        const g = feet()
        const second = addPuddle(g.x, g.y)
        Object.assign(s.pose, { lift: 150, tilt: -25, neck: 0.8 })
        s.pose.v = {}
        later(450, () => {
          setMode('under')
          setFace('surprised')
          aim({ ...REST })
          splash(g.x, g.y, 12)
        })
        later(1200, () => { setMode('shake'); setFace('happy'); kick('tilt', 260) })
        later(1500, () => kick('tilt', -300))
        later(1900, () => { walk(); later(900, () => drain(second)) })
      })
    }

    function decide() {
      const r = Math.random()
      if (r < 0.22) idle()
      else if (r < 0.37) peck()
      else if (r < 0.54) honk(false)
      else if (r < 0.74) swim()
      else if (r < 0.88) dive()
      else walk()
    }

    // ---- interaction hooks (pointer handlers and snowballs call these) ----
    s.onTap = () => {
      clearTimers()
      setMode('curious')
      setFace('curious')
      aim({ ...REST, swim: s.target.swim, headTilt: -24, tilt: -6 })
      kick('lift', -120)
      say('question')
      later(1500, () => {
        aim({ headTilt: 0, tilt: 0 })
        if (Math.random() < 0.5) honk(true)
        else { setFace('smug'); later(700, walk) }
      })
    }
    s.onPickUp = () => {
      clearTimers()
      setMode('held')
      setFace('squawk')
      aim({ ...REST })
      s.flapping = true
      say('squawk')
      const squawkLoop = () => { if (s.mode !== 'held') return; say('squawk', { volume: 0.22 }); aim({ beak: 1 }); later(140, () => aim({ beak: 0 })); later(rand(650, 1100), squawkLoop) }
      later(700, squawkLoop)
    }
    s.onDrop = () => {
      s.flapping = false
      setMode('landed')
      setFace('angry')
      aim({ ...REST })
      s.pose.squash = 0.78
      later(500, () => { say('huff'); kick('tilt', -120) })
      later(1100, () => honk(true))
    }
    s.onHit = (vx) => {
      if (['hidden', 'under', 'held'].includes(s.mode)) return
      clearTimers()
      setMode('dizzy')
      setFace('dizzy')
      aim({ ...REST, swim: s.target.swim })
      kick('tilt', clamp(vx, -900, 900) * 0.6)
      s.pose.squash = 0.8
      say('squawk')
      later(1600, () => { setFace('angry'); aim({ neck: 0.5 }) })
      later(2200, () => honk(true, () => walk(90)))
    }

    scene.goose = {
      hitTest: (x, y, r) => {
        if (['hidden', 'under'].includes(s.mode)) return false
        const cx = s.x + 60 * K
        const cy = s.y + (78 + s.pose.lift + s.pose.swim * 18) * K
        return Math.hypot(x - cx, y - cy) < r + 34 * K
      },
      hit: (vx) => s.onHit(vx),
    }

    // Waddle in from the left edge.
    const b0 = bounds()
    s.y = rand(b0.minY + (b0.maxY - b0.minY) * 0.45, b0.maxY)
    s.x = still ? b0.minX + 20 : -SIZE
    walk(55)

    // ---- frame loop ----
    let raf
    let last = performance.now()
    let boil = 0
    const frame = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000)
      const t = now / 1000
      last = now
      const p = s.pose

      // Locomotion: steer toward the target, easing in and out.
      if (['walk', 'swim', 'dive'].includes(s.mode)) {
        const dx = s.tx - s.x
        const dy = s.ty - s.y
        const dist = Math.hypot(dx, dy)
        const want = dist < 50 ? s.maxSpeed * (dist / 50) : s.maxSpeed
        s.speed += (want - s.speed) * Math.min(1, dt * 4)
        if (dist > 1.5) {
          const step = Math.min(dist, s.speed * dt)
          s.x += (dx / dist) * step
          s.y += (dy / dist) * step
          if (Math.abs(dx) > 6) s.dir = dx > 0 ? 1 : -1
        } else if (s.mode === 'walk') { s.speed = 0; decide() }
        else if (s.mode === 'swim') {
          if (now > s.swimUntil) { s.mode = 'leaving'; leaveWater() }
          else pickSwimTarget()
        }
      } else s.speed *= 0.85

      for (const [key, [k, d]] of Object.entries(SPRINGS)) {
        const v = (p.v[key] ?? 0) + ((s.target[key] - p[key]) * k - (p.v[key] ?? 0) * d) * dt
        p.v[key] = v
        p[key] += v * dt
      }

      // Gait: waddle side to side and bob while walking; drift while swimming.
      const moving = s.speed > 4 && p.swim < 0.5
      s.phase += (moving ? s.speed * 0.12 : 0) * dt
      let legA = moving ? Math.sin(s.phase) * 26 : 0
      let waddle = moving ? Math.sin(s.phase) * 5 : 0
      let bob = moving ? -Math.abs(Math.cos(s.phase)) * 2.6 : Math.sin(t * 2) * 0.6
      if (p.swim > 0.2) { bob += Math.sin(t * 2.3) * 1.6; waddle += Math.sin(t * 1.7) * 2.5 }
      if (s.flapping) {
        p.wing = 0.55 + 0.45 * Math.sin(t * 30)
        legA = Math.sin(t * 7) * 22
        waddle += clamp((s.drag?.vx ?? 0) * 0.04, -20, 20)
        bob += Math.sin(t * 15) * 1.5
      }

      if (root.current) {
        root.current.style.transform = `translate(${s.x}px, ${s.y}px)`
        root.current.dataset.dir = s.dir
      }
      const P = parts.current
      if (P.body) {
        const sq = p.squash
        P.body.setAttribute('transform', `translate(0 ${p.lift + bob + p.swim * 18}) rotate(${p.tilt + waddle} 60 ${FEET}) translate(60 ${FEET}) scale(${2 - sq} ${sq}) translate(-60 -${FEET})`)
        P.legB.setAttribute('transform', `translate(54 99) rotate(${legA})`)
        P.legF.setAttribute('transform', `translate(66 99) rotate(${-legA})`)
        P.legs.setAttribute('opacity', String(clamp(1 - p.swim * 1.4, 0, 1)))
        P.wingN.setAttribute('transform', `rotate(${-p.wing * 85} 46 73)`)
        P.wingF.setAttribute('transform', `rotate(${-p.wing * 100 - 8} 50 71)`)
        P.wingF.setAttribute('opacity', p.wing > 0.06 ? '1' : '0')
        const up = [lerp(HEAD_REST[0], HEAD_UP[0], p.neck), lerp(HEAD_REST[1], HEAD_UP[1], p.neck)]
        const hx = lerp(up[0], HEAD_PECK[0], p.peck)
        const hy = lerp(up[1], HEAD_PECK[1], p.peck)
        const [bx, by] = NECK_BASE
        const d = `M${bx} ${by} Q${bx + (hx - bx) * 0.15 + 5} ${by + (hy - by) * 0.6} ${hx} ${hy}`
        P.neckO.setAttribute('d', d)
        P.neckF.setAttribute('d', d)
        P.head.setAttribute('transform', `translate(${hx} ${hy}) rotate(${p.headTilt + p.peck * 55})`)
        P.jaw.setAttribute('transform', `rotate(${p.beak * 30} 10 2.5)`)
        P.water.setAttribute('opacity', String(clamp(p.swim, 0, 1)))
        P.shadow.setAttribute('opacity', String(clamp(1 - p.swim - Math.max(0, -p.lift) / 60, 0, 1)))
      }
      // Hand-drawn line "boil": re-seed the wobble filter a few times a second.
      if (!still && turb.current && now - boil > 130) { boil = now; turb.current.setAttribute('seed', String(Math.floor(rand(1, 99)))) }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); clearTimers(); scene.goose = null }
  }, [])

  // A press that doesn't move is a tap; otherwise pick him up.
  function down(e) {
    const s = st.current
    if (['hidden', 'under', 'dive'].includes(s.mode)) return
    e.preventDefault()
    e.stopPropagation()
    try { root.current.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
    s.drag = { ox: e.clientX - s.x, oy: e.clientY - s.y, sx: e.clientX, sy: e.clientY, lx: e.clientX, lt: performance.now(), vx: 0, moved: false }
  }
  function move(e) {
    const s = st.current
    const d = s?.drag
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) { d.moved = true; s.onPickUp() }
    if (!d.moved) return
    const now = performance.now()
    d.vx = d.vx * 0.7 + ((e.clientX - d.lx) / Math.max(1, now - d.lt)) * 1000 * 0.3
    d.lx = e.clientX
    d.lt = now
    s.x = clamp(e.clientX - d.ox, -20, window.innerWidth - SIZE + 20)
    s.y = clamp(e.clientY - d.oy, 30, window.innerHeight - SIZE)
    if (Math.abs(d.vx) > 30) s.dir = d.vx > 0 ? 1 : -1
  }
  function up() {
    const s = st.current
    const d = s?.drag
    if (!d) return
    s.drag = null
    if (d.moved) s.onDrop()
    else s.onTap()
  }

  const ref = (name) => (el) => { parts.current[name] = el }
  const clipped = ['under', 'hidden', 'dive'].includes(mode)

  return (
    <>
      {puddles.map((p) => (
        <div key={p.id} className={'puddle' + (p.closing ? ' closing' : '')} style={{ left: p.x, top: p.y }} aria-hidden="true">
          <span className="ripple" /><span className="ripple r2" />
        </div>
      ))}
      {splashes.map((sp) => (
        <div key={sp.id} className="splash" style={{ left: sp.x, top: sp.y }} aria-hidden="true">
          {sp.drops.map((d, i) => <span key={i} style={{ '--dx': d.dx + 'px', '--dy': d.dy + 'px', width: d.r, height: d.r }} />)}
        </div>
      ))}
      <div
        ref={root}
        className={`goose ${mode}${clipped ? ' clipped' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label="A goose. Drag him around or tap him."
      >
        <div className={'pond' + (mode === 'swim' || mode === 'leaving' ? ' on' : '')} aria-hidden="true"><span className="ripple" /><span className="ripple r2" /></div>
        <div className="goose-flip">
          <svg viewBox="0 0 120 120" className="goose-svg" aria-hidden="true">
            <defs>
              <filter id={`boil${id}`} x="-10%" y="-10%" width="120%" height="120%">
                <feTurbulence ref={turb} type="fractalNoise" baseFrequency="0.045" numOctaves="1" seed="3" />
                <feDisplacementMap in="SourceGraphic" scale="1.8" />
              </filter>
            </defs>
            <ellipse ref={ref('shadow')} className="g-shadow" cx="60" cy={FEET + 1} rx="27" ry="4" />
            <g filter={`url(#boil${id})`}>
              <g ref={ref('body')}>
                <g ref={ref('legs')}>
                  <g ref={ref('legB')}><path className="g-leg" d="M0 0 L0 10" /><path className="g-foot" d="M-6 12 Q0 8.5 7.5 12 Z" /></g>
                  <g ref={ref('legF')}><path className="g-leg" d="M0 0 L0 10" /><path className="g-foot" d="M-6 12 Q0 8.5 7.5 12 Z" /></g>
                </g>
                <path ref={ref('wingF')} className="g-wing far" d="M48 72 C56 60 74 60 82 70 C74 80 58 82 50 78 Z" />
                <path className="g-bodyshape" d="M22 66 C28 68 33 66 39 63 C55 55 80 58 88 73 C95 88 82 102 60 102 C40 102 27 92 25 80 C23 74 18 70 22 66 Z" />
                <path className="g-belly" d="M38 91 C50 99 72 99 84 88 C80 98 68 101 59 101 C49 101 42 97 38 91 Z" />
                <path ref={ref('wingN')} className="g-wing" d="M40 74 C49 63 69 64 77 76 C71 84 61 87 51 85 C47 88 42 86 44 82 C40 82 38 78 40 74 Z" />
                <path ref={ref('neckO')} className="g-neck-o" d="M80 72 Q87 55 90 42" />
                <path ref={ref('neckF')} className="g-neck" d="M80 72 Q87 55 90 42" />
                <g ref={ref('head')}>
                  <circle className="g-headshape" r="12.5" />
                  <path className="g-beak" d="M9 -3.5 C15 -4.8 21 -2.6 26.5 0.6 L10 2.6 Z" />
                  <path ref={ref('jaw')} className="g-beak" d="M10 2.5 L23.5 2 C19.5 5.3 14.5 6.8 9.5 6.2 Z" />
                  <Face face={face} />
                  {hat && <SantaHat />}
                </g>
                <g ref={ref('water')} className="g-water" opacity="0">
                  <path d="M10 101 Q35 95 60 99 T110 100 L110 112 L10 112 Z" />
                  <path className="g-water-line" d="M14 100 Q36 95 60 99 T106 100" />
                </g>
              </g>
            </g>
          </svg>
        </div>
      </div>
    </>
  )
}

// Eyebrows do most of the acting; the eye sits at (4, -4) on the head.
function Face({ face }) {
  const eye = (r = 2.7) => <><circle className="g-ink" cx="4" cy="-4" r={r} /><circle className="g-shine" cx={4 + r * 0.35} cy={-4 - r * 0.35} r={r * 0.33} /></>
  switch (face) {
    case 'happy': return <><path className="g-line" d="M1 -3.4 Q4 -7.6 7.2 -3.4" /><path className="g-brow" d="M0 -11 Q3.5 -13.2 7.5 -11.6" /><ellipse className="g-blush" cx="3" cy="2.6" rx="3.2" ry="1.9" /></>
    case 'curious': return <>{eye(3.1)}<path className="g-brow" d="M-1.5 -12.5 Q2.5 -17.5 8.5 -13" /></>
    case 'angry': return <>{eye(2.4)}<path className="g-brow thick" d="M-1.5 -12 L8.8 -7.6" /></>
    case 'surprised': return <><circle className="g-white" cx="4" cy="-4" r="3.8" /><circle className="g-ink" cx="4.4" cy="-4" r="1.7" /><path className="g-brow" d="M-1.5 -13.8 Q3.5 -16.6 8.5 -14.2" /></>
    case 'sleepy': return <><path className="g-line" d="M0.8 -4.4 Q4 -1.6 7.4 -4.4" /><path className="g-brow" d="M0 -9.6 L7.4 -9.4" /></>
    case 'smug': return <><path className="g-line thick" d="M0.8 -3.6 Q4 -5.8 7.6 -3.8" /><path className="g-brow" d="M-0.5 -12 Q4 -14.6 8.5 -11.4" /></>
    case 'dizzy': return <><path className="g-line spin" d="M4 -4 m-0.6 0 a0.6 0.6 0 1 1 1.2 0 a1.6 1.6 0 1 1 -3.2 0 a2.6 2.6 0 1 1 5.2 0" /><path className="g-brow" d="M-1 -11 Q1.5 -13 4 -11 T9 -11" /></>
    case 'squawk': return <><circle className="g-white" cx="4" cy="-4" r="3.6" /><circle className="g-ink" cx="5" cy="-3.6" r="1.5" /><path className="g-brow" d="M-1.5 -10 Q3 -14.5 8.5 -13" /></>
    default: return <>{eye()}<path className="g-brow" d="M0 -10.4 L7.4 -10.9" /></>
  }
}

function SantaHat() {
  return (
    <g transform="translate(-2 -9) rotate(-16)">
      <path className="g-hat" d="M-11 0 Q-4 -21 15 -17 Q8 -9 11 0 Z" />
      <circle className="g-fluff" cx="16" cy="-17" r="4.2" />
      <rect className="g-fluff" x="-13.5" y="-2.5" width="27" height="6.5" rx="3.2" />
    </g>
  )
}
