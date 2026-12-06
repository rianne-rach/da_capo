import { useEffect, useId, useRef, useState } from 'react'
import { scene } from '../scene.js'
import { gooseSound } from '../sfx.js'

// The home-screen goose: a round, shaded blue goose with a long S-neck,
// thin ink-drawn legs and a scribbled wing (after Notability's goose).
// He walks with planted feet, swims, pecks, stretches up to honk, dives into
// puddles, and plays peek-a-boo behind the Practice button. Tap him and he
// turns his head to look right at you; pick him up and he flaps and squawks.
//
// Everything about his pose is a spring that eases toward a target each
// frame (body tilt, neck, head turn, wings...), so one move flows into the
// next. The loop writes SVG attributes directly; React only re-renders when
// his face or mode changes.

const W = 130 // px
const VW = 140 // viewBox width
const VH = 150 // viewBox height
const K = W / VW
const H = VH * K
const GROUND = 144
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const lerp = (a, b, t) => a + (b - a) * t
const IDLE_FACES = ['content', 'happy', 'sleepy', 'smug', 'curious', 'content', 'neutral']

const NECK_BASE = [93, 84]
const HEAD_REST = [107, 34]
const HEAD_UP = [115, 9]
const HEAD_PECK = [124, 134]
const HIPS = [[62, 110], [76, 110]] // far leg, near leg
const STRIDE = 9 // half a step, viewBox units

// [stiffness, damping]: lower damping overshoots more.
const SPRINGS = {
  tilt: [120, 13], lift: [170, 15], neck: [70, 10], peck: [75, 12], headTilt: [90, 11], turn: [80, 12],
  wing: [200, 17], beak: [380, 24], swim: [40, 12], squash: [240, 14], face: [55, 11], gait: [30, 10],
}
const REST = { tilt: 0, lift: 0, neck: 0, peck: 0, headTilt: 0, turn: 0, wing: 0, beak: 0, swim: 0, squash: 1, face: 1, gait: 0 }

function bounds() {
  const top = (document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60) + 20
  return { minX: 0, maxX: window.innerWidth - W, minY: top, maxY: window.innerHeight - H - 6 }
}
const buttonRect = () => document.querySelector('.practice-btn')?.getBoundingClientRect()

export default function Goose({ hat, sound = true }) {
  const uid = useId().replace(/:/g, '')
  const root = useRef(null)
  const parts = useRef({})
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
      x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, speed: 60, dir: 1, mode: 'walk', phase: 0,
      pose: { ...REST, v: {} }, target: { ...REST }, drag: null, swimUntil: 0, flapping: false, blink: 0, nextBlink: 2,
    })
    const later = (ms, fn) => timers.current.push(setTimeout(fn, ms))
    const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = [] }
    const setMode = (m) => { s.mode = m; setModeState(m) }
    const say = (kind, opts) => soundOn.current && gooseSound(kind, opts)
    const aim = (patch) => Object.assign(s.target, patch)
    const kick = (key, v) => { s.pose.v[key] = (s.pose.v[key] ?? 0) + v }
    const feet = () => ({ x: s.x + 69 * K, y: s.y + GROUND * K })

    function splash(x, y, n = 10) {
      const id = Math.random()
      setSplashes((l) => [...l, { id, x, y, drops: Array.from({ length: n }, () => ({ dx: rand(-40, 40), dy: rand(-50, -18), r: rand(3, 6) })) }])
      later(800, () => setSplashes((l) => l.filter((q) => q.id !== id)))
    }
    function addPuddle(x, y) {
      const id = Math.random()
      setPuddles((l) => [...l, { id, x, y, closing: false }])
      return id
    }
    function drain(id) {
      setPuddles((l) => l.map((q) => (q.id === id ? { ...q, closing: true } : q)))
      later(900, () => setPuddles((l) => l.filter((q) => q.id !== id)))
    }
    const goTo = (x, y, speed) => { s.tx = x; s.ty = y; s.speed = speed }

    // ---------- behaviours ----------
    function walk(speed = rand(42, 62)) {
      if (still) return idle()
      const b = bounds()
      goTo(rand(b.minX, b.maxX), rand(b.minY, b.maxY), speed)
      aim({ ...REST, swim: 0 })
      setFace(pick(['content', 'happy', 'content']))
      setMode('walk')
    }

    function idle() {
      setMode('idle')
      aim({ ...REST })
      const look = (n) => {
        if (s.mode !== 'idle') return
        setFace(pick(IDLE_FACES))
        // Now and then he turns to look at you.
        aim({ turn: Math.random() < 0.35 ? 1 : 0, headTilt: rand(-12, 10), neck: Math.random() < 0.3 ? 0.3 : 0 })
        if (n > 0) later(rand(1200, 2200), () => look(n - 1))
        else later(rand(800, 1400), () => { aim({ turn: 0 }); if (s.mode === 'idle') walk() })
      }
      look(Math.floor(rand(1, 4)))
    }

    function peck() {
      setMode('peck')
      setFace(pick(['content', 'happy']))
      const times = Math.floor(rand(2, 4))
      for (let i = 0; i < times; i++) {
        later(300 + i * 1000, () => aim({ peck: 1 }))
        later(800 + i * 1000, () => aim({ peck: 0 }))
      }
      later(600 + times * 1000, () => s.mode === 'peck' && (Math.random() < 0.4 ? idle() : walk()))
    }

    function honk(withSound, then = walk) {
      setMode('honk')
      // Either stretch tall to honk, or square up to you, wings out, and HONK.
      if (Math.random() < 0.5) { setFace(pick(['happy', 'smug'])); aim({ neck: 1, tilt: -8, headTilt: -10, turn: 0, wing: 0.25 }) }
      else { setFace('angry'); aim({ neck: -0.35, tilt: 10, headTilt: 0, turn: 1, wing: 1 }) }
      const times = Math.random() < 0.5 ? 2 : 1
      for (let i = 0; i < times; i++) {
        later(420 + i * 380, () => { aim({ beak: 1 }); kick('lift', -50) })
        later(620 + i * 380, () => aim({ beak: 0 }))
      }
      later(420, () => say('honk', { times, volume: withSound ? 0.3 : 0.14 }))
      later(900 + times * 380, () => { aim({ neck: 0, tilt: 0, headTilt: 0, wing: 0, turn: 0 }); if (s.mode === 'honk') later(400, then) })
    }

    function swim() {
      if (still) return idle()
      setMode('swim')
      setFace('happy')
      aim({ ...REST, swim: 1 })
      s.swimUntil = performance.now() + rand(7000, 12000)
      nextSwim()
    }
    function nextSwim() {
      const b = bounds()
      goTo(clamp(s.x + rand(-170, 170), b.minX, b.maxX), clamp(s.y + rand(-90, 90), b.minY, b.maxY), 24)
      if (Math.random() < 0.4) setFace(pick(['happy', 'sleepy', 'smug', 'neutral']))
      if (Math.random() < 0.3) { aim({ turn: 1 }); later(1500, () => aim({ turn: 0 })) }
    }
    function leaveWater() {
      setMode('leaving')
      aim({ swim: 0 })
      kick('lift', -180)
      setFace('happy')
      later(700, walk)
    }

    function dive() {
      if (still) return idle()
      setMode('dive')
      setFace('smug')
      aim({ turn: 1 })
      const b = bounds()
      const f = feet()
      const px = clamp(f.x + s.dir * 60, b.minX + 60, b.maxX + W - 60)
      const first = addPuddle(px, f.y)
      later(600, () => { aim({ turn: 0 }); setFace('happy'); kick('lift', -240); goTo(px - 69 * K, s.y, 130) })
      later(1150, () => { setMode('under'); s.kicking = true; aim({ tilt: 80, lift: 170, neck: 0.6 }); splash(px, f.y) })
      later(1900, () => { setMode('hidden'); s.kicking = false; drain(first) })
      later(2700, () => {
        const bb = bounds()
        s.x = rand(bb.minX, bb.maxX)
        s.y = rand(bb.minY + 40, bb.maxY)
        s.vx = s.vy = 0
        const g = feet()
        const second = addPuddle(g.x, g.y)
        Object.assign(s.pose, { lift: 170, tilt: -25, neck: 0.8 })
        s.pose.v = {}
        later(450, () => { setMode('under'); setFace('surprised'); aim({ ...REST, turn: 1 }); splash(g.x, g.y, 14) })
        later(1250, () => { setMode('shake'); setFace('happy'); kick('tilt', 280) })
        later(1550, () => kick('tilt', -320))
        later(2100, () => { aim({ turn: 0 }); walk(); later(1000, () => drain(second)) })
      })
    }

    // Peek-a-boo with the Practice button: walk behind it, then poke his
    // head out of the sides or over the top to look at you.
    function hide() {
      const r = buttonRect()
      if (!r || still) return walk()
      setMode('hiding')
      setFace('smug')
      aim({ ...REST })
      s.hx = r.left + r.width / 2 - W / 2
      s.hy = r.top + r.height / 2 - H / 2 + 6
      s.btnR = r.width / 2
      goTo(s.hx, s.hy, 70)
    }
    function peekSequence(n) {
      if (s.mode !== 'peek') return
      const side = pick(['left', 'right', 'top', 'right', 'left'])
      const R = s.btnR
      setFace(pick(['curious', 'smug', 'happy', 'curious']))
      if (side === 'top') {
        aim({ turn: 1, neck: 1, headTilt: rand(-12, 12) })
        s.px = s.hx
        s.py = s.hy - (R - 52)
      } else {
        const d = side === 'right' ? 1 : -1
        s.dir = d
        aim({ turn: 1, neck: 0.25, headTilt: d * rand(10, 22), tilt: d * 10 })
        s.px = s.hx + d * (R - 8)
        s.py = s.hy
      }
      later(rand(1300, 2100), () => {
        if (s.mode !== 'peek') return
        if (Math.random() < 0.5) setFace('happy')
        aim({ turn: 0, neck: 0, headTilt: 0, tilt: 0 })
        s.px = s.hx
        s.py = s.hy
        if (n > 1) later(rand(900, 1600), () => peekSequence(n - 1))
        else later(1100, () => { if (s.mode === 'peek') walk(55) })
      })
    }

    function decide() {
      const r = Math.random()
      if (r < 0.2) idle()
      else if (r < 0.32) peck()
      else if (r < 0.46) honk(false)
      else if (r < 0.62) swim()
      else if (r < 0.74) dive()
      else if (r < 0.9) hide()
      else walk()
    }

    // ---------- interaction hooks ----------
    s.onTap = () => {
      clearTimers()
      setMode('curious')
      setFace('curious')
      aim({ ...REST, swim: s.target.swim, turn: 1, headTilt: -16, tilt: -4 })
      kick('lift', -110)
      say('question')
      later(1700, () => {
        if (Math.random() < 0.45) { aim({ turn: 0 }); honk(true) }
        else { setFace(pick(['smug', 'happy'])); later(900, () => { aim({ turn: 0, headTilt: 0 }); later(300, walk) }) }
      })
    }
    s.onPickUp = () => {
      clearTimers()
      setMode('held')
      setFace('squawk')
      aim({ ...REST, turn: 0.5 })
      s.flapping = true
      say('squawk')
      const loop = () => {
        if (s.mode !== 'held') return
        say('squawk', { volume: 0.2 })
        aim({ beak: 1 })
        later(150, () => aim({ beak: 0 }))
        later(rand(800, 1300), loop)
      }
      later(800, loop)
    }
    s.onDrop = () => {
      s.flapping = false
      setMode('landed')
      setFace('angry')
      aim({ ...REST, turn: 1 })
      s.pose.squash = 0.78
      later(600, () => { say('huff'); kick('tilt', -110) })
      later(1300, () => honk(true))
    }
    s.onHit = (vx) => {
      if (['hidden', 'under', 'held', 'hiding', 'peek'].includes(s.mode)) return
      clearTimers()
      setMode('dizzy')
      setFace('dizzy')
      aim({ ...REST, swim: s.target.swim, turn: 0.6 })
      kick('tilt', clamp(vx, -900, 900) * 0.5)
      s.pose.squash = 0.8
      say('squawk')
      later(1700, () => { setFace('angry'); aim({ neck: 0.5, turn: 1 }) })
      later(2400, () => { aim({ turn: 0 }); honk(true, () => walk(85)) })
    }

    scene.goose = {
      hitTest: (x, y, r) => {
        if (['hidden', 'under', 'hiding', 'peek'].includes(s.mode)) return false
        const cx = s.x + 66 * K
        const cy = s.y + (90 + s.pose.lift + s.pose.swim * 22) * K
        return Math.hypot(x - cx, y - cy) < r + 40 * K
      },
      hit: (vx) => s.onHit(vx),
    }

    const b0 = bounds()
    s.y = rand(b0.minY + (b0.maxY - b0.minY) * 0.45, b0.maxY)
    s.x = still ? b0.minX + 20 : -W
    s.face = 1
    walk(50)

    // ---------- frame loop ----------
    let raf
    let last = performance.now()
    const frame = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000)
      const t = now / 1000
      last = now
      const p = s.pose

      // Locomotion: steer a velocity toward the target so turns and stops are smooth.
      if (['walk', 'swim', 'dive', 'hiding'].includes(s.mode)) {
        const dx = s.tx - s.x
        const dy = s.ty - s.y
        const dist = Math.hypot(dx, dy)
        const want = dist < 60 ? s.speed * (dist / 60) : s.speed
        const dvx = dist > 0.5 ? (dx / dist) * want : 0
        const dvy = dist > 0.5 ? (dy / dist) * want : 0
        const k = Math.min(1, dt * 2.6)
        s.vx += (dvx - s.vx) * k
        s.vy += (dvy - s.vy) * k
        s.x += s.vx * dt
        s.y += s.vy * dt
        if (Math.abs(s.vx) > 10) s.dir = s.vx > 0 ? 1 : -1
        if (dist < 3 && Math.hypot(s.vx, s.vy) < 12) {
          s.vx = s.vy = 0
          if (s.mode === 'walk') decide()
          else if (s.mode === 'swim') { if (now > s.swimUntil) leaveWater(); else nextSwim() }
          else if (s.mode === 'hiding') { setMode('peek'); s.px = s.hx; s.py = s.hy; later(rand(600, 1200), () => peekSequence(Math.floor(rand(2, 4)))) }
        }
      } else if (s.mode === 'peek') {
        // Peeking glides on a spring rather than walking.
        s.vx += ((s.px - s.x) * 60 - s.vx * 11) * dt
        s.vy += ((s.py - s.y) * 60 - s.vy * 11) * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
      } else { s.vx *= 0.85; s.vy *= 0.85 }

      const speed = Math.hypot(s.vx, s.vy)
      const walking = ['walk', 'hiding', 'dive', 'leaving'].includes(s.mode) && p.swim < 0.5
      s.target.gait = walking && speed > 5 ? 1 : 0
      // Facing: turn through the front (a 3-D turn) instead of flipping.
      s.target.face = s.dir

      for (const [key, [k, d]] of Object.entries(SPRINGS)) {
        const v = (p.v[key] ?? 0) + ((s.target[key] - p[key]) * k - (p.v[key] ?? 0) * d) * dt
        p.v[key] = v
        p[key] += v * dt
      }

      // Gait: one cycle covers two steps; feet stay planted during stance.
      s.phase = (s.phase + (walking ? speed / (4 * STRIDE * K) : 0) * dt) % 1
      const g = clamp(p.gait, 0, 1)
      const roll = Math.sin(s.phase * Math.PI * 2) * 4 * g
      let bob = -(0.5 - 0.5 * Math.cos(s.phase * Math.PI * 4)) * 2.6 * g + Math.sin(t * 2) * 0.5
      if (p.swim > 0.2) bob += Math.sin(t * 2.3) * 1.6
      let flapTilt = 0
      if (s.flapping) {
        p.wing = 0.55 + 0.45 * Math.sin(t * 28)
        flapTilt = clamp((s.drag?.vx ?? 0) * 0.04, -18, 18)
        bob += Math.sin(t * 14) * 1.5
      }
      // Blink every few seconds.
      if (t > s.nextBlink) { s.blink = 1; s.nextBlink = t + rand(2.5, 5.5) }
      s.blink = Math.max(0, s.blink - dt * 7)
      const lid = s.blink > 0.5 ? 0.12 : 1

      if (root.current) root.current.style.transform = `translate(${s.x}px, ${s.y}px)`
      const P = parts.current
      if (P.body) {
        const fs = Math.abs(p.face) < 0.14 ? 0.14 * Math.sign(p.face || 1) : p.face
        P.flip.setAttribute('transform', `translate(69 0) scale(${fs} 1) translate(-69 0)`)
        const turn = clamp(Math.max(p.turn, 1 - Math.abs(p.face)), 0, 1)
        const sq = p.squash
        P.body.setAttribute('transform', `translate(0 ${p.lift + bob + p.swim * 22}) rotate(${p.tilt + roll + flapTilt} 69 ${GROUND}) translate(69 ${GROUND}) scale(${2 - sq} ${sq}) translate(-69 -${GROUND})`)
        // Legs: stance pushes the foot back, swing lifts it forward.
        HIPS.forEach(([hx, hy], i) => {
          let ph = (s.phase + i * 0.5) % 1
          let fx, fy
          if (ph < 0.5) { const u = ph / 0.5; fx = hx + STRIDE * (1 - 2 * u) * g; fy = GROUND }
          else { const u = (ph - 0.5) / 0.5; const e = 0.5 - 0.5 * Math.cos(u * Math.PI); fx = hx + STRIDE * (-1 + 2 * e) * g; fy = GROUND - Math.sin(u * Math.PI) * 7 * g }
          if (s.flapping || s.kicking) { ph = t * (s.kicking ? 2.4 : 1.4) + i * 0.5; fx = hx + Math.sin(ph * 6) * (s.kicking ? 10 : 6); fy = GROUND - 6 + Math.cos(ph * 6) * 3 }
          const legY = -(p.lift + bob + p.swim * 22)
          const kx = (hx + fx) / 2 - 5
          const ky = (hy + fy + legY) / 2
          P[`leg${i}`].setAttribute('d', `M${hx} ${hy} Q${kx} ${ky} ${fx} ${fy + legY}`)
          P[`foot${i}`].setAttribute('transform', `translate(${fx} ${fy + legY})`)
        })
        P.legs.setAttribute('opacity', String(clamp(1 - p.swim * 1.4, 0, 1)))
        P.wingN.setAttribute('transform', `rotate(${-p.wing * 95} 54 86)`)
        P.wingF.setAttribute('transform', `rotate(${-p.wing * 100 - 6} 58 82)`)
        P.wingF.setAttribute('opacity', p.wing > 0.06 ? '1' : '0')
        const ux = lerp(HEAD_REST[0], HEAD_UP[0], p.neck)
        const uy = lerp(HEAD_REST[1], HEAD_UP[1], p.neck)
        const hx = lerp(ux, HEAD_PECK[0], p.peck)
        const hy = lerp(uy, HEAD_PECK[1], p.peck)
        const [bx, by] = NECK_BASE
        // An S-curve: out from the body, then back up under the head.
        const d = `M${bx} ${by} C${bx + 9} ${by - (by - hy) * 0.3} ${hx - 9} ${hy + (by - hy) * 0.45} ${hx} ${hy}`
        P.neckO.setAttribute('d', d)
        P.neckF.setAttribute('d', d)
        P.neckS.setAttribute('d', d)
        P.head.setAttribute('transform', `translate(${hx} ${hy}) rotate(${p.headTilt + p.peck * 60}) scale(0.82)`)
        // Head turn: the beak swings round to point at you and the far eye appears.
        P.beak.setAttribute('transform', `translate(${lerp(0, -11, turn)} ${lerp(0, 4, turn)}) scale(${lerp(1, 0.38, turn)} ${lerp(1, 1.15, turn)})`)
        P.beak.setAttribute('opacity', String(clamp(1.6 - turn * 1.6, 0, 1)))
        P.beakFront.setAttribute('opacity', String(clamp(turn * 1.8 - 0.6, 0, 1)))
        P.beakFront.setAttribute('transform', `translate(0 ${4 + p.beak * 1.5}) scale(1 ${1 + p.beak * 0.5})`)
        P.jaw.setAttribute('transform', `rotate(${p.beak * 30} 11 3)`)
        P.eyeN.setAttribute('transform', `translate(${lerp(5.5, 5.8, turn)} -5) scale(1 ${lid})`)
        P.eyeF.setAttribute('transform', `translate(${lerp(-1, -5.8, turn)} -5) scale(-1 ${lid})`)
        P.eyeF.setAttribute('opacity', String(clamp((turn - 0.15) * 2.5, 0, 1)))
        P.shade.setAttribute('transform', `translate(${lerp(-3, 0, turn)} 0)`)
        P.water.setAttribute('opacity', String(clamp(p.swim, 0, 1)))
        P.shadow.setAttribute('opacity', String(clamp(1 - p.swim - Math.max(0, -p.lift) / 70, 0, 1)))
      }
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
    s.x = clamp(e.clientX - d.ox, -20, window.innerWidth - W + 20)
    s.y = clamp(e.clientY - d.oy, 30, window.innerHeight - H)
    if (Math.abs(d.vx) > 40) s.dir = d.vx > 0 ? 1 : -1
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
  const g = (n) => `${n}${uid}`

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
        style={{ width: W, height: H }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label="A goose. Tap him, or drag him around."
      >
        <div className={'pond' + (['swim', 'leaving'].includes(mode) ? ' on' : '')} aria-hidden="true"><span className="ripple" /><span className="ripple r2" /></div>
        <svg viewBox={`0 0 ${VW} ${VH}`} className="goose-svg" aria-hidden="true">
          <defs>
            <radialGradient id={g('body')} cx="38%" cy="28%" r="80%">
              <stop offset="0" stopColor="#8cc2ff" />
              <stop offset="0.45" stopColor="#3d8bff" />
              <stop offset="1" stopColor="#2463c9" />
            </radialGradient>
            <radialGradient id={g('head')} cx="35%" cy="30%" r="75%">
              <stop offset="0" stopColor="#93c6ff" />
              <stop offset="0.5" stopColor="#4592ff" />
              <stop offset="1" stopColor="#2a68cc" />
            </radialGradient>
            <linearGradient id={g('neck')} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#2f72d8" />
              <stop offset="0.45" stopColor="#6aaaff" />
              <stop offset="1" stopColor="#3a80ea" />
            </linearGradient>
            <linearGradient id={g('wing')} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#6eaeff" />
              <stop offset="1" stopColor="#3b80ec" />
            </linearGradient>
            <linearGradient id={g('beak')} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#ffb257" />
              <stop offset="1" stopColor="#f07f1d" />
            </linearGradient>
            <filter id={g('soft')} x="-30%" y="-100%" width="160%" height="300%"><feGaussianBlur stdDeviation="2.2" /></filter>
          </defs>
          <ellipse ref={ref('shadow')} className="g-shadow" cx="69" cy={GROUND + 1} rx="30" ry="5" filter={`url(#${g('soft')})`} />
          <g ref={ref('flip')}>
            <g ref={ref('body')}>
              <g ref={ref('legs')}>
                {[0, 1].map((i) => (
                  <g key={i} className={i === 0 ? 'g-legset far' : 'g-legset'}>
                    <path ref={ref(`leg${i}`)} className="g-leg" d="M0 0" />
                    <g ref={ref(`foot${i}`)}><path className="g-foot" d="M-3 0 L9 -0.5 L6 1.8 L3 0.4 L1 2 Z" /></g>
                  </g>
                ))}
              </g>
              <path ref={ref('wingF')} className="g-wing far" d="M56 82 C64 70 86 70 95 81 C86 92 68 94 58 90 Z" />
              <path className="g-bodyshape" fill={`url(#${g('body')})`} d="M26 76 C33 79 39 77 46 73 C64 63 94 66 103 84 C111 101 96 116 70 116 C47 116 32 105 29 91 C27 85 21 80 26 76 Z" />
              <path className="g-belly" d="M44 104 C58 113 84 113 98 101 C93 112 80 116 69 116 C57 116 49 111 44 104 Z" />
              <g ref={ref('wingN')}>
                <path className="g-wing" fill={`url(#${g('wing')})`} d="M46 86 C56 74 80 75 89 89 C82 98 70 101 59 99 C54 102 48 100 50 95 C45 95 43 90 46 86 Z" />
                <path className="g-ink-line" d="M87 86 C80 96 63 99 50 95 C45 94 44 89 47.5 88.5 C51 88 51.5 92 48.5 92.5" />
              </g>
              <path className="g-ink-line" d="M28 77 q3 -4 6 -1 q2 -4 6 -1" />
              <path ref={ref('neckO')} className="g-neck-o" d="M93 84 Q100 62 105 48" />
              <path ref={ref('neckF')} className="g-neck" stroke={`url(#${g('neck')})`} d="M93 84 Q100 62 105 48" />
              <path ref={ref('neckS')} className="g-neck-shine" d="M93 84 Q100 62 105 48" />
              <g ref={ref('head')}>
                <circle className="g-headshape" fill={`url(#${g('head')})`} r="14" />
                <ellipse ref={ref('shade')} className="g-cheek-shade" cx="-6" cy="5" rx="7" ry="6" />
                <g ref={ref('beak')}>
                  <path className="g-beak" fill={`url(#${g('beak')})`} d="M10 -4.5 C17 -6 24 -3.5 31 0.6 L11 3 Z" />
                  <path ref={ref('jaw')} className="g-beak" fill={`url(#${g('beak')})`} d="M11 3 L27 2.6 C22.5 6.6 16.5 8.2 10.5 7.4 Z" />
                  <circle className="g-nostril" cx="17" cy="-2.6" r="0.9" />
                  <path className="g-smile" d="M6.5 5.5 Q9 8 11.5 6.4" />
                </g>
                <g ref={ref('beakFront')} opacity="0">
                  <path className="g-beak" fill={`url(#${g('beak')})`} d="M-7.5 0 Q0 -3.5 7.5 0 Q5 7.5 0 9 Q-5 7.5 -7.5 0 Z" />
                  <path className="g-beak-mid" d="M-6.5 2.4 Q0 4.8 6.5 2.4" />
                  <circle className="g-nostril" cx="-2.4" cy="0.6" r="0.8" /><circle className="g-nostril" cx="2.4" cy="0.6" r="0.8" />
                </g>
                <g ref={ref('eyeF')} opacity="0"><Face face={face} /></g>
                <g ref={ref('eyeN')}><Face face={face} /></g>
                {hat && <SantaHat />}
              </g>
              <g ref={ref('water')} className="g-water" opacity="0">
                <ellipse cx="69" cy="118" rx="54" ry="10" />
                <path className="g-water-line" d="M24 114 Q46 109 69 111 T114 114" />
              </g>
            </g>
          </g>
        </svg>
      </div>
    </>
  )
}

// One eye and brow, drawn around (0, 0); the far eye is the same, mirrored.
function Face({ face }) {
  const eye = (r = 3) => <><ellipse className="g-ink" rx={r * 0.9} ry={r} /><circle className="g-shine" cx={r * 0.32} cy={-r * 0.4} r={r * 0.34} /></>
  switch (face) {
    case 'happy': return <><path className="g-line" d="M-3.2 1 Q0 -3.4 3.2 1" /><path className="g-brow" d="M-4 -6.5 Q0 -9 4 -7" /><ellipse className="g-blush" cx="-1" cy="6.5" rx="3.4" ry="2" /></>
    case 'curious': return <>{eye(3.4)}<path className="g-brow" d="M-4.5 -8 Q-0.5 -13 5 -8.5" /></>
    case 'angry': return <>{eye(2.7)}<path className="g-brow thick" d="M-4.5 -8.5 L5 -4.2" /></>
    case 'surprised': return <><circle className="g-white" r="4.2" /><circle className="g-ink" r="1.9" /><path className="g-brow" d="M-4.5 -10 Q0 -12.6 4.5 -10.2" /></>
    case 'sleepy': return <><path className="g-line" d="M-3.4 -0.4 Q0 2.4 3.4 -0.4" /><path className="g-brow" d="M-3.8 -5.4 L3.6 -5.2" /></>
    case 'smug': return <><path className="g-line thick" d="M-3.4 0.4 Q0 -2 3.6 0.2" /><path className="g-brow" d="M-4.5 -7.5 Q0 -10.4 4.5 -7" /></>
    case 'dizzy': return <><path className="g-line spin" d="M0 0 m-0.7 0 a0.7 0.7 0 1 1 1.4 0 a1.8 1.8 0 1 1 -3.6 0 a2.9 2.9 0 1 1 5.8 0" /><path className="g-brow" d="M-4.5 -7 Q-2 -9 0.5 -7 T5 -7" /></>
    case 'squawk': return <><circle className="g-white" r="4" /><circle className="g-ink" cx="0.6" cy="0.3" r="1.7" /><path className="g-brow" d="M-4.5 -6 Q-0.5 -10.5 4.5 -9" /></>
    case 'content': return eye(2.8)
    default: return <>{eye()}<path className="g-brow" d="M-3.8 -6.6 L3.8 -7.2" /></>
  }
}

function SantaHat() {
  return (
    <g transform="translate(-1 -11) rotate(-14)">
      <path className="g-hat" d="M-12 0 Q-4 -23 16 -19 Q9 -10 12 0 Z" />
      <circle className="g-fluff" cx="17" cy="-19" r="4.6" />
      <rect className="g-fluff" x="-14.5" y="-2.8" width="29" height="7" rx="3.5" />
    </g>
  )
}
