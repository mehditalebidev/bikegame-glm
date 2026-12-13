import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
await page.click('#b-ride')
await page.waitForTimeout(500)

// vehicle metrics
const m = await page.evaluate(() => {
  const b = window.game.bike
  const parts = { chassis: b.chassis, rear: b.rear, front: b.front, rider: b.rider, head: b.head }
  const out = {}
  for (const [k, bd] of Object.entries(parts)) out[k] = { m: +bd.getMass().toFixed(2), I: +bd.getInertia().toFixed(3) }
  const c = b.chassis
  return { parts: out, com: c.getWorldCenter(), pos: c.getPosition() }
})
console.log('metrics:', JSON.stringify(m))

// fine trace: W only from standstill (does pure throttle wheelie?)
await page.evaluate(() => { window.game.restartLevel(); window.__t = []; window.__i = setInterval(() => { const c = window.game.bike.chassis; window.__t.push(+c.getAngle().toFixed(2)) }, 100) })
const holdKey = async (code, down) => page.evaluate(([k, d]) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: k, bubbles: true })), [code, down])
await holdKey('KeyW', true)
await page.waitForTimeout(2500)
await holdKey('KeyW', false)
const t1 = await page.evaluate(() => { clearInterval(window.__i); return window.__t })
console.log('W only, angle/100ms:', t1.join(','))

await page.evaluate(() => { window.game.restartLevel(); window.__t = []; window.__i = setInterval(() => { const c = window.game.bike.chassis; window.__t.push(+c.getAngle().toFixed(2)) }, 100) })
await holdKey('KeyW', true); await holdKey('KeyA', true)
await page.waitForTimeout(2500)
await holdKey('KeyW', false); await holdKey('KeyA', false)
const t2 = await page.evaluate(() => { clearInterval(window.__i); return window.__t })
console.log('W+A, angle/100ms:', t2.join(' '))
await browser.close()
