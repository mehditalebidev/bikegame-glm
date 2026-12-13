import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
// simple bot to ride the level; log the crash's lastContact
await p.evaluate(() => {
  const down = new Set()
  window.__apply = (code, want) => {
    if (want === down.has(code)) return
    want ? down.add(code) : down.delete(code)
    window.dispatchEvent(new KeyboardEvent(want ? 'keydown' : 'keyup', { code, bubbles: true }))
  }
  window.__bot = setInterval(() => {
    const g = window.game
    if (!g.bike || g.state !== 'playing') return
    const b = g.bike
    const apply = window.__apply
    const a = b.chassis.getAngle()
    const air = b.air
    const v = b.chassis.getLinearVelocity()
    if (air) {
      const w = b.chassis.getAngularVelocity()
      apply('KeyA', a < -0.08 && w < 1.2)
      apply('KeyD', a > 0.22 && w > -1.2)
      apply('KeyW', !(a < -0.9))
      apply('KeyS', false)
    } else {
      apply('KeyA', false)
      const rw = b.rear.getPosition(), fw = b.front.getPosition()
      const chord = Math.atan2(fw.y - rw.y, fw.x - rw.x)
      const pitch = a - chord
      apply('KeyD', pitch > 0.12)
      apply('KeyW', !(pitch > 0.95))
      apply('KeyS', false)
    }
  }, 40)
  window.game.save.unlocked = 99
  window.game.startLevel(6)
})
await p.waitForTimeout(400)
await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })))
// wait for the first crash
const r = await p.evaluate(() => new Promise((res) => {
  let t = 0
  const iv = setInterval(() => {
    t += 300
    const g = window.game
    if (g.state === 'over' || t > 20000) {
      clearInterval(iv)
      res({
        t, cause: g.lastCause, contact: g.lastContact,
        x: g.bike ? +g.bike.chassis.getPosition().x.toFixed(1) : -1,
      })
    }
  }, 300)
}))
console.log(JSON.stringify(r))
await browser.close()
