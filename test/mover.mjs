/**
 * Moving-platform feasibility: teleport the bike onto each mover when it is
 * aligned with the near edge, drive across, verify we reach the far side.
 */
import { chromium } from 'playwright-core'

const levelId = Number(process.argv[2] ?? 3)
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 200)))
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
for (let i = 0; i < 20; i++) {
  if (await page.evaluate(() => !!window.game).catch(() => false)) break
  await page.waitForTimeout(400)
}
await page.waitForTimeout(500)
await page.evaluate((id) => { window.game.save.unlocked = 99; window.game.startLevel(id) }, levelId)
await page.waitForTimeout(500)

const result = await page.evaluate((id) => {
  const g = window.game
  const level = g.level
  const mover = level.movers[0]
  if (!mover) return 'no mover'
  const spec = g.bike.spec
  // park the bike on the ground just before the mover gap
  const d = mover.def
  const nearEdge = d.x - d.w / 2 - d.ax - 1.2
  // wait until the platform swings near, then teleport the bike onto it
  return new Promise((resolve) => {
    const bikeAt = (x, y) => {
      b.setTransform({ x, y }, 0); rear.setTransform({ x: x - 0.72, y: y + 0.38 }, 0); front.setTransform({ x: x + 0.74, y: y + 0.38 }, 0)
    }
    const b = g.bike.chassis, rear = g.bike.rear, front = g.bike.front
    const step = setInterval(() => {
      const mp = mover.body.getPosition()
      // platform aligned with near side?
      if (mp.x < d.x - d.ax + d.w / 2 + 0.3) {
        clearInterval(step)
        const gy = levelGroundY(nearEdge)
        // drop the bike onto the platform
        const onTop = mp.y + d.h / 2 + spec.wheelR + 0.15
        g.bike.chassis.setTransform({ x: mp.x, y: onTop }, 0)
        g.bike.rear.setTransform({ x: mp.x - 0.72, y: onTop - 0.38 }, 0)
        g.bike.front.setTransform({ x: mp.x + 0.74, y: onTop - 0.38 }, 0)
        for (const bd of [g.bike.chassis, g.bike.rear, g.bike.front, g.bike.rider, g.bike.head]) { bd.setLinearVelocity({ x: 0, y: 0 }); bd.setAngularVelocity(0) }
        // drop the bike onto the platform and let it be carried (no throttle)
        let t = 0
        const watch = setInterval(() => {
          t += 100
          const x = g.bike.chassis.getPosition().x
          const mp = mover.body.getPosition().x
          if (t > 2000) {
            clearInterval(watch)
            resolve(`after 2s idle: bike x=${x.toFixed(1)} platform x=${mp.toFixed(1)} dead=${g.bike.dead} air=${g.bike.air} (carried=${Math.abs(x - mp) < 1.6 ? 'YES' : 'no'})`)
          }
        }, 100)
      }
    }, 60)
  })
  function levelGroundY(x) { return 0 }
}, levelId)

console.log(`L${levelId} mover test:`, result)
await browser.close()
