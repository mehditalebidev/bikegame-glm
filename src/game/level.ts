import { World, Vec2, Box, Chain, Body } from 'planck'
import { CAT, MASK_SOLID } from './bike'

export type Vec = { x: number; y: number }

export interface Pickup { x: number; y: number; taken: boolean }
export interface Placed { x: number; y: number; w: number; h: number }
export interface MoverDef extends Placed { ax: number; ay: number; period: number; phase: number }

export interface MoverBody { def: MoverDef; body: Body }

export interface LevelRT {
  name: string
  theme: ThemeKey
  paths: Vec[][]
  pickups: Pickup[]
  plats: Placed[]
  movers: MoverBody[]
  crates: { body: Body; w: number; h: number; dead: boolean }[]
  rocks: Placed[]
  barriers: { body: Body; w: number; h: number; dead: boolean }[]
  checkpoints: { x: number; y: number; passed: boolean }[]
  signsCache: { x: number; y: number; text: string }[]
  time: number
  finishX: number
  spawn: Vec
  killY: number
  minY: number
  par: number
  fuel: number
}

export type ThemeKey = 'desert' | 'quarry' | 'dusk'

export interface LevelDef {
  id: number
  name: string
  theme: ThemeKey
  build: (b: LevelBuilder) => void
  fuel?: number
  par?: number
}

/**
 * Terrain cursor builder. All coordinates meters; y grows upward; the bike
 * rides toward +x. `seg` samples every ~0.55 m so terrain chains are smooth.
 */
export class LevelBuilder {
  cur: Vec[] = []
  paths: Vec[][] = []
  x = 0
  y: number
  pickups: { x: number; y: number }[] = []
  plats: Placed[] = []
  movers: MoverDef[] = []
  crates: Placed[] = []
  rocks: Placed[] = []
  barriers: Placed[] = []
  checkpoints: { x: number }[] = []
  signs: { x: number; text: string }[] = []
  finishX = -1

  constructor(public y0 = 0) {
    this.y = y0
    this.cur.push({ x: -2, y: y0 })
  }

  private seg(dx: number, dy: number, ease: (t: number) => number) {
    const n = Math.max(2, Math.ceil(Math.abs(dx) / 0.55))
    for (let i = 1; i <= n; i++) {
      const t = i / n
      this.cur.push({ x: this.x + dx * t, y: this.y + dy * ease(t) })
    }
    this.x += dx
    this.y += dy
  }

  flat(dx: number) { if (dx) this.seg(dx, 0, (t) => t) }
  /** smooth S-curve hill over dx with total height change dy */
  hill(dx: number, dy: number) { this.seg(dx, dy, (t) => t * t * (3 - 2 * t)) }
  bumps(dx: number, n: number, h: number) { for (let i = 0; i < n; i++) this.hill(dx / n, i % 2 ? -h : h) }
  /** take-off ramp: starts flat, steepens to the lip */
  kicker(dx: number, rise: number) { this.seg(dx, rise, (t) => Math.pow(t, 1.8)) }

  jump(dx: number, rise: number, gapLen: number, drop = 0) {
    this.kicker(dx, rise)
    // Far side auto-sized to the flight of a ~12 m/s launch so nobody clips
    // the far wall; faster riders simply overshoot onto the lower ground.
    const v = 12
    const th = Math.atan((1.8 * rise) / dx)
    const vx = v * Math.cos(th), vy = v * Math.sin(th)
    const t = gapLen / vx
    const flightY = vy * t - 13.5 * t * t          // height above lip at the far edge
    const effDrop = Math.max(drop, -flightY + 0.35)
    this.gap(gapLen)
    this.y -= effDrop
    this.cur[0].y = this.y
  }

  gap(len: number) {
    if (this.cur.length > 1) this.paths.push(this.cur)
    this.x += len
    this.cur = [{ x: this.x, y: this.y }]
  }

  bridge(len: number, h = 0.28) {
    const x0 = this.x, y = this.y
    this.gap(len)
    this.plats.push({ x: x0 + len / 2, y: y - h / 2, w: len + 0.7, h })
  }

  platformGap(len: number, w = 2.2, drop = 0) {
    const x0 = this.x
    this.gap(len)
    this.y -= drop
    this.cur[0].y = this.y
    this.plats.push({ x: x0 + len / 2, y: this.y - 0.18, w, h: 0.36 })
  }

  /**
   * Kicker ramp + gap + floating landing platform + lowered far side.
   * The platform top is placed ON the flight trajectory of a bike leaving the
   * lip at ~13.5 m/s, so a well-judged jump lands on it; slower riders pit out.
   */
  kickerGapPlat(kdx: number, krise: number, len: number, w = 2.6) {
    this.kicker(kdx, krise)
    const v = 12
    const th = Math.atan((1.8 * krise) / kdx)
    const vx = v * Math.cos(th), vy = v * Math.sin(th)
    const tMid = len / 2 / vx
    const yMid = this.y + vy * tMid - 13.5 * tMid * tMid
    const tFar = len / vx
    const yFar = this.y + vy * tFar - 13.5 * tFar * tFar
    const x0 = this.x
    this.gap(len)
    this.y = yFar - 0.35
    this.cur[0].y = this.y
    this.plats.push({ x: x0 + len / 2, y: yMid - 0.18, w, h: 0.36 })
  }

  /**
   * Gap crossed by a patrolling platform. amp is sized so the platform sweeps
   * flush against both edges — board it, ride, roll off. No kicker needed.
   */
  moverGap(len: number, period: number, w = 2.8) {
    const amp = len / 2 - w / 2 + 0.15
    this.mover(len, amp, 0, period, w)
  }

  mover(len: number, ax: number, ay: number, period: number, w = 2.8) {
    const x0 = this.x, y = this.y
    this.gap(len)
    this.movers.push({ x: x0 + len / 2, y: y - 0.18, w, h: 0.36, ax, ay, period, phase: this.movers.length * 1.7 })
  }

  crate(size = 0.6) { this.crates.push({ x: this.x, y: this.y + size / 2, w: size, h: size }) }
  crateRow(n: number, spacing = 1.0, size = 0.6) {
    for (let i = 0; i < n; i++) { this.crate(size); this.flat(spacing) }
  }
  crateStack() {
    const y = this.y
    for (let i = 0; i < 3; i++) this.crates.push({ x: this.x + i * 0.62, y: y + 0.31, w: 0.6, h: 0.6 })
    for (let i = 0; i < 2; i++) this.crates.push({ x: this.x + 0.31 + i * 0.62, y: y + 0.93, w: 0.6, h: 0.6 })
    this.flat(3.2)
  }
  rock(r = 0.55) { this.rocks.push({ x: this.x, y: this.y + r * 0.4, w: r * 2.2, h: r * 1.1 }) }
  barrier() { this.barriers.push({ x: this.x, y: this.y + 0.28, w: 0.22, h: 0.55 }) }

  sign(text: string) { this.signs.push({ x: this.x, text }) }

  fuel(h = 1.1) { this.pickups.push({ x: this.x, y: this.groundYAt(this.x) + h }) }
  fuelAt(dx: number, h: number) { const x = this.x + dx; this.pickups.push({ x, y: this.groundYAt(x) + h }) }
  /** arc of cans over a jump */
  fuelArc(span: number, n: number, hMax: number) {
    const x0 = this.x
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1)
      const x = x0 + span * t
      this.pickups.push({ x, y: this.groundYAt(x) + 0.9 + hMax * Math.sin(Math.PI * t) })
    }
  }

  checkpoint() { this.checkpoints.push({ x: this.x }) }

  groundYAt(x: number): number {
    const all = this.paths.length ? [...this.paths, this.cur] : [this.cur]
    for (const pts of all) {
      if (x < pts[0].x || x > pts[pts.length - 1].x) continue
      for (let i = 1; i < pts.length; i++) {
        if (x <= pts[i].x) {
          const a = pts[i - 1], b = pts[i]
          const t = (x - a.x) / Math.max(1e-6, b.x - a.x)
          return a.y + (b.y - a.y) * t
        }
      }
    }
    return this.y
  }

  finish() { this.finishX = this.x }
}

function groundYOf(b: LevelBuilder, x: number) { return b.groundYAt(x) }
function bStartX(b: LevelBuilder, i: number) { return b.paths[i][0].x }
function bStartY(b: LevelBuilder, i: number) { return b.paths[i][0].y }

export function buildLevel(def: LevelDef, world: World): LevelRT {
  const b = new LevelBuilder(0)
  def.build(b)
  if (b.finishX < 0) b.finish()
  if (b.cur.length > 1) b.paths.push(b.cur)

  // ---- terrain chains ----
  const ground = world.createBody()
  for (const pts of b.paths) {
    ground.createFixture({
      shape: new Chain(pts.map((p) => new Vec2(p.x, p.y)), false),
      friction: 0.95,
      filterCategoryBits: CAT.TERRAIN, filterMaskBits: CAT.BIKE | CAT.OBST,
      userData: { kind: 'terrain' },
    })
  }

  // boundary walls
  const wall = (x: number) => {
    const w = world.createBody({ position: new Vec2(x, 0) })
    w.createFixture({ shape: new Box(0.4, 34, new Vec2(0, 10)), filterCategoryBits: CAT.TERRAIN, filterMaskBits: CAT.BIKE, userData: { kind: 'terrain' } })
  }
  wall(-1.2)
  wall(b.finishX + 1.8)

  // pit floors under every gap — a fallen bike must land somewhere solid
  // (and crash on impact) instead of tunneling through a thin chain edge
  for (let i = 0; i + 1 < b.paths.length; i++) {
    const aEnd = b.paths[i][b.paths[i].length - 1]
    const bStart = b.paths[i + 1][0]
    const gapLen = bStartX(b, i + 1) - aEnd.x
    if (gapLen > 1.5) {
      const yBot = Math.min(aEnd.y, bStartY(b, i + 1)) - 8
      const fl = world.createBody({ position: new Vec2((aEnd.x + bStartX(b, i + 1)) / 2, yBot) })
      fl.createFixture({
        shape: new Box(gapLen / 2 + 1.5, 2.5), friction: 0.9,
        filterCategoryBits: CAT.TERRAIN, filterMaskBits: CAT.BIKE | CAT.OBST,
        userData: { kind: 'terrain' },
      })
    }
  }

  // ---- static platforms / bridges ----
  for (const p of b.plats) {
    const bd = world.createBody({ position: new Vec2(p.x, p.y) })
    bd.createFixture({
      shape: new Box(p.w / 2, p.h / 2), friction: 0.95,
      filterCategoryBits: CAT.TERRAIN, filterMaskBits: CAT.BIKE | CAT.OBST,
      userData: { kind: 'terrain' },
    })
  }

  // ---- moving platforms (kinematic) ----
  const movers: MoverBody[] = b.movers.map((m) => {
    const body = world.createBody({ type: 'kinematic', position: new Vec2(m.x, m.y) })
    body.createFixture({
      shape: new Box(m.w / 2, m.h / 2), friction: 1,
      filterCategoryBits: CAT.TERRAIN, filterMaskBits: CAT.BIKE | CAT.OBST,
      userData: { kind: 'terrain' },
    })
    return { def: m, body }
  })

  // ---- crates (dynamic, destructible at speed) ----
  const crates = b.crates.map((c) => ({ body: null as unknown as Body, w: c.w, h: c.h, dead: false }))
  crates.forEach((rt, i) => {
    const c = b.crates[i]
    const body = world.createBody({ type: 'dynamic', position: new Vec2(c.x, c.y) })
    body.createFixture({
      shape: new Box(c.w / 2, c.h / 2), density: 0.35, friction: 0.55, restitution: 0.05,
      filterCategoryBits: CAT.OBST, filterMaskBits: MASK_SOLID,
      userData: { kind: 'crate', ref: rt },
    })
    rt.body = body
  })

  // ---- rocks (static hazard) ----
  const rocks = b.rocks.map((r) => {
    const bd = world.createBody({ position: new Vec2(r.x, r.y) })
    bd.createFixture({
      shape: new Box(r.w / 2, r.h / 2, new Vec2(0, 0), 0.25), friction: 0.9,
      filterCategoryBits: CAT.OBST, filterMaskBits: MASK_SOLID,
      userData: { kind: 'rock' },
    })
    return r
  })

  // ---- breakable barriers (static until smashed) ----
  const barriers = b.barriers.map((r) => ({ body: null as unknown as Body, w: r.w, h: r.h, dead: false }))
  barriers.forEach((rt, i) => {
    const r = b.barriers[i]
    const body = world.createBody({ position: new Vec2(r.x, r.y) })
    body.createFixture({
      shape: new Box(r.w / 2, r.h / 2), friction: 0.4,
      filterCategoryBits: CAT.OBST, filterMaskBits: CAT.BIKE,
      userData: { kind: 'barrier', ref: rt },
    })
    rt.body = body
  })

  const checkpoints = b.checkpoints.map((c) => {
    // keep respawn points ≥2m inside solid ground — a spawn on a gap edge
    // would drop the bike straight back into the pit
    let x = c.x
    for (const pts of b.paths) {
      const s0 = pts[0].x, s1 = pts[pts.length - 1].x
      if (x > s0 - 1 && x < s0 + 2) x = s0 + 2.2
      if (x > s1 - 2 && x < s1 + 1) x = s1 - 2.2
    }
    return { x, y: groundYOf(b, x), passed: false }
  })

  let minY = Infinity
  for (const pts of b.paths) for (const p of pts) if (p.y < minY) minY = p.y

  const spawn = { x: 2, y: groundYOf(b, 2) }
  const finishX = b.finishX
  const len = finishX - spawn.x
  const par = def.par ?? Math.max(18, Math.round(len / 6))
  const fuel = def.fuel ?? Math.min(120, Math.max(85, Math.round(55 + len / 5)))

  return {
    name: def.name, theme: def.theme, paths: b.paths, pickups: b.pickups.map((p) => ({ ...p, taken: false })),
    plats: b.plats, movers, crates, rocks, barriers, checkpoints, finishX, spawn, killY: minY - 16, minY, par, fuel,
    signsCache: b.signs.map((s) => ({ x: s.x, y: groundYOf(b, s.x), text: s.text })),
    time: 0,
  }
}

/** approximate ground height at world x (for shadows, decor) */
export function levelGroundY(rt: LevelRT, x: number): number {
  for (const pts of rt.paths) {
    if (x < pts[0].x || x > pts[pts.length - 1].x) continue
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i].x) {
        const a = pts[i - 1], c = pts[i]
        const t = (x - a.x) / Math.max(1e-6, c.x - a.x)
        return a.y + (c.y - a.y) * t
      }
    }
  }
  return 0
}
