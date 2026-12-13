/**
 * Headless test driver for DUSTLINE.
 * Usage: node test/e2e.mjs [scenario]
 * Scenarios: menu, drive, wheelie, flip, crash, restart, full
 */
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const OUT = '/tmp/opencode/shots'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)))

await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

const key = async (code, down) => {
  await page.evaluate(([k, d]) => {
    window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: k, bubbles: true }))
  }, [code, down])
}
const hold = async (codes, ms) => {
  for (const c of codes) await key(c, true)
  await page.waitForTimeout(ms)
  for (const c of codes) await key(c, false)
}
// helper fix: hold(codes, ms)
const ms = async (t) => page.waitForTimeout(t)
const holdKeys = async (codes, duration) => {
  for (const c of codes) await key(c, true)
  await ms(duration)
  for (const c of codes) await key(c, false)
}
const state = () => page.evaluate(() => {
  const g = window.game
  if (!g || !g.bike) return { state: g ? g.state : 'none', bike: false }
  const c = g.bike.chassis
  const p = c.getPosition()
  const v = c.getLinearVelocity()
  return {
    state: g.state, x: +p.x.toFixed(2), y: +p.y.toFixed(2),
    angle: +c.getAngle().toFixed(3), vx: +v.x.toFixed(2), vy: +v.y.toFixed(2),
    fuel: +g.fuel.toFixed(1), cans: g.cans, crashes: g.crashes, dead: g.bike.dead,
    grounded: !g.bike.air, paused: g.paused,
  }
})
const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png` })

const scenario = process.argv[2] || 'full'

if (scenario === 'menu' || scenario === 'full') {
  await ms(800)
  await shot('menu')
}

if (scenario === 'drive' || scenario === 'full') {
  // start level 0 via RIDE button click
  await page.click('#b-ride')
  await ms(700)
  console.log('start:', JSON.stringify(await state()))
  await shot('start')
  await holdKeys(['KeyW'], 2500)
  console.log('after 2.5s throttle:', JSON.stringify(await state()))
  await shot('drive')
  // braking test
  await holdKeys(['KeyS'], 1200)
  console.log('after brake:', JSON.stringify(await state()))
}

if (scenario === 'wheelie' || scenario === 'full') {
  if (scenario === 'wheelie') { await page.click('#b-ride'); await ms(700) }
  // wheelie: accelerate + lean back
  await holdKeys(['KeyW', 'KeyA'], 1600)
  const s = await state()
  console.log('wheelie attempt angle:', JSON.stringify(s))
  await shot('wheelie')
}

if (scenario === 'flip' || scenario === 'full') {
  if (scenario === 'flip') { await page.click('#b-ride'); await ms(700) }
  // ride off the small jump then rotate in air
  await holdKeys(['KeyW'], 3000)
  await holdKeys(['KeyW', 'KeyA'], 900)
  console.log('air rotate:', JSON.stringify(await state()))
  await shot('flip')
}

if (scenario === 'crash' || scenario === 'full') {
  if (scenario === 'crash') { await page.click('#b-ride'); await ms(700) }
  await page.evaluate(() => window.game.crash('head'))
  await ms(400)
  console.log('crash:', JSON.stringify(await state()))
  await shot('crash')
  await ms(1600)
  await shot('gameover')
  await page.keyboard.press('Space')
  await ms(600)
  console.log('after respawn:', JSON.stringify(await state()))
}

if (scenario === 'pause' || scenario === 'full') {
  await page.keyboard.press('Escape')
  await ms(400)
  await shot('pause')
  const vis = await page.evaluate(() => document.getElementById('s-pause').classList.contains('on'))
  console.log('pause screen visible:', vis)
  await page.keyboard.press('Escape')
  await ms(300)
}

console.log('console errors:', errors.length ? errors : 'NONE')
await browser.close()
