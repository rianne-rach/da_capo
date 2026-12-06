import { useEffect, useRef, useState } from 'react'

// December decorations for the home screen: falling snow that drifts up along
// the bottom, a snowplow that clears it, and a string of lights.

export const isWinter = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)

const COL = 4 // width of one snow column in px
const PLOW_SPEED = 150

export default function Winter() {
  return (
    <>
      <Snow />
      <Lights />
    </>
  )
}

function Snow() {
  const canvas = useRef(null)

  useEffect(() => {
    const c = canvas.current
    const ctx = c.getContext('2d')
    let w, h, pile, flakes, max
    let plow = null
    let snowColor = '#fff'
    let edgeColor = 'rgba(0,0,0,.1)'

    function resize() {
      const dpr = window.devicePixelRatio || 1
      w = window.innerWidth
      h = window.innerHeight
      c.width = w * dpr
      c.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      max = Math.min(110, h * 0.16)
      const old = pile
      pile = new Float32Array(Math.ceil(w / COL) + 2)
      if (old) pile.set(old.subarray(0, Math.min(pile.length, old.length)))
      else pile.forEach((_, i) => { pile[i] = 6 + Math.sin(i / 9) * 3 + Math.random() * 2 })
      const count = Math.min(150, Math.round(w / 9))
      flakes = Array.from({ length: count }, () => flake(true))
    }
    // The canvas's CSS colour follows the theme; read it back as a real colour.
    function readColors() {
      const cs = getComputedStyle(c)
      snowColor = cs.color
      edgeColor = cs.outlineColor
    }
    function flake(anywhere) {
      const r = 1 + Math.random() * 2.6
      return { x: Math.random() * w, y: anywhere ? Math.random() * h : -6, r, vy: 18 + r * 13, phase: Math.random() * 6.3 }
    }
    const heightAt = (x) => pile[Math.max(0, Math.min(pile.length - 1, Math.round(x / COL)))]

    // A landed flake adds a little snow to its column and its neighbours.
    function land(x, r) {
      const i = Math.round(x / COL)
      const amt = r * 24
      ;[[-4, 0.03], [-3, 0.06], [-2, 0.1], [-1, 0.15], [0, 0.32], [1, 0.15], [2, 0.1], [3, 0.06], [4, 0.03]].forEach(([d, k]) => {
        const j = i + d
        if (j >= 0 && j < pile.length && !(plow && j * COL < plow.x + 90)) pile[j] = Math.min(max * 1.1, pile[j] + (amt * k) / COL)
      })
    }
    // Let steep steps slump so the drift stays smooth.
    function settle() {
      for (let i = 0; i < pile.length - 1; i++) {
        const diff = pile[i] - pile[i + 1]
        if (Math.abs(diff) > 2.5) {
          const move = diff * 0.25
          pile[i] -= move
          pile[i + 1] += move
        }
      }
    }

    const startPlow = () => { if (!plow) plow = { x: -130, col: 0, load: 0 } }

    function drawPlow(p, t) {
      const x = p.x
      const g = h
      // Pushed snow in front of the blade.
      const mound = Math.min(75, Math.sqrt(p.load) * 2.4)
      if (mound > 1) {
        ctx.fillStyle = snowColor
        ctx.beginPath()
        ctx.ellipse(x + 112 + mound * 0.5, g, mound * 1.1, mound, 0, Math.PI, 0)
        ctx.fill()
        ctx.strokeStyle = edgeColor
        ctx.stroke()
      }
      // Body and cab.
      ctx.fillStyle = '#f5b400'
      roundRect(x, g - 40, 80, 26, 6)
      roundRect(x + 12, g - 64, 34, 28, 6)
      ctx.fillStyle = '#bfe3ff'
      roundRect(x + 17, g - 59, 24, 15, 3)
      // Flashing roof light.
      ctx.fillStyle = Math.floor(t * 3) % 2 ? '#ff7a00' : '#ffcf70'
      roundRect(x + 23, g - 70, 12, 6, 3)
      // Blade arm and angled blade.
      ctx.fillStyle = '#555'
      ctx.fillRect(x + 78, g - 30, 14, 5)
      ctx.fillStyle = '#ff6a13'
      ctx.beginPath()
      ctx.moveTo(x + 92, g - 48)
      ctx.lineTo(x + 104, g - 44)
      ctx.lineTo(x + 108, g - 2)
      ctx.lineTo(x + 94, g - 2)
      ctx.closePath()
      ctx.fill()
      // Wheels.
      for (const wx of [x + 18, x + 62]) {
        ctx.fillStyle = '#26262b'
        ctx.beginPath(); ctx.arc(wx, g - 12, 11, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#9a9aa2'
        ctx.beginPath(); ctx.arc(wx, g - 12, 4, 0, Math.PI * 2); ctx.fill()
      }
    }
    function roundRect(x, y, rw, rh, r) {
      ctx.beginPath()
      ctx.roundRect(x, y, rw, rh, r)
      ctx.fill()
    }

    resize()
    readColors()
    const onResize = () => resize()
    window.addEventListener('resize', onResize)
    const themeWatch = new MutationObserver(readColors)
    themeWatch.observe(document.documentElement, { attributes: true })

    // Tapping the drift calls the plow early.
    const onTap = (e) => {
      if (heightAt(e.clientX) > 8 && e.clientY > h - heightAt(e.clientX) - 10) startPlow()
    }
    window.addEventListener('pointerdown', onTap)

    let raf
    let last = performance.now()
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      const t = now / 1000
      last = now
      ctx.clearRect(0, 0, w, h)

      ctx.fillStyle = snowColor
      for (const f of flakes) {
        f.y += f.vy * dt
        f.x += Math.sin(t * 0.7 + f.phase) * 14 * dt
        if (f.x < -5) f.x = w + 5
        if (f.x > w + 5) f.x = -5
        if (f.y + f.r >= h - heightAt(f.x)) {
          land(f.x, f.r)
          Object.assign(f, flake(false))
        }
        ctx.globalAlpha = 0.55 + f.r / 7
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      settle(); settle(); settle()

      if (plow) {
        plow.x += PLOW_SPEED * dt
        while (plow.col < pile.length && plow.col * COL < plow.x + 108) {
          plow.load += pile[plow.col]
          pile[plow.col] = 0
          plow.col++
        }
        if (plow.x > w + 40) plow = null
      } else if (pile.some((v) => v > max)) startPlow()

      // The drift.
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let i = 0; i < pile.length; i++) ctx.lineTo(i * COL, h - pile[i])
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fillStyle = snowColor
      ctx.fill()
      ctx.strokeStyle = edgeColor
      ctx.lineWidth = 1.2
      ctx.stroke()

      if (plow) drawPlow(plow, t)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointerdown', onTap)
      themeWatch.disconnect()
    }
  }, [])

  return <canvas ref={canvas} className="snow" aria-hidden="true" />
}

const BULB_COLORS = ['#ff3b30', '#34c759', '#ffcc00', '#0a84ff', '#ff6fb5', '#ff9f0a']

function Lights() {
  const [top, setTop] = useState(60)
  const [count, setCount] = useState(10)
  const [colors, setColors] = useState({})

  useEffect(() => {
    const measure = () => {
      setTop(document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60)
      setCount(Math.max(6, Math.round(window.innerWidth / 56)))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const seg = 100 / count
  const wire = Array.from({ length: count }, (_, i) => `Q ${(i + 0.5) * seg} 16 ${(i + 1) * seg} 2`).join(' ')
  const colorOf = (i) => BULB_COLORS[(colors[i] ?? i) % BULB_COLORS.length]

  return (
    <div className="lights" style={{ top }} aria-hidden="true">
      <svg viewBox="0 0 100 20" preserveAspectRatio="none"><path d={`M 0 2 ${wire}`} /></svg>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="bulb"
          style={{ left: `${(i + 0.5) * seg}%`, '--bulb': colorOf(i), animationDelay: `${(i * 0.37) % 2}s` }}
          onPointerDown={() => setColors({ ...colors, [i]: (colors[i] ?? i) + 1 })}
        />
      ))}
    </div>
  )
}
