import { useEffect, useRef } from 'react'
import { scene } from '../scene.js'
import { plowEngine, splat, tinkle } from '../sfx.js'

// December on the home screen, drawn on one canvas above the page:
// - snow falls, settles on the Practice button (spilling off when it's full;
//   sweep the pointer across it to brush it off) and drifts up along the bottom
// - drag the snowplow to push the drift around; drag it the other way to back
//   it up, tap it to turn it round (it also drives itself when the drift is deep)
// - press and drag on the drift to roll a snowball; it grows as it rolls.
//   Fling it to throw: it shatters on impact, knocks bulbs off the lights,
//   and the goose does not appreciate it. Set one on top of another to stack
//   them; three make a snowman. Tap the drift to toss snow in the air.
// The canvas ignores the pointer; a window listener decides whether a press
// is meant for the snow, so buttons and the goose keep working underneath.

export const isWinter = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)

const COL = 4 // drift column width, px
const CAP_COL = 3 // button snow-cap column width, px
const G = 1100 // gravity, px/s²
const PW = 112 // plow width including blade
const BULB_COLORS = ['#ff3b30', '#34c759', '#ffcc00', '#0a84ff', '#ff6fb5', '#ff9f0a', '#bf5af2', '#ffffff']
const rand = (a, b) => a + Math.random() * (b - a)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export default function Winter() {
  const canvas = useRef(null)

  useEffect(() => {
    const c = canvas.current
    const ctx = c.getContext('2d')
    const root = document.documentElement
    root.classList.add('snow-on')
    let w = 0, h = 0, top = 60, max = 100
    let pile, cap = null, btn = null
    const capBucket = [0, 0]
    let flakes = [], clumps = [], shards = [], fallingBulbs = [], balls = [], bulbs = [], anchors = []
    let snow = '#fff', edge = '#ccc'
    const plow = { x: -PW * 0.45, dir: 1, load: 0, dragging: false, auto: false, grab: 0, reversing: false }
    let gesture = null
    let samples = []
    let lastBtnRead = 0
    let engine = null
    let plowSpeed = 0
    let plowIdle = 0
    let plowLastX = plow.x
    let lastPointer = null
    let brushedPress = false

    // ---------- setup ----------
    function resize() {
      const dpr = window.devicePixelRatio || 1
      w = window.innerWidth
      h = window.innerHeight
      c.width = w * dpr
      c.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      top = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60
      max = Math.min(120, h * 0.17)
      const old = pile
      pile = new Float32Array(Math.ceil(w / COL) + 2)
      if (old) pile.set(old.subarray(0, Math.min(pile.length, old.length)))
      else pile.forEach((_, i) => { pile[i] = 8 + Math.sin(i / 9) * 3 + Math.random() * 2 })
      flakes = Array.from({ length: Math.min(160, Math.round(w / 8)) }, () => flake(true))
      buildLights()
      readButton()
    }
    function readColors() {
      const cs = getComputedStyle(c)
      snow = cs.color
      edge = cs.outlineColor
    }
    function flake(anywhere) {
      const r = 1 + Math.random() * 2.6
      return { x: Math.random() * w, y: anywhere ? rand(top, h) : top - 6, r, vy: 18 + r * 13, ph: Math.random() * 6.3 }
    }
    function readButton() {
      const el = document.querySelector('.practice-btn')
      if (!el) { btn = null; return }
      // offsetWidth ignores the hover/press scale, so the cap isn't reset by hovering.
      const r = el.getBoundingClientRect()
      const R = el.offsetWidth / 2
      const n = Math.ceil((2 * R) / CAP_COL) + 1
      if (!cap) cap = new Float32Array(n)
      else if (cap.length !== n) {
        const old = cap
        cap = new Float32Array(n)
        cap.forEach((_, i) => { cap[i] = old[Math.round((i / (n - 1)) * (old.length - 1))] })
      }
      // Geometry follows what's on screen (including the hover lift and scale).
      btn = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, R: r.width / 2 }
    }

    // ---------- the drift ----------
    const ci = (x) => clamp(Math.round(x / COL), 0, pile.length - 1)
    const ground = (x) => h - pile[ci(x)]
    function addPile(x, area, spread = 4) {
      const i = Math.round(x / COL)
      let total = 0
      for (let d = -spread; d <= spread; d++) total += spread + 1 - Math.abs(d)
      for (let d = -spread; d <= spread; d++) {
        const j = i + d
        if (j >= 0 && j < pile.length && !underPlow(j * COL)) pile[j] = Math.min(max * 1.3, pile[j] + (area * (spread + 1 - Math.abs(d))) / total / COL)
      }
    }
    function takePile(x, area, spread = 3) {
      let got = 0
      for (let d = -spread; d <= spread && got < area; d++) {
        const j = clamp(ci(x) + d, 0, pile.length - 1)
        const take = Math.min(pile[j] * 0.6, (area - got) / COL)
        pile[j] -= take
        got += take * COL
      }
      return got
    }
    function settle() {
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < pile.length - 1; i++) {
          const diff = pile[i] - pile[i + 1]
          if (Math.abs(diff) > 2.5) { pile[i] -= diff * 0.25; pile[i + 1] += diff * 0.25 }
        }
      }
    }

    // ---------- snow on the Practice button ----------
    const capX = (i) => btn.cx - btn.R + i * CAP_COL
    const capSurface = (i) => {
      const dx = capX(i) - btn.cx
      return btn.cy - Math.sqrt(Math.max(0, btn.R * btn.R - dx * dx))
    }
    const capMax = (i) => 28 * Math.max(0, 1 - ((capX(i) - btn.cx) / btn.R) ** 2) ** 1.6
    // The cap column at (x, y) if that point is on the button's snowy top, else false.
    function onButtonTop(x, y) {
      if (!btn || x < btn.cx - btn.R || x > btn.cx + btn.R || y > btn.cy) return false
      const i = clamp(Math.round((x - btn.cx + btn.R) / CAP_COL), 0, cap.length - 1)
      return y >= capSurface(i) - cap[i] ? i : false
    }
    function addCap(i, area) {
      for (let d = -2; d <= 2; d++) {
        const j = i + d
        if (j >= 0 && j < cap.length) cap[j] += (area * (3 - Math.abs(d))) / 9 / CAP_COL
      }
    }
    // Snow over the limit slides outward; off the edges it falls to the drift.
    function settleCap() {
      if (!btn) return
      const mid = (cap.length - 1) / 2
      for (let i = 0; i < cap.length; i++) {
        const excess = cap[i] - capMax(i)
        if (excess <= 0) continue
        cap[i] -= excess
        const out = i < mid ? i - 1 : i + 1
        if (out < 0 || out >= cap.length) capBucket[i < mid ? 0 : 1] += excess * CAP_COL
        else cap[out] += excess
      }
      capBucket.forEach((amt, side) => {
        if (amt < 10) return
        capBucket[side] = 0
        const sx = side ? 1 : -1
        clumps.push({ x: btn.cx + sx * (btn.R + 3), y: btn.cy - 4, vx: sx * rand(20, 60), vy: rand(-20, 20), r: rand(2.5, 4), area: amt })
      })
    }

    // ---------- lights ----------
    function buildLights() {
      anchors = []
      let x = -rand(0, 30)
      while (x < w + 60) { anchors.push({ x, y: top + rand(-1, 5) }); x += rand(70, 135) }
      bulbs = []
      let prev = -1
      for (let s = 0; s < anchors.length - 1; s++) {
        const len = anchors[s + 1].x - anchors[s].x
        anchors[s].sag = rand(9, 24) * (len / 100)
        const n = Math.max(1, Math.round(len / 42 + rand(-0.6, 0.6)))
        for (let k = 0; k < n; k++) {
          const u = clamp((k + 0.5) / n + rand(-0.12, 0.12) / n, 0.12, 0.88)
          let col
          do col = Math.floor(Math.random() * BULB_COLORS.length); while (col === prev)
          prev = col
          bulbs.push({
            span: s, u, color: BULB_COLORS[col], size: rand(0.8, 1.2), jitter: rand(-14, 14),
            type: ['glow', 'fade', 'twinkle', 'flicker', 'glow', 'fade'][Math.floor(Math.random() * 6)],
            period: rand(1.3, 4.2), ph: rand(0, 6.3), alive: true, pop: 0, regrow: 0, cx: 0, cy: 0,
          })
        }
      }
    }
    function wirePoint(s, u, t) {
      const a = anchors[s]
      const b = anchors[s + 1]
      const sag = a.sag * (1 + 0.06 * Math.sin(t * 0.9 + s * 1.7))
      return {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u + 4 * sag * u * (1 - u),
        slope: Math.atan2(b.y - a.y + 4 * sag * (1 - 2 * u), b.x - a.x),
      }
    }
    // Each bulb has its own rhythm, so the string never blinks in lockstep.
    function brightness(b, t) {
      const x = (t / b.period) * Math.PI * 2 + b.ph
      if (b.type === 'glow') return 0.85 + 0.15 * Math.sin(x)
      if (b.type === 'fade') return 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(x))
      if (b.type === 'twinkle') return Math.sin(x * 1.3) + Math.sin(x * 2.9) > 1.4 ? 0.25 : 1
      return 0.55 + 0.45 * Math.abs(Math.sin(x * 2.2) * Math.sin(x * 0.7 + 1))
    }
    function drawLights(t) {
      ctx.lineWidth = 1.6
      ctx.strokeStyle = edge
      ctx.beginPath()
      for (let s = 0; s < anchors.length - 1; s++) {
        for (let k = 0; k <= 16; k++) {
          const p = wirePoint(s, k / 16, t)
          if (s === 0 && k === 0) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
        }
      }
      ctx.stroke()
      for (const b of bulbs) {
        const p = wirePoint(b.span, b.u, t)
        const ang = p.slope * 0.6 + ((b.jitter + Math.sin(t * 1.4 + b.ph) * 4) * Math.PI) / 180
        b.cx = p.x - Math.sin(ang) * 10 * b.size
        b.cy = p.y + Math.cos(ang) * 10 * b.size
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(ang)
        ctx.fillStyle = '#3a3a40'
        ctx.fillRect(-3 * b.size, 0, 6 * b.size, 5 * b.size)
        if (!b.alive) {
          ctx.restore()
          if (t > b.regrow) { b.alive = true; b.pop = 1 }
          continue
        }
        const s = b.size * (1 + b.pop * 0.5)
        b.pop *= 0.9
        drawBulb(b.color, s, brightness(b, t))
        ctx.restore()
      }
    }
    function drawBulb(color, s, lit) {
      ctx.beginPath()
      ctx.moveTo(-3.6 * s, 4.5 * s)
      ctx.bezierCurveTo(-6.5 * s, 9 * s, -5 * s, 17 * s, 0, 19 * s)
      ctx.bezierCurveTo(5 * s, 17 * s, 6.5 * s, 9 * s, 3.6 * s, 4.5 * s)
      ctx.closePath()
      ctx.globalAlpha = 0.45
      ctx.fillStyle = color
      ctx.fill()
      ctx.globalAlpha = lit
      ctx.shadowColor = color
      ctx.shadowBlur = 16 * lit
      ctx.fill()
      ctx.shadowBlur = 0
      ctx.globalAlpha = 0.55 * lit
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.ellipse(-1.6 * s, 9 * s, 1.1 * s, 2.6 * s, 0.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    function breakBulb(b, vx, t) {
      b.alive = false
      b.regrow = t + 25
      fallingBulbs.push({ x: b.cx, y: b.cy, vx: vx * 0.25 + rand(-40, 40), vy: rand(-60, 20), rot: 0, vr: rand(-12, 12), color: b.color, size: b.size })
    }
    // Distance from point (px, py) to the segment a→b.
    function segDist(px, py, ax, ay, bx, by) {
      const dx = bx - ax
      const dy = by - ay
      const k = dx || dy ? clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0
      return Math.hypot(px - (ax + k * dx), py - (ay + k * dy))
    }
    // Knock down every bulb within reach of the path; returns how many fell.
    function hitBulbs(ax, ay, bx, by, reach, vx, t) {
      if (Math.min(ay, by) > top + 70) return 0
      let n = 0
      for (const bl of bulbs) {
        if (bl.alive && segDist(bl.cx, bl.cy, ax, ay, bx, by) < reach) { breakBulb(bl, vx, t); n++ }
      }
      return n
    }
    function shatterGlass(x, y, color) {
      tinkle()
      for (let i = 0; i < 12; i++) {
        shards.push({ x, y, vx: rand(-160, 160), vy: rand(-260, -60), rot: rand(0, 6), vr: rand(-15, 15), s: rand(1.5, 4), color, life: 1.4 })
      }
    }

    // ---------- snowballs ----------
    function detach(b) {
      for (const o of balls) if (o.on === b) { o.on = null; o.state = 'fly'; o.vx = 0; o.vy = 0 }
    }
    function shatter(b) {
      splat()
      const area = Math.PI * b.r * b.r
      const n = clamp(Math.round(b.r * 1.3), 6, 34)
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2)
        const sp = rand(60, 260)
        clumps.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp + b.vx * 0.15, vy: Math.sin(a) * sp - 120, r: rand(1.5, 3.5), area: area / n })
      }
      balls = balls.filter((o) => o !== b)
      detach(b)
    }
    const restY = (b) => (b.on ? b.on.y - b.on.r - b.r * 0.8 : ground(b.x) - b.r * 0.72)
    // A resting ball under this one that nothing else is sitting on.
    function stackBelow(b) {
      return balls
        .filter((o) => o !== b && o.state === 'rest' && !balls.some((q) => q.on === o) && Math.abs(o.x - b.x) < o.r * 0.85 && b.y < o.y)
        .sort((p, q) => p.y - q.y)[0]
    }
    function updateBall(b, dt, t) {
      if (b.state === 'rest') {
        if (b.on && (b.on.state !== 'rest' || !balls.includes(b.on))) { b.on = null; b.state = 'fly'; b.vx = 0; b.vy = 0; return }
        if (b.on) b.x = b.on.x
        b.y += (restY(b) - b.y) * Math.min(1, dt * 12)
        return
      }
      if (b.state !== 'fly') return
      const ox = b.x
      const oy = b.y
      b.vy += G * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.spin += (b.vx * dt) / b.r
      const speed = Math.hypot(b.vx, b.vy)
      // Check the whole path this frame: a fast ball moves ~70px between frames
      // and would otherwise fly straight through a bulb.
      const hit = hitBulbs(ox, oy, b.x, b.y, b.r + 12, b.vx, t)
      if (hit) return shatter(b)
      if (b.x < b.r || b.x > w - b.r || b.y < top - 40) return shatter(b)
      if (scene.goose?.hitTest(b.x, b.y, b.r)) { scene.goose.hit(b.vx); return shatter(b) }
      if (btn && Math.hypot(b.x - btn.cx, b.y - btn.cy) < btn.R + b.r) {
        const i = onButtonTop(b.x, Math.min(b.y, btn.cy - 1))
        if (i !== false) addCap(i, Math.PI * b.r * b.r * 0.5)
        return shatter(b)
      }
      const under = stackBelow(b)
      if (under && b.vy > 0 && Math.hypot(b.x - under.x, b.y - under.y) < b.r + under.r) {
        if (b.placed || speed < 420) { b.state = 'rest'; b.on = under; b.vx = b.vy = 0; return }
        return shatter(b)
      }
      if (b.y + b.r * 0.72 >= ground(b.x)) {
        if (b.placed || (speed < 650 && Math.abs(b.vx) < 300)) { b.state = 'rest'; b.on = null; b.vx = b.vy = 0 }
        else shatter(b)
      }
    }
    function drawBall(b) {
      const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.7, snow)
      g.addColorStop(1, edge)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = edge
      ctx.lineWidth = 1
      ctx.stroke()
      // Speckles that turn with the ball as it rolls.
      ctx.fillStyle = edge
      ctx.globalAlpha = 0.5
      for (let k = 0; k < 3; k++) {
        const a = b.spin + k * 2.1
        ctx.beginPath()
        ctx.arc(b.x + Math.cos(a) * b.r * 0.55, b.y + Math.sin(a) * b.r * 0.55, Math.max(0.8, b.r * 0.06), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    // Dress up stacks: two balls get a face, three get arms, buttons, scarf and hat.
    function drawSnowmen() {
      for (const base of balls) {
        if (base.state !== 'rest' || base.on) continue
        const chain = [base]
        let cur = base
        for (;;) {
          const next = balls.find((o) => o.on === cur && o.state === 'rest')
          if (!next) break
          chain.push(next)
          cur = next
        }
        if (chain.length < 2) continue
        const head = chain[chain.length - 1]
        const r = head.r
        ctx.fillStyle = '#2b2b30'
        for (const sx of [-0.32, 0.18]) {
          ctx.beginPath(); ctx.arc(head.x + sx * r, head.y - r * 0.2, Math.max(1.2, r * 0.09), 0, Math.PI * 2); ctx.fill()
        }
        ctx.fillStyle = '#ff8a1f'
        ctx.beginPath()
        ctx.moveTo(head.x - r * 0.05, head.y - r * 0.02)
        ctx.lineTo(head.x + r * 0.75, head.y + r * 0.08)
        ctx.lineTo(head.x - r * 0.05, head.y + r * 0.16)
        ctx.fill()
        ctx.fillStyle = '#2b2b30'
        for (let k = 0; k < 5; k++) {
          const a = Math.PI * (0.25 + k * 0.125)
          ctx.beginPath(); ctx.arc(head.x - r * 0.05 + Math.cos(a) * r * 0.45, head.y + r * 0.05 + Math.sin(a) * r * 0.42, Math.max(0.8, r * 0.05), 0, Math.PI * 2); ctx.fill()
        }
        if (chain.length >= 3) {
          const mid = chain[chain.length - 2]
          for (let k = -1; k <= 1; k++) {
            ctx.beginPath(); ctx.arc(mid.x, mid.y + k * mid.r * 0.38, Math.max(1, mid.r * 0.07), 0, Math.PI * 2); ctx.fill()
          }
          ctx.strokeStyle = '#6b4423'
          ctx.lineWidth = Math.max(1.5, mid.r * 0.07)
          ctx.lineCap = 'round'
          for (const sx of [-1, 1]) {
            ctx.beginPath()
            ctx.moveTo(mid.x + sx * mid.r * 0.85, mid.y - mid.r * 0.15)
            ctx.lineTo(mid.x + sx * mid.r * 1.8, mid.y - mid.r * 0.75)
            ctx.moveTo(mid.x + sx * mid.r * 1.45, mid.y - mid.r * 0.5)
            ctx.lineTo(mid.x + sx * mid.r * 1.6, mid.y - mid.r * 0.95)
            ctx.stroke()
          }
          ctx.fillStyle = '#e23b3b'
          ctx.fillRect(mid.x - mid.r * 0.75, mid.y - mid.r - r * 0.05, mid.r * 1.5, r * 0.28)
          ctx.fillStyle = '#26262b'
          ctx.fillRect(head.x - r * 0.75, head.y - r * 0.92, r * 1.5, r * 0.18)
          ctx.fillRect(head.x - r * 0.48, head.y - r * 1.75, r * 0.96, r * 0.88)
        }
      }
    }

    // ---------- the plow ----------
    const underPlow = (x) => (plow.dragging || plow.auto) && x > plow.x - 4 && x < plow.x + PW + 4
    const bladeX = () => (plow.dir > 0 ? plow.x + PW : plow.x)
    function dumpLoad() {
      if (plow.load < 1) return
      const x = bladeX() + plow.dir * 14
      const was = plow.dragging
      plow.dragging = false
      if (x > 0 && x < w) addPile(x, plow.load * COL, 9)
      plow.dragging = was
      plow.load = 0
    }
    function movePlow(nx) {
      const dx = nx - plow.x
      if (Math.abs(dx) < 0.3) return
      // Moving against the blade backs up: no pushing, and the backup beeper.
      const back = (dx > 0 ? 1 : -1) !== plow.dir
      if (back && !plow.reversing) dumpLoad()
      plow.reversing = back
      plow.x = clamp(nx, -PW * 0.8, w - PW * 0.2)
      if (back) return
      // Everything under the plow gets pushed along in front of the blade.
      for (let i = 0; i < pile.length; i++) {
        const x = i * COL
        if (x > plow.x - 2 && x < plow.x + PW + 2 && pile[i] > 0) { plow.load += pile[i]; pile[i] = 0 }
      }
      for (const b of balls) {
        if (b.state === 'rest' && !b.on && b.x > plow.x - b.r && b.x < plow.x + PW + b.r) {
          plow.load += (Math.PI * b.r * b.r) / COL
          balls = balls.filter((o) => o !== b)
          detach(b)
        }
      }
      const bx = bladeX()
      if (bx > w + 30 || bx < -30) plow.load = 0 // pushed off-screen
    }
    function drawPlow(t) {
      const g = h
      ctx.save()
      ctx.translate(plow.x + PW / 2, 0)
      ctx.scale(plow.dir, 1)
      const mound = Math.min(85, Math.sqrt(plow.load) * 2.6)
      if (mound > 1.5) {
        ctx.fillStyle = snow
        ctx.strokeStyle = edge
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.ellipse(56 + mound * 0.45, g, mound * 1.05, mound, 0, Math.PI, 0)
        ctx.fill()
        ctx.stroke()
      }
      const box = (x, y, ww, hh, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, ww, hh, r); ctx.fill() }
      box(-56, g - 42, 82, 27, 7, '#f5b400')
      box(-44, g - 67, 36, 29, 7, '#f5b400')
      box(-39, g - 62, 26, 16, 4, '#bfe3ff')
      box(-33, g - 74, 13, 7, 3, Math.floor(t * 3) % 2 ? '#ff7a00' : '#ffd27a')
      ctx.fillStyle = '#555'
      ctx.fillRect(24, g - 31, 14, 5)
      ctx.fillStyle = '#ff6a13'
      ctx.beginPath()
      ctx.moveTo(38, g - 50)
      ctx.quadraticCurveTo(46, g - 30, 56, g - 2)
      ctx.lineTo(42, g - 2)
      ctx.quadraticCurveTo(34, g - 28, 30, g - 46)
      ctx.closePath()
      ctx.fill()
      for (const wx of [-38, 8]) {
        ctx.fillStyle = '#26262b'
        ctx.beginPath(); ctx.arc(wx, g - 12, 11.5, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#9a9aa2'
        ctx.beginPath(); ctx.arc(wx, g - 12, 4, 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
    }

    // ---------- pointer ----------
    const blocked = (el) => el?.closest?.('button, a, input, select, label, .goose, .layer, .top')
    function onDown(e) {
      if (e.button > 0) return
      const x = e.clientX
      const y = e.clientY
      samples = [{ x, y, t: performance.now() }]
      brushedPress = false
      if (x > plow.x && x < plow.x + PW && y > h - 80 && !e.target.closest?.('.layer')) {
        gesture = { kind: 'plow' }
        plow.dragging = true
        plow.auto = false
        plow.grab = x - plow.x
      } else {
        const ball = [...balls].reverse().find((b) => Math.hypot(b.x - x, b.y - y) < b.r + 8)
        if (ball && !e.target.closest?.('.layer')) {
          detach(ball)
          ball.on = null
          ball.state = 'held'
          gesture = { kind: 'ball', ball, ox: x - ball.x, oy: y - ball.y }
        } else if (!blocked(e.target) && y > ground(x) - 14 && pile[ci(x)] > 3) {
          gesture = { kind: 'pending', x, y }
        } else return
      }
      e.preventDefault()
      e.stopPropagation()
    }
    // Sweeping the pointer across the button's snow knocks it off; it tumbles
    // down into the drift, ready to plow or roll up.
    function brush(e) {
      const now = performance.now()
      const x = e.clientX
      const y = e.clientY
      const prev = lastPointer
      lastPointer = { x, y, t: now }
      if (!btn || !prev || gesture || now - prev.t > 120) return
      const vx = ((x - prev.x) / Math.max(8, now - prev.t)) * 1000
      const vy = ((y - prev.y) / Math.max(8, now - prev.t)) * 1000
      let moved = 0
      for (let i = 0; i < cap.length; i++) {
        if (cap[i] < 0.6) continue
        const cx = capX(i)
        const surface = capSurface(i)
        if (segDist(cx, surface - cap[i] / 2, prev.x, prev.y, x, y) > 12 + cap[i] / 2) continue
        const area = cap[i] * CAP_COL
        cap[i] = 0
        moved += area
        const side = cx < btn.cx ? -1 : 1
        clumps.push({
          x: cx, y: surface - area / CAP_COL / 2 - 4,
          vx: clamp(vx * 0.5, -500, 500) + side * rand(40, 110), vy: clamp(vy * 0.3, -160, 60) - rand(40, 140),
          r: rand(2, 3.6), area, loose: true,
        })
      }
      if (moved && e.buttons & 1) brushedPress = true
    }
    // A press that brushed snow shouldn't also start a practice session.
    function onClick(e) {
      if (brushedPress && e.target.closest?.('.practice-btn')) { e.preventDefault(); e.stopPropagation() }
      brushedPress = false
    }

    function onMove(e) {
      brush(e)
      if (!gesture) return
      const x = e.clientX
      const y = e.clientY
      samples.push({ x, y, t: performance.now() })
      if (samples.length > 6) samples.shift()
      if (gesture.kind === 'plow') movePlow(x - plow.grab)
      else if (gesture.kind === 'pending' && Math.hypot(x - gesture.x, y - gesture.y) > 7) {
        const got = takePile(x, Math.PI * 49)
        const ball = { x, y: ground(x) - 6, r: Math.max(4, Math.sqrt(got / Math.PI)), vx: 0, vy: 0, spin: 0, state: 'held', on: null }
        balls.push(ball)
        gesture = { kind: 'ball', ball, ox: 0, oy: 0 }
      } else if (gesture.kind === 'ball') {
        const b = gesture.ball
        const nx = clamp(x - gesture.ox, b.r, w - b.r)
        const floor = ground(nx) - b.r * 0.72
        const ny = Math.min(y - gesture.oy, floor)
        // Rolling along the drift picks up snow and grows the ball.
        if (ny >= floor - 3 && Math.abs(nx - b.x) > 0.5 && b.r < 48) {
          const got = takePile(nx, Math.abs(nx - b.x) * (3 + b.r * 0.45), Math.ceil(b.r / COL / 2) + 1)
          b.r = Math.min(48, Math.sqrt(b.r * b.r + got / Math.PI))
          b.spin += (nx - b.x) / b.r
        }
        b.x = nx
        b.y = ny
      }
      e.preventDefault()
    }
    function onUp() {
      if (!gesture) return
      const g = gesture
      gesture = null
      if (g.kind === 'plow') {
        plow.dragging = false
        plow.reversing = false
        dumpLoad()
        // A tap (no real drag) turns the plow round.
        if (samples.length < 3 || Math.abs(samples[samples.length - 1].x - samples[0].x) < 6) plow.dir *= -1
        return
      }
      if (g.kind === 'pending') {
        // Tap: toss a handful of snow in the air.
        const got = takePile(g.x, 260)
        for (let i = 0; i < 24; i++) clumps.push({ x: g.x + rand(-8, 8), y: ground(g.x) - 2, vx: rand(-140, 140), vy: rand(-620, -260), r: rand(1.4, 3), area: got / 24 })
        return
      }
      const b = g.ball
      const a = samples[0]
      const z = samples[samples.length - 1]
      const span = Math.max(0.016, (z.t - a.t) / 1000)
      const vx = clamp((z.x - a.x) / span, -1800, 1800)
      const vy = clamp((z.y - a.y) / span, -1800, 1800)
      if (Math.hypot(vx, vy) > 220) { b.state = 'fly'; b.placed = false; b.vx = vx; b.vy = vy; return }
      // Let go gently: it drops softly onto the drift, or onto a ball below it.
      const under = stackBelow(b)
      if (under && b.y + b.r > under.y - under.r - 30) { b.state = 'rest'; b.on = under; return }
      b.state = b.y + b.r * 0.72 >= ground(b.x) - 4 ? 'rest' : 'fly'
      b.placed = true
      b.vx = 0
      b.vy = 0
    }

    // ---------- frame ----------
    resize()
    readColors()
    const themeWatch = new MutationObserver(readColors)
    themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] })
    window.addEventListener('resize', resize)
    window.addEventListener('pointerdown', onDown, { capture: true })
    window.addEventListener('pointermove', onMove, { capture: true, passive: false })
    window.addEventListener('pointerup', onUp, { capture: true })
    window.addEventListener('pointercancel', onUp, { capture: true })
    window.addEventListener('click', onClick, { capture: true })

    let raf
    let last = performance.now()
    const frame = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000)
      const t = now / 1000
      last = now
      if (now - lastBtnRead > 400) { lastBtnRead = now; readButton() }
      ctx.clearRect(0, 0, w, h)

      // Falling snow lands on the button cap or the drift.
      ctx.fillStyle = snow
      for (const f of flakes) {
        f.y += f.vy * dt
        f.x += Math.sin(t * 0.7 + f.ph) * 14 * dt
        if (f.x < -5) f.x = w + 5
        if (f.x > w + 5) f.x = -5
        const onBtn = onButtonTop(f.x, f.y + f.r)
        if (onBtn !== false) { addCap(onBtn, f.r * 9); Object.assign(f, flake(false)) }
        else if (f.y + f.r >= ground(f.x)) { addPile(f.x, f.r * 24); Object.assign(f, flake(false)) }
        ctx.globalAlpha = 0.55 + f.r / 7
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      settle()
      settleCap()

      // The plow drives across by itself when the drift is deep and nobody is steering.
      if (!plow.dragging) {
        if (!plow.auto && pile.some((v) => v > max)) {
          plow.auto = true
          plow.reversing = false
          plow.dir = plow.x + PW / 2 < w / 2 ? 1 : -1
        }
        if (plow.auto) {
          movePlow(plow.x + plow.dir * 150 * dt)
          if ((plow.dir > 0 && plow.x >= w - PW * 0.25) || (plow.dir < 0 && plow.x <= -PW * 0.75)) { plow.auto = false; plow.load = 0 }
        }
      }

      // Engine sound follows the plow's speed and load; it idles while held
      // and shuts off shortly after the plow stops.
      plowSpeed += (Math.abs(plow.x - plowLastX) / Math.max(dt, 0.001) - plowSpeed) * Math.min(1, dt * 8)
      plowLastX = plow.x
      const plowActive = plow.dragging || plow.auto
      if (plowActive) {
        plowIdle = 0
        engine ??= plowEngine()
      } else plowIdle += dt
      if (engine) {
        engine.set(plowSpeed, plow.load)
        engine.reversing(plow.reversing && plow.dragging && plowSpeed > 8)
        if (plowIdle > 0.6) { engine.stop(); engine = null }
      }

      drawLights(t)

      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let i = 0; i < pile.length; i++) ctx.lineTo(i * COL, h - pile[i])
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = snow
      ctx.fill()
      ctx.strokeStyle = edge
      ctx.lineWidth = 1.2
      ctx.stroke()

      // Snow on the button: only where there is some, so a bare button shows no line.
      if (btn) {
        let i = 0
        while (i < cap.length) {
          if (cap[i] < 0.4) { i++; continue }
          let j = i
          while (j + 1 < cap.length && cap[j + 1] >= 0.4) j++
          ctx.beginPath()
          ctx.moveTo(capX(i), capSurface(i))
          for (let k = i; k <= j; k++) ctx.lineTo(capX(k), capSurface(k) - cap[k])
          ctx.lineTo(capX(j), capSurface(j))
          for (let k = j; k >= i; k--) ctx.lineTo(capX(k), capSurface(k) + 1)
          ctx.closePath()
          ctx.fillStyle = snow
          ctx.fill()
          ctx.beginPath()
          for (let k = i; k <= j; k++) (k === i ? ctx.moveTo : ctx.lineTo).call(ctx, capX(k), capSurface(k) - cap[k])
          ctx.strokeStyle = edge
          ctx.lineWidth = 1
          ctx.stroke()
          i = j + 1
        }
      }

      for (const b of balls) updateBall(b, dt, t)
      for (const b of balls) if (b.state !== 'held') drawBall(b)
      drawSnowmen()
      drawPlow(t)

      // Loose clumps fall, then join the cap or the drift.
      ctx.fillStyle = snow
      clumps = clumps.filter((k) => {
        const kx = k.x
        const ky = k.y
        k.vy += G * dt
        k.x += k.vx * dt
        k.y += k.vy * dt
        if (k.x < -10 || k.x > w + 10) return false
        if (hitBulbs(kx, ky, k.x, k.y, k.r + 10, k.vx, t)) { addPile(k.x, k.area, 2); return false }
        const onBtn = k.vy > 0 && !k.loose ? onButtonTop(k.x, k.y) : false
        if (onBtn !== false) { addCap(onBtn, k.area); return false }
        if (k.y >= ground(k.x)) { addPile(k.x, k.area, 2); return false }
        ctx.beginPath()
        ctx.arc(k.x, k.y, k.r, 0, Math.PI * 2)
        ctx.fill()
        return true
      })

      // Knocked-off bulbs tumble down and shatter.
      fallingBulbs = fallingBulbs.filter((fb) => {
        fb.vy += G * dt
        fb.x += fb.vx * dt
        fb.y += fb.vy * dt
        fb.rot += fb.vr * dt
        if (fb.y >= ground(fb.x) - 8 || onButtonTop(fb.x, fb.y) !== false) { shatterGlass(fb.x, fb.y, fb.color); return false }
        ctx.save()
        ctx.translate(fb.x, fb.y)
        ctx.rotate(fb.rot)
        ctx.translate(0, -10 * fb.size)
        ctx.fillStyle = '#3a3a40'
        ctx.fillRect(-3 * fb.size, 0, 6 * fb.size, 5 * fb.size)
        drawBulb(fb.color, fb.size, 0.9)
        ctx.restore()
        return true
      })
      shards = shards.filter((s) => {
        s.vy += G * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.rot += s.vr * dt
        if (s.y > ground(s.x)) { s.y = ground(s.x); s.vx *= 0.5; s.vy *= -0.25; s.vr *= 0.5 }
        s.life -= dt
        if (s.life <= 0) return false
        ctx.save()
        ctx.globalAlpha = Math.min(1, s.life)
        ctx.translate(s.x, s.y)
        ctx.rotate(s.rot)
        ctx.fillStyle = s.color
        ctx.beginPath()
        ctx.moveTo(0, -s.s)
        ctx.lineTo(s.s * 0.8, s.s * 0.7)
        ctx.lineTo(-s.s * 0.7, s.s * 0.5)
        ctx.fill()
        ctx.restore()
        return true
      })

      const held = balls.find((b) => b.state === 'held')
      if (held) drawBall(held)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      engine?.stop()
      themeWatch.disconnect()
      root.classList.remove('snow-on')
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointerdown', onDown, { capture: true })
      window.removeEventListener('pointermove', onMove, { capture: true })
      window.removeEventListener('pointerup', onUp, { capture: true })
      window.removeEventListener('pointercancel', onUp, { capture: true })
      window.removeEventListener('click', onClick, { capture: true })
    }
  }, [])

  return <canvas ref={canvas} className="snow" aria-hidden="true" />
}
