import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
await p.evaluate(() => {
  window.__groundY = (x) => {
    const g = window.game
    for (const pts of g.level.paths) {
      if (x < pts[0].x || x > pts[pts.length - 1].x) continue
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i].x) {
          const a = pts[i - 1], b2 = pts[i]
          const t = (x - a.x) / Math.max(1e-6, b2.x - a.x)
          return a.y + (b2.y - a.y) * t
        }
      }
    }
    return 0
  }
  window.__clog = []
  const g0 = window.game
  g0.world.on('begin-contact', (c) => {
    try {
      const ua = c.getFixtureA().getUserData(), ub = c.getFixtureB().getUserData()
      const part = ua?.part ?? ub?.part
      if (!part || g0.bike?.dead) return
      const bikeFix = ua?.part ? c.getFixtureA() : c.getFixtureB()
      const otherFix = bikeFix === c.getFixtureA() ? c.getFixtureB() : c.getFixtureA()
      const other = otherFix.getUserData()?.kind
      const body = bikeFix.getBody()
      const wm = c.getWorldManifold(null)
      let imp = -1
      if (wm && wm.points.length) {
        const pt2 = wm.points[0]
        const vb = otherFix.getBody().isStatic() ? null : otherFix.getBody().getLinearVelocityFromWorldPoint(pt2)
        const va = body.getLinearVelocityFromWorldPoint(pt2)
        imp = Math.abs((va.x - (vb ? vb.x : 0)) * wm.normal.x + (va.y - (vb ? vb.y : 0)) * wm.normal.y)
      }
      window.__clog.push({ t: +window.game.level.time.toFixed(2), part, other, imp: +imp.toFixed(2) })
    } catch { /* ignore */ }
  })
  window.game.save.unlocked = 99
  window.game.startLevel(6)
})
await p.waitForTimeout(500)
await p.evaluate(() => {
  const g = window.game
  const s = g.bike.spec
  const x = 49
  const gy = window.__groundY(x)
  g.bike.chassis.setTransform({ x, y: gy + s.wheelR + 0.38 }, 0)
  g.bike.rear.setTransform({ x: x - 0.72, y: gy + s.wheelR }, 0)
  g.bike.front.setTransform({ x: x + 0.74, y: gy + s.wheelR }, 0)
  g.bike.rider.setTransform({ x: x - 0.04, y: gy + s.wheelR + 0.72 }, 0)
  g.bike.head.setTransform({ x: x + 0.03, y: gy + s.wheelR + 1.12 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 14, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
})
const r = await p.evaluate(() => new Promise((res) => {
  const samples = []
  let t = 0
  const iv = setInterval(() => {
    t += 50
    const g = window.game
    if (!g.bike) return
    const b = g.bike
    const c = b.chassis
    const p2 = c.getPosition()
    samples.push(`t${t} x=${p2.x.toFixed(1)} y=${p2.y.toFixed(1)} g=${window.__groundY(p2.x).toFixed(2)} a=${c.getAngle().toFixed(2)} w=${c.getAngularVelocity().toFixed(1)} vy=${c.getLinearVelocity().y.toFixed(1)} vx=${c.getLinearVelocity().x.toFixed(1)} air=${b.air ? 1 : 0} dead=${b.dead ? 1 : 0}`)
    if (t > 3000 || b.dead) { clearInterval(iv); res({ samples, cause: g.lastCause, clog: window.__clog.slice(-10) }) }
  }, 50)
}))
console.log(r.samples.join('\n'))
console.log('contacts:', JSON.stringify(r.clog))
console.log('cause:', r.cause)
await browser.close()
