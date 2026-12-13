import { World, Vec2, Box, Circle, WheelJoint, RevoluteJoint, Body } from 'planck'

/** Collision categories */
export const CAT = { TERRAIN: 1, BIKE: 2, OBST: 4 }
export const MASK_SOLID = CAT.TERRAIN | CAT.OBST

export interface BikeSpec {
  name: string
  desc: string
  color: string   // frame
  color2: string  // accents
  engine: number      // max motor torque (N·m)
  maxSpin: number     // wheel rad/s at full throttle (top speed = maxSpin * wheelR)
  suspF: number       // suspension frequency (Hz)
  suspD: number       // suspension damping ratio
  leanAir: number     // chassis torque in air (N·m)
  leanGround: number  // chassis torque on ground (N·m)
  density: number     // chassis density (heavier = planted)
  wheelR: number      // wheel radius (m)
  grip: number        // tire friction
}

export const BIKES: BikeSpec[] = [
  { name: 'DUSTY 350', desc: 'Balanced all-rounder. Forgiving, quick to learn.', color: '#e8632c', color2: '#f7b32b', engine: 58, maxSpin: 46, suspF: 4.2, suspD: 0.72, leanAir: 34, leanGround: 22, density: 5.2, wheelR: 0.42, grip: 2.0 },
  { name: 'WASP MX', desc: 'Featherweight. Flicks fastest in the air, twitchy on dirt.', color: '#37b0a2', color2: '#bfe860', engine: 52, maxSpin: 56, suspF: 3.6, suspD: 0.6, leanAir: 44, leanGround: 20, density: 4.2, wheelR: 0.4, grip: 1.9 },
  { name: 'BISON 650', desc: 'Heavy torque monster. Planted, slow to spin, climbs hard.', color: '#7a4dd8', color2: '#e05fa8', engine: 86, maxSpin: 37, suspF: 5.2, suspD: 0.85, leanAir: 28, leanGround: 34, density: 6.6, wheelR: 0.46, grip: 2.25 },
]

/**
 * Global physics tuning. All units meters / seconds / N·m.
 * Bike-specific params live in BIKES above.
 */
export const TUNING = {
  gravity: -27,            // world gravity (m/s²) — heavier than real for arcade snap
  wheelDensity: 1.5,
  throttleLerp: 8,         // input smoothing rate /s
  brakeLerp: 12,
  leanLerp: 14,
  engineBrakeTorque: 3.5,  // drag when off-throttle
  brakeTorque: 40,         // max braking torque per wheel
  reverseSpin: 6,          // wheel rad/s in reverse
  airAngularDamping: 0.04,
  groundAngularDamping: 0.16,
  crashSpeedChassis: 10.5, // chassis-vs-ground normal impact → crash (m/s)
  crashSpeedRock: 7.5,     // fast hit on a rock → crash (m/s)
  maxAirSpin: 4.5,         // rad/s cap on airborne rotation
  fuelMax: 100,
  burnIdle: 1.05,          // fuel/s with engine running
  burnThrottle: 2.4,       // extra fuel/s at full throttle
  pickupValue: 19,         // fuel restored per can
  respawnFuel: 62,
  stallTime: 1.5,          // seconds from dry tank to game over
}

export type Part = 'rear' | 'front' | 'chassis' | 'torso' | 'head'

export class Bike {
  private world: World
  chassis: Body
  rear: Body
  front: Body
  rider: Body
  head: Body
  rearJoint: WheelJoint
  frontJoint: WheelJoint
  private hip: RevoluteJoint
  private neck: RevoluteJoint

  throttle = 0
  brake = 0
  lean = 0
  rearC = 0   // contact counters (maintained by Game)
  frontC = 0
  stalled = false
  dead = false

  constructor(world: World, x: number, y: number, public spec: BikeSpec) {
    this.world = world
    const F = { filterCategoryBits: CAT.BIKE, filterMaskBits: MASK_SOLID }
    this.chassis = world.createBody({ type: 'dynamic', position: new Vec2(x, y), angularDamping: TUNING.groundAngularDamping })
    this.chassis.createFixture({ shape: new Box(0.6, 0.15), density: spec.density, friction: 0.4, userData: { part: 'chassis' }, ...F })
    // low plate: drops the center of mass for stable wheelies
    this.chassis.createFixture({ shape: new Box(0.3, 0.09, new Vec2(-0.05, -0.2)), density: spec.density * 1.5, friction: 0.4, userData: { part: 'chassis' }, ...F })

    const wheel = (dx: number, part: Part) => {
      const w = world.createBody({ type: 'dynamic', position: new Vec2(x + dx, y - 0.38), bullet: true, angularDamping: 0.05 })
      w.createFixture({ shape: new Circle(spec.wheelR), density: TUNING.wheelDensity, friction: spec.grip, restitution: 0.02, userData: { part }, ...F })
      return w
    }
    this.rear = wheel(-0.72, 'rear')
    this.front = wheel(0.74, 'front')

    const susp = { frequencyHz: spec.suspF, dampingRatio: spec.suspD }
    this.rearJoint = world.createJoint(new WheelJoint({
      enableMotor: true, motorSpeed: 0, maxMotorTorque: 0,
      frequencyHz: spec.suspF, dampingRatio: spec.suspD,
    }, this.chassis, this.rear, this.rear.getPosition(), new Vec2(0, 1)))!
    this.frontJoint = world.createJoint(new WheelJoint({
      enableMotor: false, motorSpeed: 0, maxMotorTorque: 0,
      frequencyHz: spec.suspF * 0.92, dampingRatio: spec.suspD,
    }, this.chassis, this.front, this.front.getPosition(), new Vec2(0, 1)))!

    // rider — sensor fixtures only; solid fixtures are added when it ragdolls
    this.rider = world.createBody({ type: 'dynamic', position: new Vec2(x - 0.04, y + 0.34) })
    this.rider.createFixture({ shape: new Box(0.12, 0.22), density: 0.5, isSensor: true, userData: { part: 'torso' }, ...F })
    this.head = world.createBody({ type: 'dynamic', position: new Vec2(x + 0.03, y + 0.74) })
    this.head.createFixture({ shape: new Circle(0.14), density: 0.35, isSensor: true, userData: { part: 'head' }, ...F })
    this.hip = world.createJoint(new RevoluteJoint({
      enableLimit: true, lowerAngle: -0.5, upperAngle: 0.5,
      enableMotor: true, motorSpeed: 0, maxMotorTorque: 9,
    }, this.chassis, this.rider, new Vec2(x - 0.04, y + 0.12)))!
    this.neck = world.createJoint(new RevoluteJoint({
      enableLimit: true, lowerAngle: -0.5, upperAngle: 0.5,
      enableMotor: true, motorSpeed: 0, maxMotorTorque: 1.5,
    }, this.rider, this.head, new Vec2(x + 0.03, y + 0.56)))!
  }

  get speed() {
    const v = this.chassis.getLinearVelocity()
    return Math.hypot(v.x, v.y)
  }

  get air() { return this.rearC === 0 && this.frontC === 0 }

  update(dt: number, accel: boolean, brakeIn: boolean, leanBack: boolean, leanFwd: boolean) {
    const T = TUNING
    const tTh = accel ? 1 : 0
    const tBr = brakeIn ? 1 : 0
    const tLe = (leanBack ? 1 : 0) - (leanFwd ? 1 : 0)
    this.throttle += (tTh - this.throttle) * Math.min(1, dt * T.throttleLerp)
    this.brake += (tBr - this.brake) * Math.min(1, dt * T.brakeLerp)
    this.lean += (tLe - this.lean) * Math.min(1, dt * T.leanLerp)
    if (this.dead) return
    // throttle/brake must wake a resting (asleep) bike — joint motors don't
    if (tTh || tBr) this.chassis.setAwake(true)

    const rj = this.rearJoint, fj = this.frontJoint
    const vx = this.chassis.getLinearVelocity().x
    const spin = Math.abs(this.rear.getAngularVelocity())

    if (this.brake > 0.08 && (Math.abs(vx) > 0.8 || spin > 3)) {
      // braking: clamp both wheels via their joint motors
      rj.setMotorSpeed(0)
      rj.setMaxMotorTorque(T.brakeTorque * this.brake)
      fj.enableMotor(true)
      fj.setMotorSpeed(0)
      fj.setMaxMotorTorque(T.brakeTorque * 0.7 * this.brake)
    } else if (this.brake > 0.15) {
      // stopped + holding brake = reverse
      rj.setMotorSpeed(T.reverseSpin)
      rj.setMaxMotorTorque(this.spec.engine * 0.5)
      fj.enableMotor(false)
    } else {
      fj.enableMotor(false)
      if (this.throttle > 0.02 && !this.stalled) {
        rj.setMotorSpeed(-this.spec.maxSpin * this.throttle)
        rj.setMaxMotorTorque(this.spec.engine * this.throttle)
      } else {
        rj.setMotorSpeed(0)
        rj.setMaxMotorTorque(T.engineBrakeTorque)
      }
    }

    // lean / wheelie torque
    const air = this.air
    const tq = this.lean * (air ? this.spec.leanAir : this.spec.leanGround)
    if (tq) this.chassis.applyTorque(tq)
    if (!air && this.lean <= 0.05) {
      // stability assist: without deliberate lean-back, a wheelie past ~30°
      // gets pushed back down so casual full-throttle never loops out
      const rw = this.rear.getPosition(), fw = this.front.getPosition()
      const chord = Math.atan2(fw.y - rw.y, fw.x - rw.x)
      const pitch = this.chassis.getAngle() - chord
      if (pitch > 0.55) {
        this.chassis.applyTorque(-Math.min(130, (pitch - 0.55) * 420))
      }
    }
    if (air) {
      // cap spin rate so edge drops & landings stay recoverable
      const w = this.chassis.getAngularVelocity()
      if (Math.abs(w) > T.maxAirSpin) this.chassis.setAngularVelocity(Math.sign(w) * T.maxAirSpin)
      // auto-stabilize when the rider isn't correcting — forgives sloppy take-offs
      if (Math.abs(this.lean) < 0.05) {
        this.chassis.setAngularVelocity(w * Math.max(0, 1 - 3.2 * dt))
      }
    }
    this.chassis.setAngularDamping(air ? T.airAngularDamping : T.groundAngularDamping)
  }

  /** Engine dies: no drive torque, sputter. */
  stall() {
    if (this.stalled) return
    this.stalled = true
    this.throttle = 0
    this.rearJoint.setMotorSpeed(0)
    this.rearJoint.setMaxMotorTorque(0)
  }

  /** Separate the rider into a ragdoll. */
  ragdoll() {
    if (this.dead) return
    this.dead = true
    this.stall()
    this.world.destroyJoint(this.hip)
    this.world.destroyJoint(this.neck)
    this.rider.createFixture({ shape: new Box(0.13, 0.24), density: 0.7, friction: 0.35, filterCategoryBits: CAT.BIKE, filterMaskBits: MASK_SOLID })
    this.head.createFixture({ shape: new Circle(0.16), density: 0.45, friction: 0.3, filterCategoryBits: CAT.BIKE, filterMaskBits: MASK_SOLID })
    this.rider.applyAngularImpulse((Math.random() - 0.5) * 4)
    this.chassis.applyAngularImpulse((Math.random() - 0.5) * 5)
  }

  /** planck's WheelJoint has no travel limits — enforce them manually so
   *  wheels can't fold deep into terrain on violent compressions. */
  enforceSuspension() {
    const clamp = (joint: WheelJoint, body: Body) => {
      const t = joint.getJointTranslation()
      const LIM = 0.3
      if (t > LIM || t < -LIM) {
        const tc = Math.max(-LIM, Math.min(LIM, t))
        const axis = this.chassis.getWorldVector(joint.getLocalAxisA())
        const p = body.getPosition()
        const dx = (tc - t) * axis.x, dy = (tc - t) * axis.y
        body.setTransform({ x: p.x + dx, y: p.y + dy }, body.getAngle())
        const cv = this.chassis.getLinearVelocity()
        body.setLinearVelocity(new Vec2(cv.x, cv.y))
        body.setAwake(true)
      }
    }
    clamp(this.rearJoint, this.rear)
    clamp(this.frontJoint, this.front)
  }
}
