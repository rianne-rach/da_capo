import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { scene as shared } from '../scene.js'
import { gooseSound } from '../sfx.js'

// The home-screen goose, modelled in 3-D (three.js) so he has real depth,
// lighting and a shadow. He's a round blue goose with a long S-neck and thin
// ink legs (after Notability's goose). He walks with planted feet, swims
// sitting low in the water with ink ripple rings, dives head-first through
// a puddle and pops up from another, pecks, honks, and plays peek-a-boo
// behind the Practice button. Tap him and he turns to look at you; pick him
// up and he flaps.
//
// His pose is a set of springs eased every frame (tilt, neck, head turn,
// wings...), so moves flow into each other. React only re-renders for the
// small splash effects; everything else is written straight to the scene.

const W = 250 // canvas size, px (square)
const VIEW = 3.5 // world units across the canvas
const PPU = W / VIEW
const CAM_Y = 1.15
const DEG = Math.PI / 180
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const lerp = (a, b, t) => a + (b - a) * t
const IDLE_FACES = ['content', 'happy', 'sleepy', 'smug', 'curious', 'content', 'neutral']

// Neck and head positions in the body's side plane (x forward, y up).
const NECK_BASE = [0.5, 1.22]
const HEAD_REST = [0.8, 2.02]
const HEAD_UP = [0.94, 2.42]
const HEAD_PECK = [1.1, 0.34]
const HIP_Y = 0.56
const STRIDE = 0.15
const SWIM_DEPTH = 0.78

// [stiffness, damping]: lower damping overshoots more.
const SPRINGS = {
  tilt: [120, 13], lift: [170, 15], neck: [70, 10], peck: [70, 12], headTilt: [90, 11], turn: [70, 12],
  wing: [200, 17], beak: [380, 24], swim: [40, 12], squash: [240, 14], yaw: [60, 11], gait: [30, 10],
  hop: [60, 12], pond: [50, 12],
}
const REST = { tilt: 0, lift: 0, neck: 0, peck: 0, headTilt: 0, turn: 0, wing: 0, beak: 0, swim: 0, squash: 1, gait: 0, hop: 0, pond: 0 }

// Eyes, brows and cheeks for each expression.
const FACES = {
  content: { open: 1, size: 1, smile: true },
  neutral: { open: 1, size: 1, brow: [0, 0] },
  happy: { open: 0.3, size: 1, brow: [-0.15, 0.02], blush: true, smile: true },
  curious: { open: 1, size: 1.18, brow: [-0.4, 0.05] },
  angry: { open: 0.85, size: 1, brow: [0.5, -0.01] },
  surprised: { open: 1, size: 1.32, brow: [-0.1, 0.07] },
  sleepy: { open: 0.14, size: 1, brow: [0, -0.01] },
  smug: { open: 0.5, size: 1, brow: [-0.25, 0.04], smile: true },
  dizzy: { open: 1, size: 0.9, brow: [0.2, 0.02], dizzy: true },
  squawk: { open: 1, size: 1.3, brow: [-0.45, 0.05] },
}

function bounds(groundPx) {
  const top = document.querySelector('.top')?.getBoundingClientRect().bottom ?? 60
  return { minX: -40, maxX: window.innerWidth - W + 40, minY: top - 30, maxY: window.innerHeight - groundPx - 8 }
}
const buttonRect = () => document.querySelector('.practice-btn')?.getBoundingClientRect()

function buildGoose() {
  const water = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02) // clip anything below the water line
  const clip = { clippingPlanes: [water], clipShadows: true }
  const M = {
    body: new THREE.MeshStandardMaterial({ color: 0x4a93ff, roughness: 0.5, ...clip }),
    wing: new THREE.MeshStandardMaterial({ color: 0x3a82f2, roughness: 0.55, ...clip }),
    beak: new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.35, ...clip }),
    ink: new THREE.MeshStandardMaterial({ color: 0x1b1d24, roughness: 0.45, ...clip }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff, ...clip }),
    blush: new THREE.MeshBasicMaterial({ color: 0xff8fab, transparent: true, opacity: 0.6, ...clip }),
    red: new THREE.MeshStandardMaterial({ color: 0xe23b3b, roughness: 0.6, ...clip }),
    fluff: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, ...clip }),
  }
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = shadow
    return m
  }
  const root = new THREE.Group()
  const yawG = new THREE.Group()
  const pitchG = new THREE.Group()
  root.add(yawG)
  yawG.add(pitchG)

  // Body: a round, slightly long egg with a perky tail.
  const body = mesh(new THREE.SphereGeometry(0.55, 40, 28), M.body)
  body.scale.set(1.28, 0.92, 0.88)
  body.position.set(0, 1, 0)
  pitchG.add(body)
  const tail = mesh(new THREE.ConeGeometry(0.2, 0.44, 20), M.body)
  tail.position.set(-0.72, 1.17, 0)
  tail.rotation.z = 2.25
  pitchG.add(tail)

  // Wings hinge at the shoulder and swing up and out when he flaps.
  const wings = [1, -1].map((side) => {
    const pivot = new THREE.Group()
    pivot.position.set(0.24, 1.2, side * 0.43)
    const w = mesh(new THREE.SphereGeometry(0.45, 28, 18), M.wing)
    w.scale.set(1.05, 0.42, 0.14)
    w.position.set(-0.38, -0.08, 0)
    w.rotation.z = 0.16
    pivot.add(w)
    pitchG.add(pivot)
    return { pivot, side }
  })

  // Neck: overlapping spheres placed along an S-curve every frame.
  const neck = Array.from({ length: 26 }, (_, i) => {
    const s = mesh(new THREE.SphereGeometry(lerp(0.17, 0.135, i / 25), 20, 14), M.body)
    pitchG.add(s)
    return s
  })

  const head = new THREE.Group()
  pitchG.add(head)
  head.add(mesh(new THREE.SphereGeometry(0.25, 32, 24), M.body))
  const beakTop = new THREE.Group()
  beakTop.position.set(0.22, -0.01, 0)
  beakTop.scale.set(1, 0.68, 0.85)
  const upper = mesh(new THREE.ConeGeometry(0.12, 0.4, 20), M.beak)
  upper.rotation.z = -Math.PI / 2
  upper.position.x = 0.17
  beakTop.add(upper)
  head.add(beakTop)
  const jaw = new THREE.Group()
  jaw.position.set(0.2, -0.06, 0)
  jaw.scale.set(1, 0.55, 0.8)
  const lower = mesh(new THREE.ConeGeometry(0.095, 0.32, 18), M.beak)
  lower.rotation.z = -Math.PI / 2
  lower.position.x = 0.14
  jaw.add(lower)
  head.add(jaw)

  const faceParts = [1, -1].map((side) => {
    const eye = new THREE.Group()
    eye.position.set(0.1, 0.08, side * 0.2)
    const ball = mesh(new THREE.SphereGeometry(0.062, 16, 12), M.ink, false)
    ball.scale.z = 0.55
    const glint = mesh(new THREE.SphereGeometry(0.016, 8, 6), M.shine, false)
    glint.position.set(0.022, 0.026, side * 0.03)
    eye.add(ball, glint)
    const brow = mesh(new THREE.CapsuleGeometry(0.014, 0.085, 4, 8), M.ink, false)
    brow.rotation.z = Math.PI / 2
    const browG = new THREE.Group()
    browG.position.set(0.09, 0.17, side * 0.19)
    browG.add(brow)
    const blush = mesh(new THREE.CircleGeometry(0.048, 16), M.blush, false)
    blush.position.set(0.05, -0.05, side * 0.236)
    blush.rotation.y = side > 0 ? 0 : Math.PI
    const smile = mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI * 0.55), M.ink, false)
    smile.position.set(0.17, -0.06, side * 0.18)
    smile.rotation.set(0, side > 0 ? 0 : Math.PI, Math.PI * 1.15)
    head.add(eye, browG, blush, smile)
    return { eye, browG, blush, smile }
  })

  // Santa hat (shown at Christmas).
  const hat = new THREE.Group()
  hat.position.set(-0.02, 0.2, 0)
  hat.rotation.z = 0.4
  const cone = mesh(new THREE.ConeGeometry(0.2, 0.42, 24), M.red)
  cone.position.y = 0.2
  const brim = mesh(new THREE.TorusGeometry(0.19, 0.055, 10, 24), M.fluff)
  brim.rotation.x = Math.PI / 2
  const pom = mesh(new THREE.SphereGeometry(0.065, 12, 10), M.fluff)
  pom.position.set(0, 0.43, 0)
  hat.add(cone, brim, pom)
  hat.visible = false
  head.add(hat)

  // Legs: thigh and shin segments posed by simple IK, with webbed feet.
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10)
  const footShape = new THREE.Shape()
  footShape.moveTo(-0.05, 0)
  footShape.lineTo(0.17, -0.07)
  footShape.lineTo(0.15, 0)
  footShape.lineTo(0.17, 0.07)
  footShape.closePath()
  const footGeo = new THREE.ExtrudeGeometry(footShape, { depth: 0.02, bevelEnabled: false })
  footGeo.rotateX(Math.PI / 2)
  const legs = [-1, 1].map((side) => {
    const upperLeg = mesh(unitCyl, M.ink)
    const lowerLeg = mesh(unitCyl, M.ink)
    const knee = mesh(new THREE.SphereGeometry(0.032, 10, 8), M.ink)
    const foot = mesh(footGeo, M.ink)
    pitchG.add(upperLeg, lowerLeg, knee, foot)
    return { upperLeg, lowerLeg, knee, foot, side }
  })

  // Water: a pale pond with ink ripple rings (Notability-style), at the water line.
  const waterG = new THREE.Group()
  const pond = new THREE.Mesh(new THREE.CircleGeometry(0.85, 48), new THREE.MeshBasicMaterial({ color: 0x9ccaff, transparent: true, opacity: 0.4, depthWrite: false }))
  pond.rotation.x = -Math.PI / 2
  waterG.add(pond)
  const rings = Array.from({ length: 3 }, () => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x1b1d24, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }))
    r.rotation.x = -Math.PI / 2
    waterG.add(r)
    return r
  })
  waterG.position.y = 0.005
  waterG.visible = false

  return { root, yawG, pitchG, wings, neck, head, jaw, faceParts, hat, legs, waterG, pond, rings }
}

// Point a unit cylinder from a to b with the given radius.
const UP = new THREE.Vector3(0, 1, 0)
const tmp = new THREE.Vector3()
function segment(m, a, b, r) {
  tmp.subVectors(b, a)
  const len = tmp.length()
  m.position.addVectors(a, b).multiplyScalar(0.5)
  m.scale.set(r, len, r)
  m.quaternion.setFromUnitVectors(UP, tmp.normalize())
}

export default function Goose({ hat, sound = true }) {
  const root = useRef(null)
  const canvas = useRef(null)
  const st = useRef(null)
  const parts = useRef(null)
  const timers = useRef([])
  const soundOn = useRef(sound)
  const hatOn = useRef(hat)
  const [mode, setModeState] = useState('walk')
  const [splashes, setSplashes] = useState([])

  useEffect(() => { soundOn.current = sound }, [sound])
  useEffect(() => {
    hatOn.current = hat
    if (parts.current) parts.current.hat.visible = !!hat
  }, [hat])

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // ---------- 3-D scene ----------
    const renderer = new THREE.WebGLRenderer({ canvas: canvas.current, alpha: true, antialias: true })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.setSize(W, W, false)
    renderer.localClippingEnabled = true
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const scene3 = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW / 2, -VIEW / 2, 0.1, 50)
    camera.position.set(0, CAM_Y + 1.8, 6)
    camera.lookAt(0, CAM_Y, 0)
    scene3.add(new THREE.HemisphereLight(0xffffff, 0x7080a8, 1.15))
    const sun = new THREE.DirectionalLight(0xffffff, 1.7)
    sun.position.set(-0.8, 6, 2.2)
    sun.castShadow = true
    sun.shadow.mapSize.set(512, 512)
    Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 15 })
    sun.shadow.radius = 5
    scene3.add(sun)
    const rim = new THREE.DirectionalLight(0xbfe0ff, 0.6)
    rim.position.set(2, 2, -3)
    scene3.add(rim)
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.22 })
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), shadowMat)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene3.add(ground)
    const G = (parts.current = buildGoose())
    G.hat.visible = !!hatOn.current
    scene3.add(G.root, G.waterG)
    const groundPx = (() => { const v = new THREE.Vector3(0, 0, 0).project(camera); return (1 - (v.y + 1) / 2) * W })()

    // ---------- state ----------
    const s = (st.current = {
      x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, speed: 60, dir: 1, mode: 'walk', phase: 0, face: 'content',
      pose: { ...REST, yaw: -0.45, v: {} }, target: { ...REST, yaw: -0.45 }, drag: null, swimUntil: 0,
      flapping: false, kicking: false, blink: 0, nextBlink: 2, puddleX: null,
    })
    const later = (ms, fn) => timers.current.push(setTimeout(fn, ms))
    const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = [] }
    const setMode = (m) => { s.mode = m; setModeState(m) }
    const setFace = (f) => { s.face = f }
    // Sounds stay small: his own honks are quiet, reactions slightly louder.
    const say = (kind, volume) => soundOn.current && gooseSound(kind, { volume })
    const aim = (patch) => Object.assign(s.target, patch)
    const kick = (key, v) => { s.pose.v[key] = (s.pose.v[key] ?? 0) + v }
    const feetPage = () => ({ x: s.x + W / 2 + s.pose.hop * PPU, y: s.y + groundPx })
    const goTo = (x, y, speed) => { s.tx = x; s.ty = y; s.speed = speed }

    function splash(x, y, n = 10) {
      const id = Math.random()
      setSplashes((l) => [...l, { id, x, y, drops: Array.from({ length: n }, () => ({ dx: rand(-40, 40), dy: rand(-46, -16), r: rand(3, 5) })) }])
      later(800, () => setSplashes((l) => l.filter((q) => q.id !== id)))
    }

    // ---------- behaviours ----------
    function walk(speed = rand(40, 58)) {
      if (still) return idle()
      const b = bounds(groundPx)
      goTo(rand(b.minX, b.maxX), rand(b.minY, b.maxY), speed)
      aim({ ...REST })
      setFace(pick(['content', 'happy', 'content']))
      setMode('walk')
    }

    function idle() {
      setMode('idle')
      aim({ ...REST })
      const look = (n) => {
        if (s.mode !== 'idle') return
        setFace(pick(IDLE_FACES))
        aim({ turn: Math.random() < 0.4 ? 1 : 0, headTilt: rand(-12, 10), neck: Math.random() < 0.3 ? 0.3 : 0 })
        if (n > 0) later(rand(1300, 2300), () => look(n - 1))
        else later(rand(800, 1400), () => { aim({ turn: 0 }); if (s.mode === 'idle') walk() })
      }
      look(Math.floor(rand(1, 4)))
    }

    function peck() {
      setMode('peck')
      setFace(pick(['content', 'happy']))
      const times = Math.floor(rand(2, 4))
      for (let i = 0; i < times; i++) {
        later(300 + i * 1050, () => aim({ peck: 1 }))
        later(820 + i * 1050, () => aim({ peck: 0 }))
      }
      later(700 + times * 1050, () => s.mode === 'peck' && (Math.random() < 0.4 ? idle() : walk()))
    }

    function honk(loud, then = walk) {
      setMode('honk')
      // Either stretch tall to honk, or square up to you, wings out.
      if (Math.random() < 0.5) { setFace(pick(['happy', 'smug'])); aim({ neck: 1, tilt: -8, headTilt: -10, turn: 0, wing: 0.2 }) }
      else { setFace('angry'); aim({ neck: -0.3, tilt: 8, turn: 1, wing: 1 }) }
      const times = Math.random() < 0.5 ? 2 : 1
      for (let i = 0; i < times; i++) {
        later(420 + i * 380, () => { aim({ beak: 1 }); kick('lift', 0.9) })
        later(620 + i * 380, () => aim({ beak: 0 }))
      }
      if (loud || Math.random() < 0.5) later(420, () => say('honk', loud ? 0.1 : 0.05))
      later(900 + times * 380, () => { aim({ neck: 0, tilt: 0, headTilt: 0, wing: 0, turn: 0 }); if (s.mode === 'honk') later(400, then) })
    }

    function swim() {
      if (still) return idle()
      setMode('swim')
      setFace('happy')
      aim({ ...REST, swim: 1, pond: 1 })
      s.swimUntil = performance.now() + rand(7000, 12000)
      nextSwim()
    }
    function nextSwim() {
      const b = bounds(groundPx)
      goTo(clamp(s.x + rand(-170, 170), b.minX, b.maxX), clamp(s.y + rand(-90, 90), b.minY, b.maxY), 24)
      if (Math.random() < 0.4) setFace(pick(['happy', 'sleepy', 'smug', 'content']))
      if (Math.random() < 0.3) { aim({ turn: 1 }); later(1600, () => aim({ turn: 0 })) }
    }
    function leaveWater() {
      setMode('leaving')
      aim({ swim: 0, pond: 0 })
      kick('lift', 3)
      setFace('happy')
      later(700, walk)
    }

    // Dive: a puddle opens just ahead; he hops in head-first and is gone,
    // then pops up out of a new puddle somewhere else.
    function dive() {
      if (still) return idle()
      setMode('dive')
      setFace('smug')
      aim({ ...REST, turn: 1 })
      s.puddleX = s.dir * 0.62
      later(250, () => aim({ pond: 1 }))
      later(800, () => { aim({ turn: 0, hop: s.puddleX }); setFace('happy'); kick('lift', 4.2) })
      later(1350, () => {
        setMode('under')
        s.kicking = true
        aim({ tilt: 78, lift: -2.8, neck: 0.5 })
        const f = feetPage()
        splash(f.x, f.y)
      })
      later(2150, () => { setMode('hidden'); s.kicking = false; aim({ pond: 0 }) })
      later(2900, () => {
        const b = bounds(groundPx)
        s.x = rand(b.minX, b.maxX)
        s.y = rand(b.minY + 40, b.maxY)
        s.vx = s.vy = 0
        Object.assign(s.pose, { hop: 0, lift: -2.8, tilt: -30, neck: 0.8 })
        s.target.hop = 0
        s.pose.v = {}
        s.puddleX = 0
        aim({ pond: 1 })
        later(500, () => {
          setMode('under')
          setFace('surprised')
          aim({ ...REST, pond: 1, turn: 1 })
          const f = feetPage()
          splash(f.x, f.y, 12)
        })
        later(1300, () => { setMode('shake'); setFace('happy'); kick('headTilt', 300) })
        later(1600, () => kick('headTilt', -340))
        later(2200, () => { aim({ turn: 0 }); walk(); later(900, () => aim({ pond: 0 })) })
      })
    }

    // Peek-a-boo with the Practice button.
    function hide() {
      const r = buttonRect()
      if (!r || still) return walk()
      setMode('hiding')
      setFace('smug')
      aim({ ...REST })
      s.hx = r.left + r.width / 2 - W / 2
      s.hy = r.top + r.height / 2 - groundPx + 0.9 * PPU
      s.btnR = r.width / 2
      goTo(s.hx, s.hy, 70)
    }
    function peekSequence(n) {
      if (s.mode !== 'peek') return
      const side = pick(['left', 'right', 'top', 'right', 'left'])
      const R = s.btnR
      setFace(pick(['curious', 'smug', 'happy', 'curious']))
      if (side === 'top') {
        aim({ turn: 1, neck: 1, headTilt: rand(-14, 14) })
        s.px = s.hx
        s.py = s.hy - (R - 46)
      } else {
        const d = side === 'right' ? 1 : -1
        s.dir = d
        aim({ turn: 1, neck: 0.2, headTilt: d * rand(10, 22), tilt: 10 })
        s.px = s.hx + d * (R - 4)
        s.py = s.hy
      }
      later(rand(1400, 2200), () => {
        if (s.mode !== 'peek') return
        if (Math.random() < 0.5) setFace('happy')
        aim({ turn: 0, neck: 0, headTilt: 0, tilt: 0 })
        s.px = s.hx
        s.py = s.hy
        if (n > 1) later(rand(900, 1600), () => peekSequence(n - 1))
        else later(1100, () => { if (s.mode === 'peek') walk(52) })
      })
    }

    function decide() {
      const r = Math.random()
      if (r < 0.2) idle()
      else if (r < 0.32) peck()
      else if (r < 0.44) honk(false)
      else if (r < 0.6) swim()
      else if (r < 0.72) dive()
      else if (r < 0.9) hide()
      else walk()
    }

    // ---------- interaction hooks ----------
    const resume = () => { if (s.target.swim > 0.5) { setMode('swim'); nextSwim() } else walk() }
    s.onTap = () => {
      clearTimers()
      setMode('curious')
      setFace('curious')
      aim({ ...REST, swim: s.target.swim, pond: s.target.pond, turn: 1, headTilt: -16, tilt: -4 })
      kick('lift', 2)
      say('question', 0.08)
      later(1800, () => {
        if (Math.random() < 0.4 && s.target.swim < 0.5) { aim({ turn: 0 }); honk(true) }
        else { setFace(pick(['smug', 'happy'])); later(900, () => { aim({ turn: 0, headTilt: 0 }); later(300, resume) }) }
      })
    }
    s.onPickUp = () => {
      clearTimers()
      setMode('held')
      setFace('squawk')
      aim({ ...REST, turn: 0.6 })
      s.flapping = true
      say('squawk', 0.08)
      let left = 2
      const loop = () => {
        if (s.mode !== 'held' || left-- <= 0) return
        say('squawk', 0.05)
        aim({ beak: 1 })
        later(150, () => aim({ beak: 0 }))
        later(rand(1500, 2200), loop)
      }
      later(1600, loop)
    }
    s.onDrop = () => {
      s.flapping = false
      setMode('landed')
      setFace('angry')
      aim({ ...REST, turn: 1 })
      s.pose.squash = 0.8
      later(600, () => { say('huff', 0.06); kick('tilt', -110) })
      later(1300, () => honk(true))
    }
    s.onHit = (vx) => {
      if (['hidden', 'under', 'held', 'hiding', 'peek'].includes(s.mode)) return
      clearTimers()
      setMode('dizzy')
      setFace('dizzy')
      aim({ ...REST, swim: s.target.swim, pond: s.target.pond, turn: 0.6 })
      kick('tilt', clamp(vx, -900, 900) * 0.4)
      s.pose.squash = 0.82
      say('squawk', 0.08)
      later(1700, () => { setFace('angry'); aim({ neck: 0.4, turn: 1 }) })
      later(2400, () => { aim({ turn: 0 }); honk(true, () => walk(80)) })
    }

    shared.goose = {
      hitTest: (x, y, r) => {
        if (['hidden', 'under', 'hiding', 'peek'].includes(s.mode)) return false
        const cx = s.x + W / 2 + s.pose.hop * PPU
        const cy = s.y + groundPx - (1 + s.pose.lift - s.pose.swim * SWIM_DEPTH) * PPU
        return Math.hypot(x - cx, y - cy) < r + 0.62 * PPU
      },
      hit: (vx) => s.onHit(vx),
    }

    const b0 = bounds(groundPx)
    s.y = rand(b0.minY + (b0.maxY - b0.minY) * 0.45, b0.maxY)
    s.x = still ? b0.minX + 60 : -W
    walk(48)

    // ---------- frame loop ----------
    const hip = new THREE.Vector3()
    const knee = new THREE.Vector3()
    const foot = new THREE.Vector3()
    let raf
    let last = performance.now()
    const frame = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000)
      const t = now / 1000
      last = now
      const p = s.pose

      // Locomotion: steer a velocity toward the target so turns and stops are smooth.
      if (['walk', 'swim', 'hiding'].includes(s.mode)) {
        const dx = s.tx - s.x
        const dy = s.ty - s.y
        const dist = Math.hypot(dx, dy)
        const want = dist < 60 ? s.speed * (dist / 60) : s.speed
        const k = Math.min(1, dt * 2.6)
        s.vx += ((dist > 0.5 ? (dx / dist) * want : 0) - s.vx) * k
        s.vy += ((dist > 0.5 ? (dy / dist) * want : 0) - s.vy) * k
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
        s.vx += ((s.px - s.x) * 60 - s.vx * 11) * dt
        s.vy += ((s.py - s.y) * 60 - s.vy * 11) * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
      } else { s.vx *= 0.85; s.vy *= 0.85 }

      const speed = Math.hypot(s.vx, s.vy)
      const walking = ['walk', 'hiding', 'leaving'].includes(s.mode) && p.swim < 0.5
      s.target.gait = walking && speed > 5 ? 1 : 0
      // Three-quarter view toward you; turning round passes through facing you.
      s.target.yaw = s.dir > 0 ? -0.45 : -Math.PI + 0.45

      for (const [key, [k, d]] of Object.entries(SPRINGS)) {
        const v = (p.v[key] ?? 0) + ((s.target[key] - p[key]) * k - (p.v[key] ?? 0) * d) * dt
        p.v[key] = v
        p[key] += v * dt
      }

      s.phase = (s.phase + (walking ? speed / (4 * STRIDE * PPU) : 0) * dt) % 1
      const g = clamp(p.gait, 0, 1)
      const roll = Math.sin(s.phase * Math.PI * 2) * 0.07 * g
      let bob = -(0.5 - 0.5 * Math.cos(s.phase * Math.PI * 4)) * 0.05 * g + Math.sin(t * 2) * 0.01
      if (p.swim > 0.2) bob += Math.sin(t * 2.3) * 0.03
      if (s.flapping) {
        p.wing = 0.55 + 0.45 * Math.sin(t * 26)
        bob += Math.sin(t * 13) * 0.03
      }
      if (t > s.nextBlink) { s.blink = 1; s.nextBlink = t + rand(2.5, 5.5) }
      s.blink = Math.max(0, s.blink - dt * 7)

      if (root.current) root.current.style.transform = `translate(${s.x}px, ${s.y}px)`

      // Pose the model.
      const flapTilt = s.flapping ? clamp((s.drag?.vx ?? 0) * 0.0007, -0.3, 0.3) : 0
      G.root.position.set(p.hop, p.lift + bob - p.swim * SWIM_DEPTH, 0)
      G.yawG.rotation.y = p.yaw
      G.pitchG.rotation.set(roll, 0, -p.tilt * DEG - flapTilt)
      G.pitchG.scale.set(2 - p.squash, p.squash, 2 - p.squash)
      G.wings.forEach(({ pivot, side }) => { pivot.rotation.x = -side * p.wing * 1.35; pivot.rotation.z = p.wing * 0.25 })

      const ux = lerp(HEAD_REST[0], HEAD_UP[0], p.neck)
      const uy = lerp(HEAD_REST[1], HEAD_UP[1], p.neck)
      const hx = lerp(ux, HEAD_PECK[0], p.peck)
      const hy = lerp(uy, HEAD_PECK[1], p.peck)
      const [bx, by] = NECK_BASE
      const c1x = bx + 0.22
      const c1y = by + 0.3
      const c2x = hx + lerp(-0.26, -0.12, p.peck)
      const c2y = hy + lerp(-0.42, 0.42, p.peck)
      G.neck.forEach((m, i) => {
        const u = i / (G.neck.length - 1)
        const a = (1 - u) ** 3
        const b = 3 * (1 - u) ** 2 * u
        const c = 3 * (1 - u) * u * u
        const d = u ** 3
        m.position.set(a * bx + b * c1x + c * c2x + d * hx, a * by + b * c1y + c * c2y + d * hy, 0)
      })
      G.head.position.set(hx, hy, 0)
      // Head turn: swing the beak round toward the camera.
      const turn = clamp(p.turn, 0, 1)
      G.head.rotation.set(0, turn * (-Math.PI / 2 - p.yaw), -(p.headTilt + p.peck * 65) * DEG)
      G.jaw.rotation.z = -p.beak * 0.55

      // Face.
      const f = FACES[s.face] ?? FACES.content
      const open = (s.blink > 0.5 ? 0.1 : f.open) * f.size
      G.faceParts.forEach(({ eye, browG, blush, smile }) => {
        eye.scale.set(f.size, open, f.size)
        eye.rotation.z = f.dizzy ? t * 8 : 0
        browG.visible = !!f.brow
        if (f.brow) {
          browG.rotation.z = -f.brow[0]
          browG.position.y = 0.17 + f.brow[1]
        }
        blush.visible = !!f.blush
        smile.visible = !!f.smile
      })

      // Legs: stance pushes the foot back, swing lifts it forward; IK for the knee.
      G.legs.forEach(({ upperLeg, lowerLeg, knee: kneeBall, foot: footMesh, side }, i) => {
        const ph = (s.phase + i * 0.5) % 1
        let fx, fy
        if (ph < 0.5) { fx = STRIDE * (1 - 4 * ph) * g; fy = 0 }
        else { const u = (ph - 0.5) / 0.5; fx = STRIDE * (-1 + 2 * (0.5 - 0.5 * Math.cos(u * Math.PI))) * g; fy = Math.sin(u * Math.PI) * 0.12 * g }
        const dangling = s.flapping || s.kicking
        if (dangling) { const k = t * (s.kicking ? 15 : 8) + i * Math.PI; fx = Math.sin(k) * 0.14; fy = Math.cos(k) * 0.06 }
        // Feet stay planted while he hops a little, then dangle.
        const groundLocal = -(p.lift + bob)
        hip.set(0.04, HIP_Y, side * 0.17)
        foot.set(0.04 + fx, dangling ? HIP_Y - 0.5 + fy : Math.max(groundLocal, HIP_Y - 0.6) + fy, side * 0.17)
        const dist = hip.distanceTo(foot)
        const bend = Math.sqrt(Math.max(0, 0.31 * 0.31 - (dist / 2) ** 2))
        knee.set((hip.x + foot.x) / 2 - bend, (hip.y + foot.y) / 2, side * 0.17)
        segment(upperLeg, hip, knee, 0.034)
        segment(lowerLeg, knee, foot, 0.03)
        kneeBall.position.copy(knee)
        footMesh.position.copy(foot)
      })

      // Water: follows him while swimming, or sits where the puddle opened.
      const pondOpen = clamp(Math.max(p.pond, p.swim), 0, 1.2)
      G.waterG.visible = pondOpen > 0.03
      G.waterG.position.x = s.mode === 'swim' || s.mode === 'leaving' ? p.hop : (s.puddleX ?? p.hop)
      G.pond.scale.setScalar(Math.max(0.01, pondOpen))
      G.rings.forEach((r, k) => {
        const ph = (t * 0.55 + k / 3) % 1
        r.scale.setScalar(Math.max(0.01, (0.35 + ph * 0.75) * pondOpen))
        r.material.opacity = (1 - ph) * 0.75 * clamp(pondOpen, 0, 1)
      })
      shadowMat.opacity = s.mode === 'hidden' ? 0 : 0.22 * clamp(1 - p.swim * 1.5 - Math.max(0, p.lift) * 0.15, 0, 1)

      renderer.render(scene3, camera)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      clearTimers()
      shared.goose = null
      scene3.traverse((o) => {
        o.geometry?.dispose()
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        mats.forEach((m) => m?.dispose())
      })
      renderer.dispose()
    }
  }, [])

  // A press that doesn't move is a tap; otherwise pick him up.
  function down(e) {
    const s = st.current
    if (['hidden', 'under', 'dive'].includes(s.mode)) return
    e.preventDefault()
    e.stopPropagation()
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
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
    s.x = clamp(e.clientX - d.ox, -60, window.innerWidth - W + 60)
    s.y = clamp(e.clientY - d.oy, 0, window.innerHeight - W * 0.7)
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

  return (
    <>
      {splashes.map((sp) => (
        <div key={sp.id} className="splash" style={{ left: sp.x, top: sp.y }} aria-hidden="true">
          {sp.drops.map((d, i) => <span key={i} style={{ '--dx': d.dx + 'px', '--dy': d.dy + 'px', width: d.r, height: d.r }} />)}
        </div>
      ))}
      <div ref={root} className={`goose ${mode}`} style={{ width: W, height: W }}>
        <canvas ref={canvas} className="goose-canvas" aria-hidden="true" />
        <div
          className="goose-hit"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          role="img"
          aria-label="A goose. Tap him, or drag him around."
        />
      </div>
    </>
  )
}
