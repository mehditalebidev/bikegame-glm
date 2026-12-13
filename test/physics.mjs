/**
 * Physics probe: runs scripted input sequences on the real game and samples
 * state every 100ms, printing a compact trace + verdicts.
 * Usage: node test/physics.mjs [probe]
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
await page.waitForTimeout(800)
await page.click('#b-ride')
await page.waitForTimeout(500)

const probe = process.argv[2] || 'all'

// sampling loop inside the page — samples game state every 80ms
await page.evaluate(() => {
  window.__trace = []
  window.__t0 = performance.now()
  window.__timer = setInterval(() => {
    const g = window.game
    if (!g.bike) return
    const c = g.bike.chassis
    const p = c.getPosition(), v = c.getLinearVelocity()
    window.__trace.push({
      t: +((performance.now() - window.__t0) / 1000).toFixed(2),
      x: +p.x.toFixed(2), y: +p.y.toFixed(2),
      a: +c.getAngle().toFixed(2), vx: +v.x.toFixed(1), vy: +v.y.toFixed(1),
      g: g.bike.air ? 0 : 1, d: g.bike.dead ? 1 : 0, st: g.state,
    })
  }, 80)
})

const setKey = (code, down) => page.evaluate(([k, d]) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: k, bubbles: true })), [code, down])
const run = async (codes, dur) => {
  for (const c of codes) await setKey(c, true)
  await page.waitForTimeout(dur)
  for (const c of codes) await setKey(c, false)
}
const trace = () => page.evaluate(() => { clearInterval(window.__timer); return window.__trace })
const maxAngle = (tr) => Math.max(...tr.map((s) => Math.abs(s.a)))

let verdicts = []

// ---- 1. top speed ----
if (probe === 'all' || probe === 'speed') {
  await run(['KeyW'], 4000)
  let tr = await page.evaluate(() => window.__trace.slice(-10))
  const vmax = Math.max(...tr.map((s) => s.vx))
  verdicts.push(['top speed', vmax, vmax > 14 ? 'OK' : 'TOO SLOW'])
  // ---- 2. braking ----
  await run(['KeyS'], 1500)
  tr = await page.evaluate(() => window.__trace.slice(-14))
  const vAfter = Math.max(...tr.map((s) => s.vx))
  verdicts.push(['brake to', vAfter, vAfter < 6 ? 'OK' : 'BRAKE WEAK'])
  // restart clean
  await page.evaluate(() => window.game.restartLevel())
  await page.waitForTimeout(600)
}

if (probe === 'all' || probe === 'wheelie') {
  if (probe === 'wheelie') await page.evaluate(() => window.game.restartLevel()), await page.waitForTimeout(600)
  // ---- 3. wheelie: moderate lean ----
  await run(['KeyW', 'KeyA'], 1500)
  const tr = await page.evaluate(() => window.__trace)
  const amax = Math.max(...tr.map((s) => Math.abs(s.a)))
  const alive = tr[tr.length - 1].d === 0
  verdicts.push(['wheelie maxAngle', Math.max(...tr.map((s) => s.a)).toFixed(2), (amax > 0.25 && amax < 2.5 && alive) ? 'OK' : 'CHECK'])
  await page.evaluate(() => window.game.restartLevel())
  await page.waitForTimeout(600)
}

if (probe === 'all' || probe === 'air') {
  // ---- 4. air rotation over the first jump ----
  // test range: small jump kicker at ~x=35 (flat 6+4+7+3+9+2+9 +6) ≈ x46? use generous ride
  await run(['KeyW'], 3400) // ride to & up the hill, over crest, down
  // now near the small jump; full throttle through it with lean fwd then back
  await run(['KeyW', 'KeyA'], 700)
  let tr = await page.evaluate(() => window.__trace.slice(-30))
  const airSamples = tr.filter((s) => s.g === 0 && s.d === 0)
  const airA = airSamples.length ? Math.max(...airSamples.map((s) => s.a)) : 'none'
  verdicts.push(['air leanBack angle', typeof airA === 'number' ? airA.toFixed(2) : airA, airSamples.length ? 'sampled' : 'NO AIRTIME'])
  await page.evaluate(() => window.game.restartLevel())
  await page.waitForTimeout(600)
}

if (probe === 'all' || probe === 'fuel') {
  // ---- 5. fuel out ----
  await page.evaluate(() => { window.game.fuel = 0.2 })
  await page.waitForTimeout(2600)
  const st = await page.evaluate(() => ({ state: window.game.state, stalled: window.game.bike.stalled }))
  verdicts.push(['fuel-out →', JSON.stringify(st), st.state === 'over' && st.stalled ? 'OK' : 'FAIL'])
}

if (probe === 'all' || probe === 'crash') {
  // ---- 6. crash + respawn ----
  await page.evaluate(() => window.game.crash('head'))
  await page.waitForTimeout(2200)
  const st1 = await page.evaluate(() => window.game.state)
  await page.keyboard.press('Space')
  await page.waitForTimeout(700)
  const st2 = await page.evaluate(() => ({ state: window.game.state, dead: window.game.bike.dead, crashed: window.game.crashes }))
  verdicts.push(['crash→respawn', `${st1}→${JSON.stringify(st2)}`, st1 === 'over' && st2.state === 'playing' && !st2.dead ? 'OK' : 'FAIL'])
}

console.log('---- verdicts ----')
for (const [name, val, v] of verdicts) console.log(`${name}: ${val} → ${v}`)
if (errors.length) console.log('PAGE ERRORS:', errors)
await browser.close()
