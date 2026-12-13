import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
await p.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(2) })
await p.waitForTimeout(300)
const r = await p.evaluate(() => {
  const g = window.game
  const groundY = (x) => {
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
  window.__log = []
  g.world.on('begin-contact', (c) => {
    try {
      const ua = c.getFixtureA().getUserData(), ub = c.getFixtureB().getUserData()
      const parts = [ua?.part, ub?.part].filter(Boolean)
      const kinds = [ua?.kind, ub?.kind].filter(Boolean)
      if (parts.length && !kinds.includes('terrain')) window.__log.push({ parts, kinds })
    } catch { /* ignore */ }
  })
  const s = g.bike.spec
  const x = 30
  const gy = groundY(x)
  g.bike.chassis.setTransform({ x, y: gy + s.wheelR + 0.38 }, 0)
  g.bike.rear.setTransform({ x: x - 0.72, y: gy + s.wheelR }, 0)
  g.bike.front.setTransform({ x: x + 0.74, y: gy + s.wheelR }, 0)
  g.bike.rider.setTransform({ x: x - 0.04, y: gy + s.wheelR + 0.72 }, 0)
  g.bike.head.setTransform({ x: x + 0.03, y: gy + s.wheelR + 1.12 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 13, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  return new Promise((res) => {
    const samples = []
    let t = 0
    const iv = setInterval(() => {
      t += 60
      const c = g.bike.chassis
      const pos = c.getPosition()
      samples.push(`t${t} x=${pos.x.toFixed(2)} y=${pos.y.toFixed(2)} g=${groundY(pos.x).toFixed(2)} a=${c.getAngle().toFixed(2)} dead=${g.bike.dead ? 1 : 0}`)
      if (g.bike.dead || t > 1500) {
        clearInterval(iv)
        res({ samples: samples.slice(-12), log: window.__log.slice(-6), cause: g.lastCause })
      }
    }, 60)
  })
})
console.log(r.samples.join('\n'))
console.log('contacts:', JSON.stringify(r.log))
console.log('cause:', r.cause)
await browser.close()
