import { LevelDef } from './level'

export const LEVELS: LevelDef[] = [
  {
    id: 0,
    name: 'TEST RANGE',
    theme: 'desert',
    build(b) {
      b.flat(6)
      b.sign('HOLD W TO ACCELERATE')
      b.flat(4)
      b.sign('A / D — LEAN BACK & FORWARD')
      b.bumps(7, 3, 0.22)
      b.flat(3)
      b.hill(9, 3)
      b.flat(2)
      b.hill(9, -3)
      b.flat(4)
      b.jump(5, 1.3, 4.5, 0.6)
      b.fuelArc(9.5, 3, 2.2)
      b.flat(7)
      b.hill(6, 4.2)
      b.flat(2)
      b.hill(6, -4.2)
      b.flat(4)
      b.sign('FULL THROTTLE FOR THE BIG GAP')
      b.jump(9, 2.6, 9, 1.2)
      b.fuelArc(18, 4, 3.4)
      b.flat(10)
      b.kickerGapPlat(4, 1.2, 7, 1.7)
      b.flat(6)
      b.sign('SLOW DOWN BEFORE SKETCHY LANDINGS')
      b.checkpoint()
      b.flat(4)
      b.fuel()
      b.finish()
    },
  },
  {
    id: 1,
    name: 'DUSTY HILLS',
    theme: 'desert',
    build(b) {
      b.flat(7)
      b.sign('COLLECT FUEL CANS BEFORE THE TANK RUNS DRY')
      b.bumps(24, 6, 0.32)
      b.flat(4)
      b.fuelAt(-8, 1.1)
      b.hill(11, 2.6)
      b.flat(3)
      b.hill(11, -2.6)
      b.flat(5)
      b.fuel()
      b.bumps(12, 4, 0.42)
      b.flat(4)
      b.jump(6, 1.3, 4.5, 0.7)
      b.fuelArc(10.5, 3, 2.4)
      b.flat(7)
      b.hill(10, 3.4)
      b.flat(3)
      b.fuel()
      b.hill(10, -3.4)
      b.bumps(9, 3, 0.3)
      b.flat(6)
      b.fuel()
      b.finish()
    },
  },
  {
    id: 2,
    name: 'BOULDER PASS',
    theme: 'quarry',
    build(b) {
      b.flat(6)
      b.bumps(9, 4, 0.4)
      b.hill(9, 4.2)
      b.flat(3)
      b.hill(8, -4.2)
      b.flat(3)
      b.crateRow(3)
      b.fuelAt(-4, 1.1)
      b.hill(10, 5)
      b.checkpoint()
      b.flat(2)
      b.fuel()
      b.hill(6, -5)
      b.barrier()
      b.fuelAt(-6, 1.0)
      b.flat(4)
      b.jump(7, 2.0, 6.5, 1.2)
      b.flat(5)
      b.rock(0.55)
      b.flat(3)
      b.rock(0.45)
      b.flat(3)
      b.fuel()
      b.hill(9, 4.5)
      b.flat(4)
      b.fuel()
      b.finish()
    },
  },
  {
    id: 3,
    name: 'SKY BRIDGE',
    theme: 'dusk',
    build(b) {
      b.flat(7)
      b.kickerGapPlat(3.5, 1.0, 6, 2.6)
      b.flat(4)
      b.fuel()
      b.bridge(13)
      b.fuelAt(-7, 2.4)
      b.fuelAt(-4.5, 2.6)
      b.flat(3)
      b.checkpoint()
      b.moverGap(4.5, 8)
      b.flat(9)
      b.jump(6, 1.8, 7, 1.6)
      b.flat(5)
      b.fuel()
      b.kickerGapPlat(4, 1.2, 6, 1.8)
      b.flat(3)
      b.checkpoint()
      b.fuel()
      b.jump(8, 2.3, 9, 2.0)
      b.fuelArc(17, 4, 4)
      b.flat(7)
      b.finish()
    },
  },
  {
    id: 4,
    name: 'SERPENT DUNES',
    theme: 'desert',
    build(b) {
      b.flat(6)
      b.bumps(10, 4, 0.35)
      b.bumps(16, 6, 0.55)
      b.flat(3)
      b.hill(5, -6)
      b.flat(4)
      b.barrier()
      b.fuelAt(-5, 1.0)
      b.flat(3)
      b.checkpoint()
      b.flat(3)
      b.jump(8, 2.4, 9, 1.6)
      b.fuelArc(17, 4, 4.5)
      b.flat(7)
      b.hill(7, 3)
      b.hill(5, -3)
      b.hill(7, 3)
      b.hill(5, -3)
      b.fuel()
      b.flat(4)
      b.jump(9, 2.8, 11, 2.2)
      b.fuelArc(20, 4, 5.5)
      b.flat(9)
      b.finish()
    },
  },
  {
    id: 5,
    name: 'THE QUARRY',
    theme: 'quarry',
    build(b) {
      b.flat(6)
      b.crateStack()
      b.fuelAt(-6, 1.1)
      b.hill(8, 4)
      b.flat(3)
      b.moverGap(5, 8)
      b.flat(10)
      b.checkpoint()
      b.kickerGapPlat(4, 1.2, 6.5, 2.0)
      b.checkpoint()
      b.flat(2)
      b.fuel()
      b.hill(9, 4.6)
      b.rock(0.5)
      b.flat(2)
      b.hill(7, -4.6)
      b.barrier()
      b.flat(3)
      b.crateRow(2)
      b.moverGap(6, 8)
      b.kickerGapPlat(4, 1.1, 5.5, 1.7)
      b.checkpoint()
      b.flat(2)
      b.fuel()
      b.jump(7, 2.1, 8, 1.4)
      b.fuelArc(15, 3, 4)
      b.flat(6)
      b.finish()
    },
  },
  {
    id: 6,
    name: 'SUNSET RIDGE',
    theme: 'dusk',
    build(b) {
      b.flat(7)
      b.bumps(14, 5, 0.35)
      b.jump(6, 1.6, 6, 1.2)
      b.fuelArc(12, 3, 3.2)
      b.hill(10, 5)
      b.checkpoint()
      b.flat(2)
      b.fuel()
      b.hill(7, -5)
      b.barrier()
      b.bumps(14, 5, 0.4)
      b.flat(3)
      b.bridge(11)
      b.fuelAt(-6, 2.4)
      b.flat(6)
      b.moverGap(5, 8)
      b.flat(10)
      b.kickerGapPlat(4.5, 1.4, 7, 2.2)
      b.fuelAt(-4, 2.2)
      b.checkpoint()
      b.flat(2)
      b.fuel()
      b.hill(9, 4.5)
      b.hill(6, -4.5)
      b.crateRow(3)
      b.jump(9, 2.6, 10, 1.8)
      b.fuelArc(19, 4, 5.5)
      b.flat(10)
      b.fuel()
      b.finish()
    },
  },
]
