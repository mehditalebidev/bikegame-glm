import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
await p.waitForTimeout(400)
await p.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(2) })
await p.waitForTimeout(400)
const r = await p.evaluate(() => {
  const g = window.game
  const s = g.bike.spec
  g.bike.chassis.setTransform({ x: 30, y: 0.8 }, 0)
  g.bike.rear.setTransform({ x: 29.28, y: 0.42 }, 0)
  g.bike.front.setTransform({ x: 30.74, y: 0.42 }, 0)
  for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 13, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  return new Promise((res) => {
    const samples = []
    let t = 0
    const iv = setInterval(() => {
      t += 50
      const c = g.bike.chassis
      const pos = c.getPosition()
      const rear = g.bike.rear.getPosition()
      samples.push({ t, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), ry: +rear.y.toFixed(2), dead: g.bike.dead ? 1 : 0 })
      if (t > 1500 || samples[samples.length - 1].dead) { clearInterval(iv); res(samples) }
    }, 50)
  })
})
console.log(r.map((s) => `${s.t} x=${s.x} y=${s.y} rear=${s.ry} d${s.dead}`).join('\n'))
await b.close()
