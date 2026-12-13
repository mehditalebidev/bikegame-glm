import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })

const pageSetup = async (levelId) => {
  const p = await browser.newPage()
  p.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 140)))
  await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
  for (let i = 0; i < 20; i++) { if (await p.evaluate(() => !!window.game).catch(() => false)) break; await p.waitForTimeout(400) }
  await p.waitForTimeout(300)
  await p.evaluate((id) => { window.game.save.unlocked = 99; window.game.startLevel(id) }, levelId)
  await p.waitForTimeout(300)
  return p
}

// proper ground-height lookup over the built level paths
const tpAt = async (p, x, vx) => {
  await p.evaluate(([xx, vv]) => {
    const g = window.game
    const groundY = (x) => {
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
    const gy = groundY(xx)
    const b = g.bike, s = b.spec
    b.chassis.setTransform({ x: xx, y: gy + s.wheelR + 0.38 }, 0)
    b.rear.setTransform({ x: xx - 0.72, y: gy + s.wheelR }, 0)
    b.front.setTransform({ x: xx + 0.74, y: gy + s.wheelR }, 0)
    for (const bd of [b.chassis, b.rear, b.front, b.rider, b.head]) { bd.setLinearVelocity({ x: vv, y: 0 }); bd.setAngularVelocity(0); bd.setAwake(true) }
  }, [x, vx])
}

// L2 crate smash
let p = await pageSetup(2)
await tpAt(p, 31, 13)
let r = await p.evaluate(() => new Promise((res) => {
  const g = window.game
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
  let t = 0
  const iv = setInterval(() => {
    t += 100
    const dead = g.level.crates.filter((c) => c.dead).length
    if (dead > 0 || t > 2200 || g.bike.dead) {
      clearInterval(iv)
      res(`crates broken=${dead}/${g.level.crates.length} after ${(t / 1000).toFixed(1)}s bike dead=${g.bike.dead} x=${g.bike.chassis.getPosition().x.toFixed(1)}`)
    }
  }, 100)
}))
console.log('L2 crates:', r)
await p.close()

// L4 barrier smash
p = await pageSetup(4)
await tpAt(p, 41, 14)
r = await p.evaluate(() => new Promise((res) => {
  const g = window.game
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
  let t = 0
  const iv = setInterval(() => {
    t += 100
    if (g.level.barriers[0].dead || t > 2500 || g.bike.dead) {
      clearInterval(iv)
      res(`barrier dead=${g.level.barriers[0].dead} after ${(t / 1000).toFixed(1)}s bike dead=${g.bike.dead} x=${g.bike.chassis.getPosition().x.toFixed(1)}`)
    }
  }, 100)
}))
console.log('L4 barrier:', r)
await browser.close()
