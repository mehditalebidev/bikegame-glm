import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
// simplified bot focused on the mover approach
await p.evaluate(() => {
  const down = new Set()
  window.__apply = (code, want) => {
    if (want === down.has(code)) return
    want ? down.add(code) : down.delete(code)
    window.dispatchEvent(new KeyboardEvent(want ? 'keydown' : 'keyup', { code, bubbles: true }))
  }
  window.__g = window.game
  window.__bot = setInterval(() => {
    const g = window.game
    if (!g.bike) return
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
    if (pos.x > nearEdge - 4 && !air) {
      const onPlat = Math.abs(pos.x - mp.x) < d.w / 2 + 0.5 && Math.abs(pos.y - mp.y) < 1.5
      if (!onPlat) {
        const platV = m.body.getLinearVelocity().x
        const roll = platV < -0.05 || mp.x < nearEdge + 2
        apply('KeyW', roll)
        apply('KeyS', !roll && pos.x > nearEdge - 1.0)
      } else {
        const farAligned = mp.x > d.x + d.ax - 1.2
        apply('KeyW', farAligned)
        apply('KeyS', !farAligned)
      }
      return
    }
    if (air) {
      apply('KeyA', a < -0.12)
      apply('KeyD', a > 0.3)
      apply('KeyW', !(a < -0.9))
    } else {
      apply('KeyA', false); apply('KeyD', false); apply('KeyW', true); apply('KeyS', false)
    }
  }, 40)
})
await p.waitForTimeout(200)
// teleport near the mover approach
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
  const x = 74
  const gy = groundY(x)
  g.bike.chassis.setTransform({ x, y: gy + s.wheelR + 0.38 }, 0)
  g.bike.rear.setTransform({ x: x - 0.72, y: gy + s.wheelR }, 0)
  g.bike.front.setTransform({ x: x + 0.74, y: gy + s.wheelR }, 0)
  g.bike.rider.setTransform({ x: x - 0.04, y: gy + s.wheelR + 0.72 }, 0)
  g.bike.head.setTransform({ x: x + 0.03, y: gy + s.wheelR + 1.12 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 6, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
})
const r = await p.evaluate(() => new Promise((res) => {
  const samples = []
  let t = 0
  const iv = setInterval(() => {
    t += 150
    const g = window.game
    if (!g.bike) return
    const b = g.bike
    const m = g.level.movers[0]
    const mp = m.body.getPosition()
    const bp = b.chassis.getPosition()
    const bv = b.chassis.getLinearVelocity()
    samples.push(`t${t} bike=${bp.x.toFixed(1)}/${bp.y.toFixed(1)} a=${b.chassis.getAngle().toFixed(2)} plat=${mp.x.toFixed(1)}/${mp.y.toFixed(1)} pv=${m.body.getLinearVelocity().x.toFixed(1)} air=${b.air?1:0} dead=${b.dead?1:0} th=${b.throttle.toFixed(2)} st=${b.stalled?1:0} rW=${b.rear.getAngularVelocity().toFixed(1)}`)
    if (t > 9000 || b.dead || bp.x > 89) { clearInterval(iv); clearInterval(window.__bot); res({ samples, state: g.state, cause: g.lastCause, x: +bp.x.toFixed(1) }) }
  }, 150)
}))
console.log(r.samples.join('\n'))
console.log('end:', JSON.stringify({ state: r.state, cause: r.cause, x: r.x }))
await p.screenshot({ path: '/tmp/opencode/shots/mover-approach.png' })
await browser.close()
