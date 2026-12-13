import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
// simple bot + mover boarding sequence, with screenshots
await p.evaluate(() => {
  const down = new Set()
  window.__apply = (code, want) => {
    if (want === down.has(code)) return
    want ? down.add(code) : down.delete(code)
    window.dispatchEvent(new KeyboardEvent(want ? 'keydown' : 'keyup', { code, bubbles: true }))
  }
  window.__bot = setInterval(() => {
    const g = window.game
    if (!g.bike || g.state !== 'playing') return
    const b = g.bike
    const apply = window.__apply
    const pos = b.chassis.getPosition()
    const a = b.chassis.getAngle()
    const air = b.air
    const m = g.level.movers[0]
    if (!m) return
    const d = m.def
    const mp = m.body.getPosition()
    const nearEdge = d.x - d.w / 2 - d.ax
    if (pos.x > nearEdge - 4.5 && !air) {
      const onPlat = Math.abs(pos.x - mp.x) < d.w / 2 + 0.5 && Math.abs(pos.y - mp.y) < 1.5
      if (!onPlat) {
        const platV = m.body.getLinearVelocity().x
        const roll = platV < -0.05 || mp.x < nearEdge + 2
        apply('KeyW', roll)
        apply('KeyS', !roll && pos.x > nearEdge - 4)
      } else {
        const farAligned = mp.x > d.x + d.ax - 1.2
        apply('KeyW', farAligned)
        apply('KeyS', !farAligned)
      }
      apply('KeyA', false); apply('KeyD', false)
      return
    }
    if (air) {
      apply('KeyA', a < -0.12)
      apply('KeyD', a > 0.3)
      apply('KeyW', !(a < -0.9))
      apply('KeyS', false)
    } else {
      apply('KeyA', false); apply('KeyD', false); apply('KeyW', true); apply('KeyS', false)
    }
  }, 40)
})
await p.evaluate(() => {
  window.game.save.unlocked = 99
  window.game.startLevel(6)
})
await p.waitForTimeout(400)
await p.evaluate(() => {
  const g = window.game
  const groundY = (x) => {
    for (const pts of g.level.paths) {
      if (x < pts[0].x || x > pts[pts.length - 1].x) continue
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i].x) { const a = pts[i - 1], b2 = pts[i]; const t = (x - a.x) / Math.max(1e-6, b2.x - a.x); return a.y + (b2.y - a.y) * t }
      }
    }
    return 0
  }
  const s = g.bike.spec
  const x = 72
  const gy = groundY(x)
  g.bike.chassis.setTransform({ x, y: gy + s.wheelR + 0.38 }, 0)
  g.bike.rear.setTransform({ x: x - 0.72, y: gy + s.wheelR }, 0)
  g.bike.front.setTransform({ x: x + 0.74, y: gy + s.wheelR }, 0)
  g.bike.rider.setTransform({ x: x - 0.04, y: gy + s.wheelR + 0.72 }, 0)
  g.bike.head.setTransform({ x: x + 0.03, y: gy + s.wheelR + 1.12 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 6, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
})
// watch & snap
const r = await p.evaluate(() => new Promise((res) => {
  const marks = []
  let t = 0
  const iv = setInterval(() => {
    t += 250
    const g = window.game
    if (!g.bike) return
    const b = g.bike
    const bp = b.chassis.getPosition()
    const mp = g.level.movers[0].body.getPosition()
    marks.push({ t, bx: +bp.x.toFixed(1), by: +bp.y.toFixed(1), px: +mp.x.toFixed(1), air: b.air ? 1 : 0, dead: b.dead ? 1 : 0, st: g.state })
    if (t === 1500 || t === 2500 || t === 4000 || t === 5500) window.__snap = t
    if (t > 9000 || bp.x > 96 || b.dead) { clearInterval(iv); clearInterval(window.__bot); res({ marks, cause: g.lastCause }) }
  }, 250)
}))
console.log(r.marks.map((m) => `t${m.t} bike=${m.bx}/${m.by} plat=${m.px} air=${m.air} dead=${m.dead} ${m.st}`).join('\n'))
console.log('cause:', r.cause)
await browser.close()
