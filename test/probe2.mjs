import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(400)
await p.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(2) })
await p.waitForTimeout(400)
const r = await p.evaluate(() => {
  window.__log = []
  const g = window.game
  // tap into contact events by re-registering a listener
  g.world.on('begin-contact', (c) => {
    try {
      const ua = c.getFixtureA().getUserData(), ub = c.getFixtureB().getUserData()
      const parts = [ua?.part, ub?.part].filter(Boolean)
      const kinds = [ua?.kind, ub?.kind].filter(Boolean)
      if (parts.length && !kinds.includes('terrain')) {
        window.__log.push({ parts, kinds, spd: +g.bike.chassis.getLinearVelocity().length().toFixed(1) })
      }
    } catch { /* ignore */ }
  })
  const s = g.bike.spec
  g.bike.chassis.setTransform({ x: 32, y: 0.8 }, 0)
  g.bike.rear.setTransform({ x: 31.28, y: 0.42 }, 0)
  g.bike.front.setTransform({ x: 32.74, y: 0.42 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 13, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
  return new Promise((res) => {
    let t = 0
    const iv = setInterval(() => {
      t += 100
      if (t > 1800) {
        clearInterval(iv)
        res({
          log: window.__log.slice(-8),
          crates: g.level.crates.map((c) => ({ x: +c.body.getPosition().x.toFixed(1), y: +c.body.getPosition().y.toFixed(2), dead: c.dead })),
          bike: { x: +g.bike.chassis.getPosition().x.toFixed(1), y: +g.bike.chassis.getPosition().y.toFixed(2), dead: g.bike.dead, a: +g.bike.chassis.getAngle().toFixed(2) },
        })
      }
    }, 100)
  })
})
console.log(JSON.stringify(r, null, 1))
await b.close()
