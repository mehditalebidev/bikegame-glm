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
})
// bot identical to autopilot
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
      const gAhead = window.__groundY(b.chassis.getPosition().x + 3.2)
      const gHere = window.__groundY(b.chassis.getPosition().x)
      const dropAhead = gHere - gAhead > 0.7
      apply('KeyS', dropAhead && Math.abs(v.x) > 11.5)
      apply('KeyW', !(pitch > 0.95) && !(dropAhead && Math.abs(v.x) > 13.5))
      if (pitch > 0.45 && Math.abs(v.x) < 0.8) { apply('KeyW', true); apply('KeyD', true) }
    }
  }, 40)
  window.game.save.unlocked = 99
  window.game.startLevel(6)
})
await p.waitForTimeout(400)
await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })))
// watch the kicker launch at x≈94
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
    if (p2.x > 90) {
      const w = c.getAngularVelocity()
      samples.push(`t${t} x=${p2.x.toFixed(1)} y=${p2.y.toFixed(1)} a=${c.getAngle().toFixed(2)} w=${w.toFixed(1)} vy=${c.getLinearVelocity().y.toFixed(1)} air=${b.air ? 1 : 0} kA=${down.has('KeyA') ? 1 : 0} kD=${down.has('KeyD') ? 1 : 0} kW=${down.has('KeyW') ? 1 : 0} dead=${b.dead ? 1 : 0}`)
    }
    if (t > 11000 || b.dead) { clearInterval(iv); clearInterval(window.__bot); res({ samples, cause: g.lastCause }) }
  }, 50)
}))
console.log(r.samples.join('\n'))
console.log('cause:', r.cause)
await browser.close()
