import { World, Vec2, Contact } from 'planck'
import { Bike, BIKES, TUNING, Part } from './bike'
import { LevelRT, buildLevel } from './level'
import { LEVELS } from './levels'
import { Input } from './input'
import { AudioSys } from './audio'
import { Particles } from './particles'
import { Save } from './save'
import { UI } from './ui'
import { Pose, Scene, drawScene } from './render'

const STEP = 1 / 60

export type Cause = 'head' | 'impact' | 'fell' | 'fuel' | 'stuck'

export const fmtTime = (t: number) => {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(1).padStart(4, '0')}`
}

export class Game {
  ctx: CanvasRenderingContext2D
  dpr = 1
  w = 0
  h = 0
  baseZoom = 50

  state: 'menu' | 'playing' | 'over' | 'complete' = 'menu'
  paused = false

  world!: World
  level!: LevelRT
  bike: Bike | null = null
  levelId = 0

  time = 0
  levelTime = 0
  crashes = 0
  cans = 0
  fuel = 100
  checkpoint = -1

  slowmo = 1
  slowmoT = 0
  deadT = -1
  lastCause: Cause = 'impact'
  stallT = -1
  upsideT = 0
  maxX = 0
  noProgressT = 0
  warned26 = false
  warned13 = false

  cam = { x: 0, y: 2, shake: 0, zoom: 0 }
  particles = new Particles()
  pendingCrash: Cause | null = null
  pendingBreaks: { fixture: ReturnType<Contact['getFixtureA']> }[] = []
  lastContact: any = null
  dustAcc = 0
  smokeAcc = 0

  private acc = 0
  private last = 0
  private menuT = 0

  constructor(
    public canvas: HTMLCanvasElement,
    public input: Input,
    public audio: AudioSys,
    public save: Save,
    public ui: UI,
  ) {
    this.ctx = canvas.getContext('2d')!
    this.resize()
    window.addEventListener('resize', () => this.resize())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing' && !this.paused) this.ui.togglePause(this)
    })
  }

  /** scenic level behind the menu */
  private get backdrop() { return 1 }

  boot() {
    this.loadLevel(this.backdrop, true)
    this.state = 'menu'
    this.cam.y = 2.5
    this.last = performance.now()
    requestAnimationFrame(this.frame)
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
    this.baseZoom = Math.max(30, Math.min(64, this.h / 13))
    if (!this.cam.zoom) this.cam.zoom = this.baseZoom
  }

  /* ============================= world building ============================= */

  loadLevel(id: number, menuMode = false, at?: { x: number; y: number }) {
    this.levelId = id
    this.world = new World({ gravity: new Vec2(0, TUNING.gravity) })
    this.level = buildLevel(LEVELS[id], this.world)
    this.world.on('begin-contact', (c) => this.onContact(c, true))
    this.world.on('end-contact', (c) => this.onContact(c, false))
    this.particles.clear()
    this.pendingCrash = null
    this.pendingBreaks.length = 0
    this.slowmo = 1
    this.slowmoT = 0
    this.deadT = -1
    this.stallT = -1
    this.upsideT = 0
    this.maxX = at ? at.x : this.level.spawn.x
    this.noProgressT = 0
    this.warned26 = this.warned13 = false
    this.levelTime = 0
    this.dustAcc = 0
    if (menuMode) { this.bike = null; return }

    const spec = BIKES[this.save.bike] ?? BIKES[0]
    this.cans = 0
    this.crashes = 0
    this.time = 0
    this.checkpoint = -1
    this.fuel = this.level.fuel
    const p = at ?? { x: this.level.spawn.x, y: this.level.spawn.y + spec.wheelR + 0.55 }
    this.bike = new Bike(this.world, p.x, p.y, spec)
    this.cam.x = p.x
    this.cam.y = p.y
    this.cam.shake = 0
    this.acc = 0
    this.audio.init()
  }

  startLevel(id: number) {
    this.loadLevel(id)
    this.state = 'playing'
    this.ui.showGame()
    this.ui.toast(`${LEVELS[id].name}  ·  PAR ${fmtTime(this.level.par)}`)
    if (!this.save.tutorialSeen && id <= 1) this.ui.showTutorial()
  }

  rideNext() {
    let id = 0
    for (let i = 0; i < LEVELS.length; i++) {
      if (i > this.save.unlocked) break
      id = i
      if (!this.save.best[i] || this.save.best[i].stars < 1) break
    }
    this.startLevel(id)
  }

  respawn() {
    const idx = this.checkpoint
    const keepTime = this.time
    const keepCrashes = this.crashes
    const at = idx >= 0 ? this.level.checkpoints[idx] : undefined
    this.loadLevel(this.levelId, false, at ? { x: at.x, y: at.y + this.bike!.spec.wheelR + 0.9 } : undefined)
    this.state = 'playing'
    this.time = keepTime
    this.crashes = keepCrashes
    this.checkpoint = idx
    this.level.checkpoints.forEach((c, i) => { if (i <= idx) c.passed = true })
    if (at) this.fuel = Math.max(this.fuel, TUNING.respawnFuel)
    this.ui.showGame()
    this.ui.toast('BACK ON THE BIKE')
  }

  restartLevel() {
    this.startLevel(this.levelId)
  }

  nextLevel() {
    const n = this.levelId + 1
    if (n < LEVELS.length) this.startLevel(n)
    else this.toMenu()
  }

  toMenu() {
    this.state = 'menu'
    this.loadLevel(this.backdrop, true)
    this.cam.y = 2.5
    this.ui.showMenu()
  }

  /* ============================= contacts ============================= */

  private onContact(c: Contact, begin: boolean) {
    const bike = this.bike
    if (!bike || bike.dead) return
    const ua = c.getFixtureA().getUserData() as any
    const ub = c.getFixtureB().getUserData() as any
    if (!ua?.part && !ub?.part) return
    const bikeFix = ua?.part ? c.getFixtureA() : c.getFixtureB()
    const otherFix = bikeFix === c.getFixtureA() ? c.getFixtureB() : c.getFixtureA()
    const other: string | undefined = (otherFix.getUserData() as any)?.kind
    const part: Part = ua?.part ? ua.part : ub.part
    const body = bikeFix.getBody()
    // impact speed along the contact normal (scrapes don't count, hits do)
    const impact = (() => {
      try {
        const wm = c.getWorldManifold(null)
        if (!wm || !wm.points.length) return body.getLinearVelocity().length()
        const p = wm.points[0]
        const vb = otherFix.getBody().isStatic() ? null : otherFix.getBody().getLinearVelocityFromWorldPoint(p)
        const va = body.getLinearVelocityFromWorldPoint(p)
        const n = wm.normal
        const rvx = va.x - (vb ? vb.x : 0), rvy = va.y - (vb ? vb.y : 0)
        const imp = Math.abs(rvx * n.x + rvy * n.y)
        this.lastContact = { other, part, imp: +imp.toFixed(2), spd: +body.getLinearVelocity().length().toFixed(2) }
        return imp
      } catch (e) {
        this.lastContact = { other, part, err: String(e).slice(0, 80) }
        return body.getLinearVelocity().length()
      }
    })()

    if (part === 'rear' || part === 'front') {
      const wasAir = bike.rearC === 0 && bike.frontC === 0
      if (begin) part === 'rear' ? bike.rearC++ : bike.frontC++
      else part === 'rear' ? bike.rearC-- : bike.frontC--
      if (!begin) return
      const v = body.getLinearVelocity()
      if (other === 'rock' && impact > 8) { this.pendingCrash = 'impact'; return }
      if (other === 'barrier' && impact > 5) this.pendingBreaks.push({ fixture: otherFix })
      if (other === 'crate' && impact > 9) this.pendingBreaks.push({ fixture: otherFix })
      if (wasAir && v.y < -5.5) {
        // hard landing
        const i = Math.min(1, -v.y / 13)
        this.audio.thump(i)
        const p = body.getPosition()
        this.particles.dustBurst(p.x, p.y - bike.spec.wheelR, 6 + Math.round(i * 10), -Math.sign(v.x) || -1, Math.min(2, i * 2))
        this.cam.shake = Math.max(this.cam.shake, i * 0.5)
      }
    } else if (part === 'chassis') {
      if (!begin) return
      if (other === 'terrain' && impact > TUNING.crashSpeedChassis) this.pendingCrash = 'impact'
      if ((other === 'rock' || other === 'obst') && impact > TUNING.crashSpeedRock) this.pendingCrash = 'impact'
      if (other === 'barrier' && impact > 5) this.pendingBreaks.push({ fixture: otherFix })
      if (other === 'crate' && impact > 9) this.pendingBreaks.push({ fixture: otherFix })
      if (impact > 3.5) {
        this.audio.thump(Math.min(0.7, impact / 14))
        this.cam.shake = Math.max(this.cam.shake, Math.min(0.5, impact / 26))
      }
    } else {
      // rider torso / head touched something solid
      if (begin && !bike.dead) this.pendingCrash = 'head'
    }
  }

  private processBreaks() {
    for (const br of this.pendingBreaks) {
      const ud = br.fixture.getUserData() as any
      const rt = ud?.ref
      if (!rt || rt.dead) continue
      rt.dead = true
      const p = rt.body.getPosition()
      this.world.destroyBody(rt.body)
      this.particles.debris(p.x, p.y, 12)
      this.audio.shatter()
      this.cam.shake = Math.max(this.cam.shake, 0.45)
    }
    this.pendingBreaks.length = 0
  }

  /* ============================= simulation ============================= */

  private step(dt: number) {
    const b = this.bike!
    b.update(dt, this.input.accel, this.input.brake, this.input.leanBack, this.input.leanFwd)
    this.world.step(dt, 8, 3)
    this.levelTime += dt
    this.time += dt
    this.level.time = this.levelTime

    // recount wheel ground contacts from the live contact list — immune to
    // counters leaking when bodies (barriers, crates) are destroyed mid-contact
    {
      let rC = 0, fC = 0
      for (let c = this.world.getContactList(); c; c = c.getNext()) {
        if (!c.isTouching()) continue
        const ua = c.getFixtureA().getUserData() as any
        const ub = c.getFixtureB().getUserData() as any
        const part = ua?.part ?? ub?.part
        if (part === 'rear') rC++
        else if (part === 'front') fC++
      }
      b.rearC = rC
      b.frontC = fC
    }

    b.enforceSuspension()

    // moving platforms — S-curve sweep with zero velocity at the extremes
    // (gentle reversals, natural dwell for boarding)
    for (const m of this.level.movers) {
      const d = m.def
      const th = (this.levelTime * Math.PI * 2) / d.period + d.phase
      const s = Math.sin(th)
      const shaped = Math.sign(s) * (0.5 + 0.5 * Math.abs(s))
      const nx = d.x + d.ax * shaped
      const ny = d.y + d.ay * shaped
      const dshaped = Math.sign(s) * (2 * Math.PI / d.period) * 0.5 * Math.cos(th)
      m.body.setTransform(new Vec2(nx, ny), 0)
      m.body.setLinearVelocity(new Vec2(d.ax * dshaped, d.ay * dshaped))
    }

    this.processBreaks()

    if (this.pendingCrash) {
      const cause = this.pendingCrash
      this.pendingCrash = null
      this.crash(cause)
    }

    // wedged upside-down (e.g. landed on the back in a ditch): the rider is
    // hanging — count it as a crash even if no sensor touches
    {
      const na = Math.atan2(Math.sin(b.chassis.getAngle()), Math.cos(b.chassis.getAngle()))
      if (!b.dead && !b.air && Math.abs(na) > 2.4) {
        this.upsideT += dt
        if (this.upsideT > 0.8) { this.upsideT = 0; this.crash('head') }
      } else this.upsideT = 0
    }

    // terminal velocity: extreme falls tunnel through thin terrain edges
    const cv = b.chassis.getLinearVelocity()
    if (cv.y < -30) b.chassis.setLinearVelocity(new Vec2(cv.x, -30))

    // general jam detector: alive but no forward progress for 6s
    // (wedged on a barrier, folded in a ditch…) — skip while waiting on movers
    {
      if (!b.dead) {
        const p = b.chassis.getPosition().x
        if (p > this.maxX + 0.4) { this.maxX = p; this.noProgressT = 0 }
        else this.noProgressT += dt
        if (this.noProgressT > 6 && b.speed < 8) {
          const nearMover = this.level.movers.some((m) => Math.abs(m.body.getPosition().x - p) < m.def.w / 2 + 2.5)
          if (!nearMover) { this.noProgressT = 0; this.crash('stuck') }
        }
      }
    }

    // fuel
    if (!b.stalled && !b.dead) {
      this.fuel = Math.max(0, this.fuel - (TUNING.burnIdle + b.throttle * TUNING.burnThrottle) * dt)
      if (this.fuel <= 0) {
        b.stall()
        this.stallT = TUNING.stallTime
      }
      if (this.fuel < 26 && !this.warned26) { this.warned26 = true; this.audio.beepLow(); this.ui.toast('LOW FUEL') }
      if (this.fuel < 13 && !this.warned13) { this.warned13 = true; this.audio.beepLow(); this.ui.toast('FUEL CRITICAL') }
    } else if (b.stalled && !b.dead) {
      // sputter: engine dies with a wobble and smoke
      this.stallT -= dt
      b.chassis.applyTorque(Math.sin(this.levelTime * 42) * 22)
      this.smokeAcc += dt
      while (this.smokeAcc > 0.09) {
        this.smokeAcc -= 0.09
        const e = b.chassis.getWorldPoint(new (Vec2)(-0.58, -0.1))
        this.particles.puff(e.x, e.y, -1 - Math.random(), 0.4 + Math.random() * 0.8)
      }
      if (this.stallT <= 0) { this.gameOver('fuel'); return }
    }

    // pickups
    const cp = b.chassis.getPosition()
    for (const p of this.level.pickups) {
      if (p.taken) continue
      const dx = p.x - cp.x, dy = p.y - cp.y
      if (dx * dx + dy * dy < 1.15) {
        p.taken = true
        this.cans++
        this.fuel = Math.min(TUNING.fuelMax, this.fuel + TUNING.pickupValue)
        this.warned26 = this.warned13 = false
        this.audio.chime()
        this.particles.sparkle(p.x, p.y, 14)
      }
    }

    // checkpoints
    this.level.checkpoints.forEach((c, i) => {
      if (!c.passed && cp.x > c.x) {
        c.passed = true
        this.checkpoint = i
        this.audio.checkpoint()
        this.ui.toast('CHECKPOINT')
      }
    })

    // finish line
    if (cp.x >= this.level.finishX) { this.completeLevel(); return }

    // fell out of the world
    if (cp.y < this.level.killY) this.crash('fell')

    // rear-wheel dust
    this.dustAcc += dt
    if (b.rearC > 0 && !b.dead) {
      const spin = Math.abs(b.rear.getAngularVelocity()) * b.spec.wheelR
      const slip = Math.abs(spin - Math.abs(b.chassis.getLinearVelocity().x))
      const rate = 0.022 + Math.min(0.06, slip * 0.006)
      while (this.dustAcc > rate) {
        this.dustAcc -= rate
        const p = b.rear.getPosition()
        this.particles.dustBurst(p.x, p.y - b.spec.wheelR, 1, -1, Math.min(2, 0.5 + slip * 0.25))
      }
    } else this.dustAcc = 0

    this.particles.update(dt)

    // camera
    const v = b.chassis.getLinearVelocity()
    const cp2 = b.chassis.getPosition()
    const lookX = cp2.x + Math.max(-2, Math.min(7, v.x * 0.55))
    const lookY = cp2.y + Math.max(-1.5, Math.min(2.5, v.y * 0.25)) + 1.3
    const k = 1 - Math.exp(-5 * dt)
    this.cam.x += (lookX - this.cam.x) * k
    this.cam.y += (lookY - this.cam.y) * k * 0.8
    this.cam.shake = Math.max(0, this.cam.shake - dt * 2.2)
    const zoomTarget = this.baseZoom * (1 - Math.min(0.12, this.speedKmh / 500))
    this.cam.zoom += (zoomTarget - this.cam.zoom) * k
  }

  get speedKmh() { return this.bike ? this.bike.speed * 3.6 : 0 }

  crash(cause: Cause) {
    const b = this.bike
    if (!b) return
    if (b.dead) { this.gameOver(cause); return }
    this.lastCause = cause
    this.crashes++
    b.ragdoll()
    this.audio.crash()
    this.cam.shake = 1
    this.slowmo = 0.35
    this.slowmoT = 0.65
    this.deadT = 1.6
  }

  gameOver(cause: Cause) {
    if (this.state !== 'playing') return
    this.state = 'over'
    this.lastCause = cause
    this.audio.engine(0, 0, false)
    this.audio.skid(0)
    this.ui.showOver(this, cause)
  }

  private completeLevel() {
    if (this.state !== 'playing') return
    this.state = 'complete'
    const t = this.time
    let stars = 1
    if (t <= this.level.par && this.crashes <= 2) stars = 2
    if (t <= this.level.par * 0.8 && this.crashes === 0 && this.fuel >= 25) stars = 3
    const prev = this.save.best[this.levelId]
    const isRecord = !prev || t < prev.time
    this.save.record(this.levelId, t, stars)
    this.save.unlocked = Math.max(this.save.unlocked, Math.min(this.levelId + 1, LEVELS.length - 1))
    this.save.flush()
    this.audio.finish()
    const p = this.bike!.chassis.getPosition()
    this.particles.confetti(p.x, p.y + 2, 90)
    this.ui.showComplete(this, t, stars, isRecord)
  }

  /* ============================= loop ============================= */

  frame = (ts: number) => {
    requestAnimationFrame(this.frame)
    let dt = (ts - this.last) / 1000
    this.last = ts
    if (!isFinite(dt) || dt <= 0) dt = STEP
    dt = Math.min(dt, 0.05)

    if (this.input.edge('KeyM')) {
      this.save.muted = !this.save.muted
      this.audio.setMuted(this.save.muted)
      this.save.flush()
      this.ui.toast(this.save.muted ? 'MUTED' : 'SOUND ON')
    }

    if (this.state === 'playing') {
      if (this.input.edge('Escape') && this.ui.tutorialVisible) {
        this.ui.dismissTutorial()
      } else if (this.input.edge('Escape')) {
        this.ui.togglePause(this)
      } else if (this.paused) {
        if (this.input.edge('KeyR')) { this.paused = false; this.restartLevel() }
      } else if (this.bike && this.bike.dead && this.input.edge('Space')) {
        this.respawn()
      } else if (this.input.edge('KeyR')) {
        this.restartLevel()
      } else {
        if (this.slowmoT > 0) {
          this.slowmoT -= dt
          if (this.slowmoT <= 0) this.slowmo = 1
        }
        this.acc += dt * this.slowmo
        let n = 0
        while (this.acc >= STEP && n < 4) { this.step(STEP); this.acc -= STEP; n++ }
        if (n >= 4) this.acc = 0
        if (this.bike && this.bike.dead) {
          this.deadT -= dt
          if (this.deadT <= 0) this.gameOver(this.lastCause)
        }
        if (this.ui.tutorialVisible && this.input.anyEdge()) this.ui.dismissTutorial()
      }
    } else if (this.state === 'over') {
      if (this.input.edge('Space') || this.input.edge('KeyR')) this.respawn()
    } else if (this.state === 'complete') {
      if (this.input.edge('Space') || this.input.edge('Enter')) this.nextLevel()
    } else {
      // menu: slow scenic pan + idle world
      this.menuT += dt
      this.level.time = this.menuT
      const span = Math.max(20, this.level.finishX - 34)
      this.cam.x = 12 + (0.5 + 0.5 * Math.sin(this.menuT * 0.07)) * span
      this.world.step(STEP, 6, 2)
    }

    // engine audio
    const b = this.bike
    let rpm01 = 0
    if (b && !b.dead) {
      const spd = Math.abs(b.chassis.getLinearVelocity().x)
      const gear = Math.min(3, Math.floor(spd / 6))
      const f = (spd - gear * 6) / 6
      const spin01 = Math.min(1, Math.abs(b.rear.getAngularVelocity()) / b.spec.maxSpin)
      rpm01 = Math.max(spin01, 0.25 + 0.72 * f)
      if (b.stalled) rpm01 *= 0.3
    }
    const running = this.state === 'playing' && !this.paused && !!b && !b.dead
    this.audio.engine(rpm01, b?.throttle ?? 0, running, !!b?.stalled && !b.dead)
    if (b && running && b.brake > 0.4 && b.speed > 4 && b.rearC > 0) this.audio.skid(Math.min(1, b.speed / 12))
    else this.audio.skid(0)

    this.render()
    this.ui.updateHUD(this)
    this.input.endFrame()
  }

  render() {
    const { ctx, w, h } = this
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    const pose: Pose | null = this.bike
      ? {
          c: pt3(this.bike.chassis),
          rear: pt3(this.bike.rear),
          front: pt3(this.bike.front),
          rider: pt3(this.bike.rider),
          head: { x: this.bike.head.getPosition().x, y: this.bike.head.getPosition().y },
          lean: this.bike.lean,
          dead: this.bike.dead,
        }
      : null
    const sc: Scene = {
      level: this.state === 'menu' ? this.level : this.level,
      pose, cam: this.cam, zoom: this.cam.zoom,
      time: this.state === 'menu' ? this.menuT : this.levelTime,
      speed: this.bike ? this.bike.speed : 0,
      spec: this.bike ? this.bike.spec : BIKES[this.save.bike] ?? BIKES[0],
    }
    drawScene(ctx, sc, w, h)
  }
}

function pt3(b: { getPosition(): { x: number; y: number }; getAngle(): number }) {
  const p = b.getPosition()
  return { x: p.x, y: p.y, a: b.getAngle() }
}
