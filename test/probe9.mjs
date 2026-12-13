import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(300)
await p.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(0) })
await p.waitForTimeout(200)
// teleport right below the steep climb, ride into it
await p.evaluate(() => {
  const g = window.game
  const groundY = (x) => {
    for (const pts of g.level.paths) {
      if (x < pts[0].x || x > pts[pts.length - 1].x) continue
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i].x) { const a = pts[i - 1], b2 = pts[i]; const t = (x - a.x) / Math.max(1e-6, b2.x - a.x); return a.y + (b2.y - a.y) * t }
      }
    }
    return 0
  }
  const s = g.bike.spec
  const x = 55
  const gy = groundY(x)
  g.bike.chassis.setTransform({ x, y: gy + s.wheelR + 0.38 }, 0)
  g.bike.rear.setTransform({ x: x - 0.72, y: gy + s.wheelR }, 0)
  g.bike.front.setTransform({ x: x + 0.74, y: gy + s.wheelR }, 0)
  g.bike.rider.setTransform({ x: x - 0.04, y: gy + s.wheelR + 0.72 }, 0)
  g.bike.head.setTransform({ x: x + 0.03, y: gy + s.wheelR + 1.12 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 10, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
})
const r = await p.evaluate(() => new Promise((res) => {
  const samples = []
  let t = 0
  const iv = setInterval(() => {
    t += 200
    const b = window.game.bike
    if (!b) return
    const c = b.chassis
    const rw = b.rear.getPosition(), fw = b.front.getPosition()
    const chord = Math.atan2(fw.y - rw.y, fw.x - rw.x)
    samples.push(`t${t} x=${c.getPosition().x.toFixed(2)} vx=${c.getLinearVelocity().x.toFixed(2)} a=${c.getAngle().toFixed(2)} pitch=${(c.getAngle() - chord).toFixed(2)} rW=${b.rear.getAngularVelocity().toFixed(1)} rY=${rw.y.toFixed(2)} fC=${b.frontC}`)
    if (t > 6000) { clearInterval(iv); res(samples) }
  }, 200)
}))
console.log(r.join('\n'))
await p.screenshot({ path: '/tmp/opencode/shots/climb-stuck.png' })
await browser.close()
