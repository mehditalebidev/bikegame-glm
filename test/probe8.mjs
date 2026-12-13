import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
await p.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(0) })
await p.waitForTimeout(300)
// bot
await p.evaluate(() => {
  const down = new Set()
  window.__apply = (code, want) => {
    if (want === down.has(code)) return
    want ? down.add(code) : down.delete(code)
    window.dispatchEvent(new KeyboardEvent(want ? 'keydown' : 'keyup', { code, bubbles: true }))
  }
  window.__bot = setInterval(() => {
    const g = window.game
    if (!g.bike) return
    const b = g.bike
    const a = b.chassis.getAngle()
    const air = b.air
    const v = b.chassis.getLinearVelocity()
    const pos = b.chassis.getPosition()
    const apply = window.__apply
    if (air) {
      apply('KeyA', a < -0.12)
      apply('KeyD', a > 0.3)
    } else {
      apply('KeyA', false)
      const rw = b.rear.getPosition(), fw = b.front.getPosition()
      const chord = Math.atan2(fw.y - rw.y, fw.x - rw.x)
      const pitch = a - chord
      apply('KeyD', pitch > 0.4)
      if (pitch > 0.95) apply('KeyW', false)
      if (pitch > 0.45 && Math.abs(v.x) < 0.8) { apply('KeyW', true); apply('KeyD', true) }
    }
    apply('KeyW', !(air && a < -0.9) && !(!air && a > 0.95))
    apply('KeyS', !air && a < -1.0)
  }, 40)
})
const r = await p.evaluate(() => new Promise((res) => {
  let stuck = 0
  const iv = setInterval(() => {
    const g = window.game
    const c = g.bike.chassis
    const x = c.getPosition().x
    const vx = c.getLinearVelocity().x
    if (x > 59 && Math.abs(vx) < 0.3) stuck++
    else stuck = 0
    if (stuck > 40) {
      clearInterval(iv)
      clearInterval(window.__bot)
      const b = g.bike
      const groundY = (x) => {
        for (const pts of g.level.paths) {
          if (x < pts[0].x || x > pts[pts.length - 1].x) continue
          for (let i = 1; i < pts.length; i++) {
            if (x <= pts[i].x) { const a = pts[i - 1], b2 = pts[i]; const t = (x - a.x) / Math.max(1e-6, b2.x - a.x); return a.y + (b2.y - a.y) * t }
          }
        }
        return 0
      }
      res({
        x: +x.toFixed(2), vx: +vx.toFixed(2), y: +c.getPosition().y.toFixed(2), g: +groundY(x).toFixed(2), a: +c.getAngle().toFixed(2),
        rear: { y: +b.rear.getPosition().y.toFixed(2), x: +b.rear.getPosition().x.toFixed(2), w: +b.rear.getAngularVelocity().toFixed(1) },
        front: { y: +b.front.getPosition().y.toFixed(2), x: +b.front.getPosition().x.toFixed(2) },
        rearC: b.rearC, frontC: b.frontC, air: b.air, throttle: +b.throttle.toFixed(2),
        keys: { W: down.has('KeyW') ? 1 : 0, D: down.has('KeyD') ? 1 : 0, A: down.has('KeyA') ? 1 : 0, S: down.has('KeyS') ? 1 : 0 },
        trans: { rear: +b.rearJoint.getJointTranslation().toFixed(3), front: +b.frontJoint.getJointTranslation().toFixed(3) },
      })
    }
  }, 50)
}))
console.log(JSON.stringify(r, null, 1))
await browser.close()
