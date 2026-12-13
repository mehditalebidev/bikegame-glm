/**
 * Autopilot level-completion test. A dumb-but-lucky bot rides each level:
 * full throttle, airborne pitch correction, brake on steep downslopes.
 * Verifies every level is physically completable.
 * Usage: node test/autopilot.mjs [levelId] [timeoutSec]
 */
import { chromium } from 'playwright-core'

const levelId = Number(process.argv[2] ?? 1)
const timeoutS = Number(process.argv[3] ?? 150)

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
const waitGame = async () => {
  for (let i = 0; i < 30; i++) {
    if (await page.evaluate(() => !!window.game).catch(() => false)) return
    await page.waitForTimeout(500)
  }
  throw new Error('game never loaded')
}
await waitGame()
await page.waitForTimeout(700)

// unlock everything for the test
const unlock = async () => {
  for (let i = 0; i < 20; i++) {
    const ok = await page.evaluate((id) => { if (!window.game) return false; window.game.save.unlocked = id; window.game.startLevel(id); return true }, levelId).catch(() => false)
    if (ok) return
    await page.waitForTimeout(600)
    await waitGame()
  }
  throw new Error('could not unlock')
}
await unlock()
await page.waitForTimeout(600)

// the bot: an interval that presses/releases keys based on state
await page.evaluate(() => {
  // expose a ground-height lookup for the bot's lookahead braking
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
  const down = new Set()
  const apply = (code, want) => {
    if (want === down.has(code)) return
    want ? down.add(code) : down.delete(code)
    window.dispatchEvent(new KeyboardEvent(want ? 'keydown' : 'keyup', { code, bubbles: true }))
  }
  window.__trace2 = []
  window.__bot = setInterval(() => {
    const g = window.game
    if (!g.bike) return
    const b = g.bike
    const a = b.chassis.getAngle()
    const air = b.air
    const v = b.chassis.getLinearVelocity()
    const pos = b.chassis.getPosition()
    window.__trace2.push({ x: +pos.x.toFixed(1), a: +a.toFixed(2), vy: +v.y.toFixed(1), vx: +v.x.toFixed(1), air: air ? 1 : 0, d: b.dead ? 1 : 0, kA: down.has('KeyA') ? 1 : 0 })
    if (window.__trace2.length > 400) window.__trace2.shift()

    // --- moving platform routine: wait for it, ride it, roll off ---
    for (const m of g.level.movers) {
      const d = m.def
      const mp = m.body.getPosition()
      const nearEdge = d.x - d.w / 2 - d.ax
      const approaching = !air && pos.x > nearEdge - 6 && pos.x < nearEdge - 0.2 && Math.abs(pos.y - d.y) < 2.2
      const onPlat = !air && Math.abs(pos.x - mp.x) < d.w / 2 + 0.5 && Math.abs(pos.y - mp.y) < 1.5
      if (approaching || onPlat) {
        if (!onPlat) {
          // stop near the lip first, then creep on only when the platform is
          // flush with the near edge
          const platFlush = Math.abs(mp.x - (d.x - d.ax)) < 1.3
          const slow = Math.abs(v.x) < 3.5
          const roll = platFlush && slow
          apply('KeyW', roll)
          apply('KeyS', !roll && pos.x > nearEdge - 4)
          apply('KeyA', false); apply('KeyD', false)
        } else {
          // aboard: brake and get carried; roll off only when flush with the far side
          const farFlush = Math.abs(mp.x - (d.x + d.ax)) < 1.2
          apply('KeyW', farFlush)
          apply('KeyS', !farFlush)
          apply('KeyA', false); apply('KeyD', false)
        }
        return
      }
    }

    // pitch correction in air (proportional, damped — no bang-bang saturation)
    if (air) {
      const w = b.chassis.getAngularVelocity()
      apply('KeyA', a < -0.08 && w < 1.2)
      apply('KeyD', a > 0.22 && w > -1.2)
      apply('KeyW', !(a < -0.9))
      apply('KeyS', false)
    } else {
      apply('KeyA', false)
      // pitch RELATIVE TO THE GROUND — a steep climb reads as a big world angle
      const rw = b.rear.getPosition(), fw = b.front.getPosition()
      const chord = Math.atan2(fw.y - rw.y, fw.x - rw.x)
      const pitch = a - chord
      apply('KeyD', pitch > 0.12)
      // brake before drops (whoops, descents) — full speed into them crashes
      const gAhead = window.__groundY(pos.x + 3.2)
      const gHere = window.__groundY(pos.x)
      const dropAhead = gHere - gAhead > 0.7
      apply('KeyS', dropAhead && Math.abs(v.x) > 11.5)
      apply('KeyW', !(pitch > 0.95) && !(dropAhead && Math.abs(v.x) > 13.5))
      if (pitch > 0.45 && Math.abs(v.x) < 0.8) { apply('KeyW', true); apply('KeyD', true) }
    }
    // throttle always unless airborne nose-down steeply, or looping out on the rear wheel
    apply('KeyW', !(air && a < -0.9) && !(!air && a > 0.7))
    // brake hard if upside-down-ish on ground
    apply('KeyS', !air && a < -1.0)
  }, 40)
})

// also auto-respawn on game over so the run keeps going
const deadline = Date.now() + timeoutS * 1000
let respawns = 0
while (Date.now() < deadline) {
  await page.waitForTimeout(500)
  const st = await page.evaluate(() => ({ state: window.game.state, x: window.game.bike ? +window.game.bike.chassis.getPosition().x.toFixed(1) : -1, t: +window.game.time.toFixed(1), crashes: window.game.crashes }))
  if (st.state === 'complete') {
    console.log(`LEVEL ${levelId} COMPLETE by bot in ${st.t}s, crashes: ${st.crashes}`)
    await page.screenshot({ path: '/tmp/opencode/shots/bot-complete.png' })
    break
  }
  if (Math.floor(Date.now() / 10000) !== Math.floor((Date.now() - 500) / 10000)) console.log(`  progress: x=${st.x} t=${st.t}s crashes=${st.crashes}`)
  if (st.state === 'over') {
    respawns++
    if (respawns > 150) { console.log(`LEVEL ${levelId}: too many failures (x=${st.x}) — possibly impossible or bot too dumb`); break }
    const cause = await page.evaluate(() => window.game.lastCause + ' a=' + (window.game.bike.chassis.getAngle()).toFixed(2) + ' vy=' + (window.game.bike.chassis.getLinearVelocity().y).toFixed(1) + ' y=' + (window.game.bike.chassis.getPosition().y).toFixed(2))
    const trace = await page.evaluate(() => window.__trace2.slice(-26).map((t) => `${t.x}:${t.a}/a${t.air}${t.kA?'A':''}`).join(' '))
    console.log(`fail #${respawns}: x=${st.x} cause=${cause}`)
    console.log('  trace:', trace)
    await page.evaluate(() => window.game.respawn())
  }
}
if (Date.now() >= deadline) {
  const dbg = await page.evaluate(() => {
    const g = window.game
    if (!g.bike) return 'no bike'
    const c = g.bike.chassis
    const groundY = (x) => {
      for (const pts of g.level.paths) {
        if (x < pts[0].x || x > pts[pts.length - 1].x) continue
        for (let i = 1; i < pts.length; i++) {
          if (x <= pts[i].x) { const a = pts[i - 1], b2 = pts[i]; const t = (x - a.x) / Math.max(1e-6, b2.x - a.x); return a.y + (b2.y - a.y) * t }
        }
      }
      return 0
    }
    return JSON.stringify({
      x: +c.getPosition().x.toFixed(2), y: +c.getPosition().y.toFixed(2), ground: +groundY(c.getPosition().x).toFixed(2),
      vx: +c.getLinearVelocity().x.toFixed(2), a: +c.getAngle().toFixed(2),
      rear: { x: +g.bike.rear.getPosition().x.toFixed(2), y: +g.bike.rear.getPosition().y.toFixed(2), w: +g.bike.rear.getAngularVelocity().toFixed(1) },
      front: { x: +g.bike.front.getPosition().x.toFixed(2), y: +g.bike.front.getPosition().y.toFixed(2) },
      air: g.bike.air, rearC: g.bike.rearC, frontC: g.bike.frontC, fuel: +g.fuel.toFixed(1), stalled: g.bike.stalled,
      trans: { r: +g.bike.rearJoint.getJointTranslation().toFixed(2), f: +g.bike.frontJoint.getJointTranslation().toFixed(2) },
    })
  })
  console.log(`LEVEL ${levelId}: TIMEOUT, bot state: ${dbg}`)
}
await page.evaluate(() => clearInterval(window.__bot))
if (errors.length) console.log('PAGE ERRORS:', errors)
await browser.close()
