/**
 * Teleport-based physics probes — precise, terrain-independent.
 * Usage: node test/physics2.mjs
 */
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
await page.click('#b-ride')
await page.waitForTimeout(500)

const setKey = (code, down) => page.evaluate(([k, d]) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: k, bubbles: true })), [code, down])
const run = async (codes, dur) => {
  for (const c of codes) await setKey(c, true)
  await page.waitForTimeout(dur)
  for (const c of codes) await setKey(c, false)
}
const tp = (x, vx = 0, y = null, a = 0) => page.evaluate(([xx, vv, yy, aa]) => {
  const g = window.game
  const b = g.bike
  const gy = yy ?? 0
  const spec = b.spec
  b.chassis.setTransform({ x: xx, y: gy + spec.wheelR + 0.38 }, aa)
  b.rear.setTransform({ x: xx - 0.72, y: gy + spec.wheelR }, 0)
  b.front.setTransform({ x: xx + 0.74, y: gy + spec.wheelR }, 0)
  b.rider.setTransform({ x: xx - 0.04, y: gy + spec.wheelR + 0.72 }, 0)
  b.head.setTransform({ x: xx + 0.03, y: gy + spec.wheelR + 1.12 }, 0)
  for (const bd of [b.chassis, b.rear, b.front, b.rider, b.head]) {
    bd.setLinearVelocity({ x: vv, y: 0 })
    bd.setAngularVelocity(0)
  }
  return b.chassis.getPosition().x
}, [x, vx, y, a])
const snap = () => page.evaluate(() => {
  const g = window.game, c = g.bike.chassis, p = c.getPosition(), v = c.getLinearVelocity()
  return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), a: +c.getAngle().toFixed(2), vx: +v.x.toFixed(1), vy: +v.y.toFixed(1), air: g.bike.air, dead: g.bike.dead, state: g.state }
})
const verdicts = []
const check = (name, val, v) => verdicts.push(`${name}: ${val} → ${v}`)

// ---- brake on flat ----
await run(['KeyW'], 200) // wake engine
await page.evaluate(() => window.game.restartLevel())
await page.waitForTimeout(500)
await tp(8, 16)
await page.waitForTimeout(150)
await run(['KeyS'], 1400)
const s = await snap()
check('brake after 1.4s from 16 m/s', s.vx, Math.abs(s.vx) < 3 ? 'OK' : 'FAIL')

// ---- wheelie from standstill ----
await page.evaluate(() => window.game.restartLevel())
await page.waitForTimeout(500)
await run(['KeyW', 'KeyA'], 1200)
const s1 = await snap()
check('wheelie angle at 1.2s', s1.a, s1.a > 0.2 && s1.a < 2.2 ? 'OK' : 'CHECK')
await run(['KeyW'], 1200) // release A, keep throttle → should settle, not loop
const s2 = await snap()
check('wheelie settles', s2.a + ' dead:' + s2.dead, !s2.dead ? 'OK' : 'LOOPED OUT')

// ---- airborne rotation: compare no-lean vs lean ----
// small jump kicker starts x≈45 on test range; approach with vx 15
await page.evaluate(() => window.game.restartLevel())
await page.waitForTimeout(500)
await tp(40, 15)
await run(['KeyW'], 1100) // no lean through the jump
const s3 = await snap()
const hadAir = await page.evaluate(() => {
  const g = window.game
  return g.level.time.toFixed(2)
})
check('jump1 (no lean)', JSON.stringify(s3), !s3.dead ? 'OK landed' : 'CRASHED')

await page.evaluate(() => window.game.restartLevel())
await page.waitForTimeout(500)
await tp(40, 15)
await run(['KeyW', 'KeyA'], 1100) // lean back in air
const s4 = await snap()
check('jump2 (lean back)', JSON.stringify(s4), !s4.dead ? 'OK landed' : 'CRASHED')

// ---- upside-down drop → head crash ----
await page.evaluate(() => window.game.restartLevel())
await page.waitForTimeout(500)
await tp(10, 2, 4, Math.PI) // inverted above the ground
await page.waitForTimeout(900)
const s5 = await snap()
check('upside-down landing', 'dead:' + s5.dead, s5.dead ? 'OK' : 'FAIL')

console.log('---- verdicts ----')
for (const v of verdicts) console.log(v)
if (errors.length) console.log('PAGE ERRORS:', errors)
await browser.close()
