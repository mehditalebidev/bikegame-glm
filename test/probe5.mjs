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
  const s = g.bike.spec
  g.bike.chassis.setTransform({ x: 30, y: groundY(30) + s.wheelR + 0.38 }, 0)
  g.bike.rear.setTransform({ x: 29.28, y: groundY(30) + s.wheelR }, 0)
  g.bike.front.setTransform({ x: 30.74, y: groundY(30) + s.wheelR }, 0)
  for (const bd of [g.bike.chassis, b0(), g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 13, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  function b0() { return g.bike.rear }
  return new Promise((res) => {
    const samples = []
    let t = 0
    const iv = setInterval(() => {
      t += 60
      const c = g.bike.chassis
      const pos = c.getPosition()
      const v = c.getLinearVelocity()
      samples.push(`t${t} x=${pos.x.toFixed(2)} y=${pos.y.toFixed(2)} g=${groundY(pos.x).toFixed(2)} a=${c.getAngle().toFixed(2)} vy=${v.y.toFixed(1)} dead=${g.bike.dead ? 1 : 0}`)
      if (g.bike.dead || t > 1500) {
        clearInterval(iv)
        res({ samples: samples.slice(-14), cause: g.lastCause, state: g.state })
      }
    }, 60)
  })
})
console.log(r.samples.join('\n'))
console.log('cause:', r.cause, r.state)
await browser.close()
