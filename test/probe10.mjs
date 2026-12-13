import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
const r = await p.evaluate(() => new Promise((res) => {
  const g = window.game
  window.game.startLevel(0)
  setTimeout(() => {
    let wmResult = 'no contact yet'
    g.world.on('begin-contact', (c) => {
      try {
        const wm = c.getWorldManifold(null)
        wmResult = JSON.stringify({ ok: !!wm, normal: wm ? wm.normal : null, n: wm ? wm.points.length : 0 })
      } catch (e) {
        wmResult = 'THREW: ' + String(e).slice(0, 100)
      }
    })
    const s = g.bike.spec
    const x = 10
    const gy = 0
    g.bike.chassis.setTransform({ x, y: gy + s.wheelR + 0.38 }, 0)
    g.bike.rear.setTransform({ x: x - 0.72, y: gy + s.wheelR }, 0)
    g.bike.front.setTransform({ x: x + 0.74, y: gy + s.wheelR }, 0)
    for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 8, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
    setTimeout(() => res(wmResult), 800)
  }, 100)
}))
console.log('getWorldManifold(null) →', r)
await browser.close()
