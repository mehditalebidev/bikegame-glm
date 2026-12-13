import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
await p.evaluate(() => {
  window.game.save.unlocked = 99
  window.game.startLevel(6)
})
await p.waitForTimeout(400)
await p.evaluate(() => {
  const g = window.game
  const s = g.bike.spec
  const x = 72
  g.bike.chassis.setTransform({ x, y: 0.8 }, 0)
  g.bike.rear.setTransform({ x: x - 0.72, y: 0.42 }, 0)
  g.bike.front.setTransform({ x: x + 0.74, y: 0.42 }, 0)
  g.bike.rider.setTransform({ x: x - 0.04, y: 1.52 }, 0)
  g.bike.head.setTransform({ x: x + 0.03, y: 1.92 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 6, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
})
await p.waitForTimeout(1500)
const r = await p.evaluate(() => {
  const g = window.game
  const contacts = []
  for (let c = g.world.getContactList(); c; c = c.getNext()) {
    const ua = c.getFixtureA().getUserData(), ub = c.getFixtureB().getUserData()
    const fa = c.getFixtureA().getBody().getPosition(), fb = c.getFixtureB().getBody().getPosition()
    contacts.push({ touching: c.isTouching(), a: ua?.kind ?? ua?.part, b: ub?.kind ?? ub?.part, aPos: +fa.x.toFixed(1), bPos: +fb.x.toFixed(1) })
  }
  const b = g.bike
  return {
    contacts,
    bike: { x: +b.chassis.getPosition().x.toFixed(2), y: +b.chassis.getPosition().y.toFixed(2), vx: +b.chassis.getLinearVelocity().x.toFixed(2), vy: +b.chassis.getLinearVelocity().y.toFixed(2), asleep: !b.chassis.isAwake() },
    rear: { y: +b.rear.getPosition().y.toFixed(2), vy: +b.rear.getLinearVelocity().y.toFixed(2), asleep: !b.rear.isAwake() },
  }
})
console.log(JSON.stringify(r, null, 1))
await browser.close()
