import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(400)
await p.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(4) })
await p.waitForTimeout(400)
await p.evaluate(() => {
  window.game.lastContact = null
  const g = window.game, s = g.bike.spec
  g.bike.chassis.setTransform({ x: 41, y: 0.8 }, 0)
  g.bike.rear.setTransform({ x: 40.28, y: 0.42 }, 0)
  g.bike.front.setTransform({ x: 41.74, y: 0.42 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 14, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
})
await new Promise(r => setTimeout(r, 1200))
console.log('lastContact:', await p.evaluate(() => JSON.stringify(window.game.lastContact)))
console.log('barrier dead:', await p.evaluate(() => window.game.level.barriers[0].dead))
console.log('bike state:', await p.evaluate(() => { const c = window.game.bike.chassis; return JSON.stringify({ x: +c.getPosition().x.toFixed(1), dead: window.game.bike.dead, state: window.game.state }) }))
await b.close()
