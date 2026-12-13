import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
// patch impact calc to log everything
await p.evaluate(() => {
  const g = window.game
  window.__clog = []
  g.world.on('begin-contact', (c) => {
    try {
      const ua = c.getFixtureA().getUserData(), ub = c.getFixtureB().getUserData()
      const bikeFix = ua?.part ? c.getFixtureA() : c.getFixtureB()
      const otherFix = bikeFix === c.getFixtureA() ? c.getFixtureB() : c.getFixtureA()
      const part = ua?.part ?? ub?.part
      if (!part) return
      const other = otherFix.getUserData()?.kind
      const body = bikeFix.getBody()
      const wm = c.getWorldManifold(null)
      let imp
      if (wm && wm.points.length) {
        const pt2 = wm.points[0]
        const vb = otherFix.getBody().isStatic() ? null : otherFix.getBody().getLinearVelocityFromWorldPoint(pt2)
        const va = body.getLinearVelocityFromWorldPoint(pt2)
        imp = Math.abs((va.x - (vb ? vb.x : 0)) * wm.normal.x + (va.y - (vb ? vb.y : 0)) * wm.normal.y)
      } else imp = body.getLinearVelocity().length()
      window.__clog.push({ part, other, imp: +imp.toFixed(2), spd: +body.getLinearVelocity().length().toFixed(2), a: +window.game.bike.chassis.getAngle().toFixed(2) })
    } catch (e) { window.__clog.push({ err: String(e).slice(0, 60) }) }
  })
  window.game.save.unlocked = 99
  window.game.startLevel(6)
})
await p.waitForTimeout(500)
// ride the whoops with W held (the bot's approach)
await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })))
await p.waitForTimeout(6500)
await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })))
const r = await p.evaluate(() => ({
  log: window.__clog.filter((e) => e.part === 'chassis' || (e.imp ?? 0) > 6).slice(-12),
  state: window.game.state, cause: window.game.lastCause,
  x: +window.game.bike.chassis.getPosition().x.toFixed(1),
}))
console.log(JSON.stringify(r, null, 1))
await browser.close()
