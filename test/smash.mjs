/** barrier + crate smash probe */
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 160)))
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) { if (await page.evaluate(() => !!window.game).catch(() => false)) break; await page.waitForTimeout(400) }
await page.waitForTimeout(500)
await page.evaluate(() => { window.game.save.unlocked = 99; window.game.startLevel(4) })
await page.waitForTimeout(400)

// teleport just before the barrier at x=44 and ram it
const out = await page.evaluate(() => {
  const g = window.game
  const b = g.bike
  const spec = b.spec
  const tp = (x, vx) => {
    b.chassis.setTransform({ x, y: spec.wheelR + 0.38 }, 0)
    b.rear.setTransform({ x: x - 0.72, y: spec.wheelR }, 0)
    b.front.setTransform({ x: x + 0.74, y: spec.wheelR }, 0)
    for (const bd of [b.chassis, b.rear, b.front, b.rider, b.head]) { bd.setLinearVelocity({ x: vx, y: 0 }); bd.setAngularVelocity(0) }
  }
  tp(40, 14)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
  return new Promise((res) => {
    let t = 0
    const iv = setInterval(() => {
      t += 100
      const bar = g.level.barriers[0]
      const p = b.chassis.getPosition()
      if (bar.dead || t > 2500) {
        clearInterval(iv)
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }))
        res(`barrier dead=${bar.dead} after ${(t / 1000).toFixed(1)}s bike x=${p.x.toFixed(1)} y=${p.y.toFixed(2)} dead=${b.dead}`)
      }
    }, 100)
  })
})
console.log('L4 barrier:', out)

// crate test on L2 (crateRow at ~x=43)
await page.evaluate(() => { window.game.startLevel(2) })
await page.waitForTimeout(400)
const out2 = await page.evaluate(() => {
  const g = window.game
  const b = g.bike
  const spec = b.spec
  const tp = (x, vx) => {
    b.chassis.setTransform({ x, y: spec.wheelR + 0.38 }, 0)
    b.rear.setTransform({ x: x - 0.72, y: spec.wheelR }, 0)
    b.front.setTransform({ x: x + 0.74, y: spec.wheelR }, 0)
    for (const bd of [b.chassis, b.rear, b.front, b.rider, b.head]) { bd.setLinearVelocity({ x: vx, y: 0 }); bd.setAngularVelocity(0) }
  }
  // find the crates' x
  const crateX = g.level.crates.map((c) => +c.body.getPosition().x.toFixed(1))
  tp(crateX[0] - 6, 13)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }))
  return new Promise((res) => {
    let t = 0
    const iv = setInterval(() => {
      t += 100
      const dead = g.level.crates.filter((c) => c.dead).length
      if (dead > 0 || t > 2500) {
        clearInterval(iv)
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }))
        res(`crates at [${crateX}] broken=${dead}/${g.level.crates.length} after ${(t / 1000).toFixed(1)}s bike dead=${g.bike.dead}`)
      }
    }, 100)
  })
})
console.log('L2 crates:', out2)
await browser.close()
