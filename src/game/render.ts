import { LevelRT, levelGroundY } from './level'
import { BikeSpec } from './bike'

export interface Pose {
  c: { x: number; y: number; a: number }
  rear: { x: number; y: number; a: number }
  front: { x: number; y: number; a: number }
  rider: { x: number; y: number; a: number }
  head: { x: number; y: number }
  lean: number
  dead: boolean
}

export interface Cam { x: number; y: number; shake: number; zoom: number }

export interface Scene {
  level: LevelRT | null
  pose: Pose | null
  cam: Cam
  zoom: number      // px per meter
  time: number      // seconds, for animation
  speed: number     // m/s
  spec: BikeSpec | null
}

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export function drawScene(ctx: CanvasRenderingContext2D, sc: Scene, w: number, h: number) {
  const s = sc.cam.zoom
  const shx = (Math.random() - 0.5) * 26 * sc.cam.shake
  const shy = (Math.random() - 0.5) * 26 * sc.cam.shake
  const w2sx = (x: number) => (x - sc.cam.x) * s + w * 0.42 + shx
  const w2sy = (y: number) => h * 0.58 - (y - sc.cam.y) * s + shy

  drawSky(ctx, sc, w, h)
  drawMountains(ctx, sc, w, h, s)
  if (sc.level) {
    drawAbyss(ctx, sc.level, w2sx, w2sy, w, h)
    drawDecor(ctx, sc, w2sx, w2sy, s)
    drawTerrain(ctx, sc.level, w2sx, w2sy, s, w, h)
    drawSigns(ctx, sc.level, w2sx, w2sy, s)
    drawCheckpoints(ctx, sc.level, w2sx, w2sy, s)
    drawFinish(ctx, sc.level, w2sx, w2sy, s)
    drawPickups(ctx, sc.level, w2sx, w2sy, s, sc.time)
    drawPlats(ctx, sc.level, w2sx, w2sy, s)
    drawCratesAndBarriers(ctx, sc.level, w2sx, w2sy, s)
    drawMovers(ctx, sc.level, w2sx, w2sy, s)
  }
  if (sc.level && sc.pose) drawBikeShadow(ctx, sc.level, sc.pose, w2sx, w2sy, s)
  if (sc.pose) drawBike(ctx, sc.pose, sc.spec, w2sx, w2sy, s)
  if (sc.speed > 11) drawSpeedLines(ctx, sc, w, h)
  drawVignette(ctx, w, h)
}

/* ============================== SKY ============================== */

function drawSky(ctx: CanvasRenderingContext2D, sc: Scene, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#221237')
  g.addColorStop(0.3, '#5b2456')
  g.addColorStop(0.52, '#a63d54')
  g.addColorStop(0.68, '#e4674a')
  g.addColorStop(0.8, '#ff9e4f')
  g.addColorStop(1, '#ffd9a0')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)

  // faint stars in the upper dark band
  for (let i = 0; i < 40; i++) {
    const x = hash(i * 3.1) * w
    const y = hash(i * 7.7) * h * 0.3
    const a = 0.12 + 0.25 * hash(i * 13.3) * (0.6 + 0.4 * Math.sin(sc.time * 1.5 + i))
    ctx.fillStyle = `rgba(255,240,220,${a})`
    ctx.fillRect(x, y, 2, 2)
  }

  // sun with glow
  const sunX = w * 0.72, sunY = h * 0.18, r = h * 0.06
  const glow = ctx.createRadialGradient(sunX, sunY, r * 0.3, sunX, sunY, r * 5)
  glow.addColorStop(0, 'rgba(255,214,140,0.55)')
  glow.addColorStop(0.4, 'rgba(255,160,80,0.22)')
  glow.addColorStop(1, 'rgba(255,160,80,0)')
  ctx.fillStyle = glow
  ctx.fillRect(sunX - r * 5, sunY - r * 5, r * 10, r * 10)
  const sun = ctx.createRadialGradient(sunX, sunY - r * 0.2, r * 0.2, sunX, sunY, r)
  sun.addColorStop(0, '#fff6d8')
  sun.addColorStop(1, '#ffc46e')
  ctx.fillStyle = sun
  ctx.beginPath(); ctx.arc(sunX, sunY, r, 0, 7); ctx.fill()

  // clouds
  for (let i = 0; i < 5; i++) {
    const drift = sc.time * (3 + i)
    const cx = ((hash(i * 9.2) * 1.4 * w + drift) % (w * 1.4)) - w * 0.2
    const cy = h * (0.12 + hash(i * 4.4) * 0.22)
    const cw = w * (0.08 + hash(i * 2.3) * 0.07)
    ctx.fillStyle = `rgba(255,220,200,${0.14 + hash(i * 5.5) * 0.1})`
    ctx.beginPath()
    ctx.ellipse(cx, cy, cw, cw * 0.3, 0, 0, 7)
    ctx.ellipse(cx + cw * 0.5, cy + cw * 0.08, cw * 0.55, cw * 0.22, 0, 0, 7)
    ctx.ellipse(cx - cw * 0.5, cy + cw * 0.1, cw * 0.5, cw * 0.2, 0, 0, 7)
    ctx.fill()
  }
}

/* ============================== MOUNTAINS ============================== */

const LAYERS = [
  { par: 0.1, base: 9, amp: 6, freq: 0.045, seed: 3.7, col: '#43204e' },
  { par: 0.24, base: 4.5, amp: 4.5, freq: 0.07, seed: 8.1, col: '#5d2b50' },
  { par: 0.42, base: 1.6, amp: 2.6, freq: 0.08, seed: 15.4, col: '#743247' },
]

function drawMountains(ctx: CanvasRenderingContext2D, sc: Scene, w: number, h: number, s: number) {
  const horizon = h * 0.58 + (sc.cam.y - 2) * sc.cam.zoom * 0.12
  for (const L of LAYERS) {
    ctx.fillStyle = L.col
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let sx = 0; sx <= w + 20; sx += 18) {
      const wx = sc.cam.x * L.par + (sx - w * 0.42) / s
      const ny = vnoise(wx * L.freq, L.seed)
      const my = L.base + ny * L.amp
      const sy = horizon - (my - sc.cam.y * L.par * 0.3) * s * 0.5
      ctx.lineTo(sx, sy)
    }
    ctx.lineTo(w + 20, h + 40)
    ctx.lineTo(-20, h + 40)
    ctx.closePath()
    ctx.fill()
  }
}

function vnoise(x: number, seed: number) {
  const i = Math.floor(x), f = x - i
  const u = f * f * (3 - 2 * f)
  return hash(i + seed * 71.3) * (1 - u) + hash(i + 1 + seed * 71.3) * u
}

/* ============================== TERRAIN ============================== */

function drawAbyss(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, w: number, h: number) {
  const y = w2sy(level.minY - 1.4)
  if (y < h + 20) {
    ctx.fillStyle = '#150812'
    ctx.fillRect(0, y, w, h - y + 20)
  }
}

function drawTerrain(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number, w: number, h: number) {
  const bottom = h + 60
  for (const pts of level.paths) {
    if (w2sx(pts[pts.length - 1].x) < -40 || w2sx(pts[0].x) > w + 40) continue
    ctx.beginPath()
    ctx.moveTo(w2sx(pts[0].x), w2sy(pts[0].y))
    for (let i = 1; i < pts.length; i++) ctx.lineTo(w2sx(pts[i].x), w2sy(pts[i].y))
    ctx.lineTo(w2sx(pts[pts.length - 1].x), bottom)
    ctx.lineTo(w2sx(pts[0].x), bottom)
    ctx.closePath()

    let top = Infinity, bot = -Infinity
    for (const p of pts) { const y = w2sy(p.y); if (y < top) top = y; if (y > bot) bot = y }
    const g = ctx.createLinearGradient(0, top, 0, Math.max(top + 200, bot + 300))
    g.addColorStop(0, '#b26a45')
    g.addColorStop(0.25, '#7c4441')
    g.addColorStop(1, '#301b2c')
    ctx.fillStyle = g
    ctx.fill()

    // surface edge
    ctx.beginPath()
    ctx.moveTo(w2sx(pts[0].x), w2sy(pts[0].y))
    for (let i = 1; i < pts.length; i++) ctx.lineTo(w2sx(pts[i].x), w2sy(pts[i].y))
    ctx.strokeStyle = '#241222'
    ctx.lineWidth = Math.max(2, 0.09 * s)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,217,160,0.5)'
    ctx.lineWidth = Math.max(1, 0.03 * s)
    ctx.stroke()

    // pebble speckles
    ctx.fillStyle = 'rgba(0,0,0,0.13)'
    for (let i = 0; i < pts.length; i += 4) {
      const p = pts[i]
      const d = 0.4 + hash(p.x * 3.7) * 2.4
      const r = (0.04 + hash(p.x * 9.1) * 0.05) * s
      ctx.beginPath(); ctx.arc(w2sx(p.x), w2sy(p.y - d), r, 0, 7); ctx.fill()
    }
  }
}

/* ============================== DECOR ============================== */

interface DecorItem { kind: 'cactus' | 'rock' | 'bush' | 'pylon'; x: number; y: number; s: number }

function decorFor(level: LevelRT): DecorItem[] {
  const items: DecorItem[] = []
  const kinds: Record<string, DecorItem['kind'][]> = {
    desert: ['cactus', 'bush', 'rock'],
    quarry: ['pylon', 'rock', 'bush'],
    dusk: ['cactus', 'rock', 'bush', 'pylon'],
  }
  const list = kinds[level.theme] ?? kinds.desert
  const span = level.finishX + 10
  for (let x = 1; x < span; x += 5 + hash(x * 1.3) * 6) {
    const h1 = hash(x * 2.9)
    if (h1 < 0.45) continue
    const kind = list[Math.floor(hash(x * 5.7) * list.length)]
    items.push({ kind, x, y: levelGroundY(level, x) - 0.08, s: 0.75 + hash(x * 8.3) * 0.6 })
  }
  return items
}

function drawDecor(ctx: CanvasRenderingContext2D, sc: Scene, w2sx: any, w2sy: any, s: number) {
  if (!sc.level) return
  if (!(sc.level as any)._decor) (sc.level as any)._decor = decorFor(sc.level)
  for (const d of (sc.level as any)._decor as DecorItem[]) {
    const x = w2sx(d.x)
    if (x < -80 || x > innerWidth + 80) continue
    const y = w2sy(d.y)
    if (d.kind === 'cactus') {
      const hgt = 1.5 * d.s * s, wd = 0.22 * d.s * s
      ctx.fillStyle = '#2c453b'
      ctx.beginPath()
      rr(ctx, x - wd / 2, y - hgt, wd, hgt, wd / 2)
      rr(ctx, x - wd * 1.9, y - hgt * 0.62, wd, hgt * 0.42, wd / 2)
      rr(ctx, x + wd * 0.9, y - hgt * 0.66, wd, hgt * 0.3, wd / 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,190,120,0.18)'
      ctx.fillRect(x + wd * 0.25, y - hgt, wd * 0.2, hgt * 0.9)
    } else if (d.kind === 'bush') {
      ctx.fillStyle = '#3a3140'
      const r = 0.28 * d.s * s
      ctx.beginPath()
      ctx.arc(x - r * 0.7, y - r * 0.4, r * 0.8, 0, 7)
      ctx.arc(x, y - r * 0.7, r, 0, 7)
      ctx.arc(x + r * 0.8, y - r * 0.4, r * 0.75, 0, 7)
      ctx.fill()
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#4a2f3c'
      const r = 0.34 * d.s * s
      ctx.beginPath()
      ctx.ellipse(x, y - r * 0.4, r, r * 0.72, 0.15, 0, 7)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,190,120,0.16)'
      ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.75, r * 0.5, r * 0.24, 0.15, 0, 7); ctx.fill()
    } else if (d.kind === 'pylon') {
      const ph = 4.2 * d.s * s
      ctx.strokeStyle = '#33222e'
      ctx.lineWidth = Math.max(1.5, 0.05 * s)
      ctx.beginPath()
      ctx.moveTo(x - ph * 0.12, y); ctx.lineTo(x - ph * 0.03, y - ph)
      ctx.moveTo(x + ph * 0.12, y); ctx.lineTo(x + ph * 0.03, y - ph)
      for (let i = 1; i <= 4; i++) {
        const t = i / 4
        const xx = (x - ph * 0.12) + (ph * 0.09) * t
        const yy = y - ph * t
        ctx.moveTo(xx, yy); ctx.lineTo(xx + ph * 0.24 * (1 - t), yy)
      }
      ctx.moveTo(x - ph * 0.09, y - ph * 0.6); ctx.lineTo(x + ph * 0.09, y - ph * 0.35)
      ctx.moveTo(x + ph * 0.09, y - ph * 0.6); ctx.lineTo(x - ph * 0.09, y - ph * 0.35)
      ctx.stroke()
      ctx.lineWidth = Math.max(2, 0.06 * s)
      ctx.beginPath()
      ctx.moveTo(x - ph * 0.3, y - ph * 0.95); ctx.lineTo(x + ph * 0.3, y - ph * 0.95)
      ctx.moveTo(x - ph * 0.26, y - ph * 0.82); ctx.lineTo(x + ph * 0.26, y - ph * 0.82)
      ctx.stroke()
    }
  }
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

/* ============================== ENTITIES ============================== */

function drawSigns(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number) {
  for (const sg of level.signsCache) {
    const x = w2sx(sg.x)
    if (x < -160 || x > innerWidth + 160) continue
    const y = w2sy(sg.y)
    ctx.strokeStyle = '#5d3a20'
    ctx.lineWidth = Math.max(2, 0.07 * s)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 1.35 * s); ctx.stroke()
    const bw = 2.6 * s, bh = 0.78 * s
    ctx.fillStyle = '#8a5a33'
    rr(ctx, x - bw / 2, y - 2.15 * s, bw, bh, 4)
    ctx.fill()
    ctx.strokeStyle = '#5d3a20'; ctx.lineWidth = 2
    rr(ctx, x - bw / 2, y - 2.15 * s, bw, bh, 4)
    ctx.stroke()
    ctx.fillStyle = '#ffe9d6'
    ctx.font = `800 ${Math.max(10, 0.3 * s)}px "Trebuchet MS", sans-serif`
    ctx.textAlign = 'center'
    const words = sg.text.split(' ')
    const lines: string[] = []
    let cur = ''
    for (const wd of words) {
      if ((cur + ' ' + wd).length > 20 && cur) { lines.push(cur); cur = wd } else cur = cur ? cur + ' ' + wd : wd
    }
    if (cur) lines.push(cur)
    lines.forEach((ln, i) => ctx.fillText(ln, x, y - (1.85 - i * 0.42) * s))
  }
}

function drawCheckpoints(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number) {
  for (const c of level.checkpoints) {
    const x = w2sx(c.x)
    if (x < -80 || x > innerWidth + 80) continue
    const y = w2sy(c.y)
    const poleH = 2.2 * s
    ctx.strokeStyle = c.passed ? '#7ddb8a' : '#d9c9a8'
    ctx.lineWidth = Math.max(2, 0.08 * s)
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - poleH); ctx.stroke()
    const wave = Math.sin(level.time * 6 + c.x) * 0.08
    ctx.fillStyle = c.passed ? '#4ec763' : 'rgba(217,201,168,0.75)'
    ctx.beginPath()
    ctx.moveTo(x, y - poleH)
    ctx.lineTo(x + 0.85 * s, y - poleH + 0.22 * s + wave * s)
    ctx.lineTo(x, y - poleH + 0.5 * s)
    ctx.closePath(); ctx.fill()
    if (c.passed) {
      ctx.fillStyle = 'rgba(125,219,138,0.25)'
      ctx.beginPath(); ctx.arc(x, y - poleH * 0.6, 0.9 * s, 0, 7); ctx.fill()
    }
  }
}

function drawFinish(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number) {
  const x = w2sx(level.finishX)
  if (x < -160 || x > innerWidth + 160) return
  const y = w2sy(levelGroundY(level, level.finishX))
  // light beam
  const g = ctx.createLinearGradient(x - 1.2 * s, 0, x + 1.2 * s, 0)
  g.addColorStop(0, 'rgba(255,240,190,0)')
  g.addColorStop(0.5, 'rgba(255,240,190,0.14)')
  g.addColorStop(1, 'rgba(255,240,190,0)')
  ctx.fillStyle = g
  ctx.fillRect(x - 1.2 * s, y - 5 * s, 2.4 * s, 5 * s)
  // pole
  ctx.strokeStyle = '#f4e6c8'
  ctx.lineWidth = Math.max(3, 0.1 * s)
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 3 * s); ctx.stroke()
  // checkered flag
  const fw = 1.05 * s, fh = 0.66 * s
  const nx = 6, ny = 4
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const t = i / nx
      const wave = Math.sin(level.time * 7 + t * 4) * 0.09 * s * t
      const px = x + (i / nx) * fw
      const py = y - 3 * s + (j / ny) * fh + wave * (j / ny)
      ctx.fillStyle = (i + j) % 2 ? '#1d1418' : '#f4e6c8'
      ctx.beginPath()
      const cellW = fw / nx, cellH = fh / ny
      ctx.moveTo(px, py + wave * 0.4)
      ctx.lineTo(px + cellW, py + wave * 0.6)
      ctx.lineTo(px + cellW, py + cellH + wave * 0.6)
      ctx.lineTo(px, py + cellH + wave * 0.4)
      ctx.closePath(); ctx.fill()
    }
  }
}

function drawPickups(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number, t: number) {
  for (const p of level.pickups) {
    if (p.taken) continue
    const x = w2sx(p.x)
    if (x < -60 || x > innerWidth + 60) continue
    const bob = Math.sin(t * 3 + p.x * 1.7) * 0.07
    const y = w2sy(p.y + bob)
    const pulse = 0.55 + 0.14 * Math.sin(t * 4 + p.x)
    // glow ring
    const glow = ctx.createRadialGradient(x, y, 0.05 * s, x, y, pulse * s)
    glow.addColorStop(0, 'rgba(255,214,120,0.5)')
    glow.addColorStop(0.7, 'rgba(255,160,80,0.16)')
    glow.addColorStop(1, 'rgba(255,160,80,0)')
    ctx.fillStyle = glow
    ctx.beginPath(); ctx.arc(x, y, pulse * s, 0, 7); ctx.fill()
    // jerrycan
    const w0 = 0.34 * s, h0 = 0.42 * s
    ctx.fillStyle = '#e8524a'
    rr(ctx, x - w0 / 2, y - h0 / 2, w0, h0, 0.06 * s)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = Math.max(1, 0.02 * s)
    rr(ctx, x - w0 / 2, y - h0 / 2, w0, h0, 0.06 * s)
    ctx.stroke()
    // cap
    ctx.fillStyle = '#f4e6c8'
    ctx.fillRect(x - 0.09 * s, y - h0 / 2 - 0.09 * s, 0.18 * s, 0.11 * s)
    // label band
    ctx.fillStyle = 'rgba(255,244,220,0.85)'
    ctx.fillRect(x - w0 / 2 + 0.03 * s, y - 0.05 * s, w0 - 0.06 * s, 0.11 * s)
  }
}

function drawCratesAndBarriers(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number) {
  for (const c of level.crates) {
    if (c.dead) continue
    const b = c.body
    const p = b.getPosition(), a = b.getAngle()
    ctx.save()
    ctx.translate(w2sx(p.x), w2sy(p.y))
    ctx.rotate(-a)
    const w = c.w * s, h = c.h * s
    ctx.fillStyle = '#8a5a33'
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.strokeStyle = '#5d3a20'
    ctx.lineWidth = Math.max(1.5, 0.035 * s)
    ctx.strokeRect(-w / 2, -h / 2, w, h)
    ctx.beginPath()
    ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, h / 2)
    ctx.moveTo(w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2)
    ctx.stroke()
    ctx.restore()
  }
  for (const b of level.barriers) {
    if (b.dead) continue
    const p = b.body.getPosition()
    const x = w2sx(p.x), y = w2sy(p.y)
    const w = 0.8 * s, h = 0.22 * s
    ctx.fillStyle = '#5d3a20'
    ctx.fillRect(x - 0.07 * s, y - h / 2, 0.09 * s, b.h * s / 2)
    ctx.fillRect(x + 0.07 * s - 0.09 * s / 2 + 0.02 * s, y - h / 2, 0.09 * s, b.h * s / 2)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#f4e6c8' : '#e8524a'
      ctx.fillRect(x - w / 2 + (i * w) / 4, y - h / 2, w / 4, h)
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'
    ctx.lineWidth = 2
    ctx.strokeRect(x - w / 2, y - h / 2, w, h)
  }
  for (const r of level.rocks) {
    const x = w2sx(r.x)
    if (x < -80 || x > innerWidth + 80) continue
    const y = w2sy(r.y)
    const w = r.w * s * 0.72, h = r.h * s * 0.85
    ctx.fillStyle = '#57323d'
    ctx.beginPath()
    ctx.moveTo(x - w / 2, y + h * 0.35)
    ctx.lineTo(x - w * 0.6, y - h * 0.2)
    ctx.lineTo(x - w * 0.15, y - h * 0.55)
    ctx.lineTo(x + w * 0.3, y - h * 0.42)
    ctx.lineTo(x + w * 0.6, y)
    ctx.lineTo(x + w * 0.55, y + h * 0.35)
    ctx.closePath(); ctx.fill()
    ctx.fillStyle = 'rgba(255,190,120,0.2)'
    ctx.beginPath()
    ctx.moveTo(x - w * 0.5, y - h * 0.28); ctx.lineTo(x - w * 0.15, y - h * 0.55); ctx.lineTo(x, y - h * 0.3)
    ctx.lineTo(x - w * 0.3, y - h * 0.05)
    ctx.closePath(); ctx.fill()
  }
}

/** static bridges and floating platforms — wooden bridge with support posts */
function drawPlats(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number) {
  for (const p of level.plats) {
    const x = w2sx(p.x)
    if (x < -160 || x > innerWidth + 160) continue
    const y = w2sy(p.y)
    const w = p.w * s, h = p.h * s
    // deck
    ctx.fillStyle = '#8a5a33'
    ctx.fillRect(x - w / 2, y - h / 2, w, h)
    // plank seams
    ctx.strokeStyle = '#5d3a20'
    ctx.lineWidth = Math.max(1, 0.03 * s)
    const n = Math.max(2, Math.round(p.w / 1.1))
    for (let i = 1; i < n; i++) {
      const px = x - w / 2 + (i * w) / n
      ctx.beginPath(); ctx.moveTo(px, y - h / 2); ctx.lineTo(px, y + h / 2); ctx.stroke()
    }
    // top edge highlight
    ctx.strokeStyle = '#a8713f'
    ctx.lineWidth = Math.max(2, 0.05 * s)
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x + w / 2, y - h / 2); ctx.stroke()
    // support posts down into the dark
    ctx.fillStyle = '#4a2e1c'
    const posts = Math.max(2, Math.round(p.w / 4))
    for (let i = 0; i < posts; i++) {
      const px = x - w / 2 + (w * (i + 0.5)) / posts
      ctx.fillRect(px - 0.06 * s, y + h / 2, 0.12 * s, 2.2 * s)
    }
  }
}

function drawMovers(ctx: CanvasRenderingContext2D, level: LevelRT, w2sx: any, w2sy: any, s: number) {
  for (const m of level.movers) {
    const p = m.body.getPosition()
    const x = w2sx(p.x)
    if (x < -120 || x > innerWidth + 120) continue
    const y = w2sy(p.y)
    const w = m.def.w * s, h = m.def.h * s
    ctx.fillStyle = '#4b3947'
    rr(ctx, x - w / 2, y - h / 2, w, h, 3)
    ctx.fill()
    ctx.strokeStyle = '#33222c'
    ctx.lineWidth = 2
    rr(ctx, x - w / 2, y - h / 2, w, h, 3)
    ctx.stroke()
    // hazard stripes on top
    const n = Math.floor(w / (0.3 * s))
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#ffb04f' : '#33222c'
      ctx.fillRect(x - w / 2 + (i * w) / n, y - h / 2, w / n, Math.min(0.09 * s, h / 3))
    }
    ctx.fillStyle = 'rgba(255,233,214,0.25)'
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(x - w / 3 + (i * w) / 3, y + h * 0.15, Math.max(1, 0.03 * s), 0, 7)
      ctx.fill()
    }
  }
}

/* ============================== BIKE ============================== */

const REAR_ARM = { x: -0.26, y: -0.06 }
const FORK_TOP = { x: 0.46, y: 0.12 }
const BAR = { x: 0.6, y: 0.14 }
const PEG = { x: 0.06, y: -0.2 }
const HIP = { x: -0.12, y: 0.12 }

function drawBikeShadow(ctx: CanvasRenderingContext2D, level: LevelRT, pose: Pose, w2sx: any, w2sy: any, s: number) {
  const gy = levelGroundY(level, pose.c.x)
  const dist = pose.c.y - gy - 0.55
  const a = Math.max(0, 0.26 - Math.max(0, dist) * 0.055)
  if (a <= 0.01) return
  const x = w2sx(pose.c.x), y = w2sy(gy - 0.03)
  ctx.fillStyle = `rgba(20,8,14,${a})`
  ctx.beginPath()
  ctx.ellipse(x, y, Math.max(4, (1.5 - Math.max(0, dist) * 0.25) * s), 0.13 * s, 0, 0, 7)
  ctx.fill()
}

export function drawBike(ctx: CanvasRenderingContext2D, pose: Pose, spec: BikeSpec | null, w2sx: any, w2sy: any, s: number) {
  const col = spec?.color ?? '#e8632c'
  const col2 = spec?.color2 ?? '#f7b32b'
  const wheelR = (spec?.wheelR ?? 0.42) * s

  const { c } = pose
  const cx = w2sx(c.x), cy = w2sy(c.y)
  const ca = -c.a // canvas y is down

  const loc = (wx: number, wy: number) => {
    const dx = wx - c.x, dy = wy - c.y
    const cos = Math.cos(ca), sin = Math.sin(ca)
    return { x: dx * cos - dy * sin, y: dx * sin + dy * cos }
  }
  const scr = (lx: number, ly: number) => {
    const cos = Math.cos(ca), sin = Math.sin(ca)
    return { x: cx + (lx * cos - ly * sin) * s, y: cy + (lx * sin + ly * cos) * s }
  }

  // ---- rear wheel ----
  drawWheel(ctx, w2sx(pose.rear.x), w2sy(pose.rear.y), pose.rear.a, wheelR)

  // swingarm + fork (chassis space → screen)
  const rearLocal = loc(pose.rear.x, pose.rear.y)
  const frontLocal = loc(pose.front.x, pose.front.y)
  const armA = scr(REAR_ARM.x, REAR_ARM.y), armB = scr(rearLocal.x, rearLocal.y)
  const forkA = scr(FORK_TOP.x, FORK_TOP.y), forkB = scr(frontLocal.x, frontLocal.y)
  const bar = scr(BAR.x, BAR.y), peg = scr(PEG.x, PEG.y)

  ctx.lineCap = 'round'

  // swingarm
  ctx.strokeStyle = '#2b2333'
  ctx.lineWidth = Math.max(3, 0.075 * s)
  ctx.beginPath(); ctx.moveTo(armA.x, armA.y); ctx.lineTo(armB.x, armB.y); ctx.stroke()

  // fork (double line)
  const fdx = forkB.x - forkA.x, fdy = forkB.y - forkA.y
  const fl = Math.hypot(fdx, fdy) || 1
  const nx = -fdy / fl, ny = fdx / fl
  const fw = Math.max(2, 0.03 * s)
  ctx.strokeStyle = '#c9c2d0'
  ctx.lineWidth = Math.max(2, 0.05 * s)
  ctx.beginPath()
  ctx.moveTo(forkA.x + nx * fw, forkA.y + ny * fw); ctx.lineTo(forkB.x + nx * fw * 0.6, forkB.y + ny * fw * 0.6)
  ctx.moveTo(forkA.x - nx * fw, forkA.y - ny * fw); ctx.lineTo(forkB.x - nx * fw * 0.6, forkB.y - ny * fw * 0.6)
  ctx.stroke()

  // frame body (drawn in chassis space)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(ca)
  // exhaust
  ctx.strokeStyle = '#9a92a3'
  ctx.lineWidth = Math.max(3, 0.07 * s)
  ctx.beginPath(); ctx.moveTo(0.05, -0.12); ctx.quadraticCurveTo(-0.4, -0.22, -0.58, -0.1); ctx.stroke()
  // main body
  const body = new Path2D()
  body.moveTo(-0.62, 0.1)       // tail
  body.quadraticCurveTo(-0.35, 0.2, -0.05, 0.17)  // seat
  body.quadraticCurveTo(0.25, 0.16, 0.38, 0.1)    // tank
  body.lineTo(0.56, 0.0)        // headstock
  body.lineTo(0.42, -0.16)
  body.lineTo(0.05, -0.2)
  body.lineTo(-0.4, -0.16)
  body.lineTo(-0.62, 0.02)
  body.closePath()
  ctx.fillStyle = col
  ctx.fill(body)
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'
  ctx.lineWidth = Math.max(1.5, 0.03 * s)
  ctx.stroke(body)
  // seat pad
  ctx.fillStyle = '#26202b'
  ctx.beginPath()
  ctx.ellipse(-0.28, 0.14, 0.3, 0.06, 0, 0, 7)
  ctx.fill()
  // tank shine
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.beginPath()
  ctx.ellipse(0.16, 0.07, 0.16, 0.045, -0.2, 0, 7)
  ctx.fill()
  // rear fender
  ctx.strokeStyle = col2
  ctx.lineWidth = Math.max(2, 0.05 * s)
  ctx.beginPath(); ctx.arc(-0.45, -0.2, 0.32, Math.PI * 0.85, Math.PI * 1.65); ctx.stroke()
  // front fender
  ctx.beginPath(); ctx.arc(0.55, -0.15, 0.36, Math.PI * 1.05, Math.PI * 1.9); ctx.stroke()
  // handlebar
  ctx.strokeStyle = '#2b2333'
  ctx.lineWidth = Math.max(2.5, 0.05 * s)
  ctx.beginPath(); ctx.moveTo(0.56, 0.02); ctx.lineTo(BAR.x, BAR.y); ctx.stroke()
  ctx.restore()

  // ---- front wheel ----
  drawWheel(ctx, w2sx(pose.front.x), w2sy(pose.front.y), pose.front.a, wheelR)

  // ---- rider ----
  if (pose.dead) {
    // ragdoll: torso along its own body, head at head body
    const rx = w2sx(pose.rider.x), ry = w2sy(pose.rider.y), ra = -pose.rider.a
    ctx.save()
    ctx.translate(rx, ry); ctx.rotate(ra)
    ctx.fillStyle = '#2b2333'
    rr(ctx, -0.12 * s, -0.23 * s, 0.24 * s, 0.46 * s, 0.09 * s)
    ctx.fill()
    ctx.strokeStyle = col
    ctx.lineWidth = Math.max(2, 0.04 * s)
    rr(ctx, -0.12 * s, -0.23 * s, 0.24 * s, 0.46 * s, 0.09 * s)
    ctx.stroke()
    ctx.restore()
    const hx = w2sx(pose.head.x), hy = w2sy(pose.head.y)
    drawHelmet(ctx, hx, hy, -pose.rider.a * 0.4, s, col)
    return
  }

  const hipW = { x: pose.c.x + HIP.x, y: pose.c.y + HIP.y }
  const hip = { x: w2sx(hipW.x), y: w2sy(hipW.y) }
  const chest = { x: w2sx(pose.rider.x), y: w2sy(pose.rider.y) }
  const head = { x: w2sx(pose.head.x), y: w2sy(pose.head.y) }
  const leanShift = pose.lean * 0.14
  const shoulder = {
    x: chest.x + (bar.x - chest.x) * 0.55 + leanShift * s * 0.4,
    y: chest.y - 0.08 * s,
  }

  // leg: hip → knee → peg
  const knee = {
    x: (hip.x + peg.x) / 2 + 0.1 * s,
    y: (hip.y + peg.y) / 2 - 0.16 * s,
  }
  ctx.strokeStyle = '#2b2333'
  ctx.lineWidth = Math.max(4, 0.11 * s)
  ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(knee.x, knee.y); ctx.lineTo(peg.x, peg.y); ctx.stroke()
  // boot
  ctx.strokeStyle = '#1d1418'
  ctx.lineWidth = Math.max(3, 0.08 * s)
  ctx.beginPath(); ctx.moveTo(peg.x, peg.y); ctx.lineTo(peg.x + 0.1 * s, peg.y); ctx.stroke()

  // torso: hips → chest
  ctx.strokeStyle = '#2b2333'
  ctx.lineWidth = Math.max(5, 0.15 * s)
  ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(chest.x, chest.y); ctx.stroke()
  ctx.strokeStyle = col
  ctx.lineWidth = Math.max(2, 0.05 * s)
  ctx.beginPath(); ctx.moveTo(hip.x, hip.y + 0.04 * s); ctx.lineTo(chest.x, chest.y + 0.05 * s); ctx.stroke()

  // arm: shoulder → elbow → bar
  const elbow = {
    x: (shoulder.x + bar.x) / 2 - 0.04 * s,
    y: (shoulder.y + bar.y) / 2 + 0.09 * s,
  }
  ctx.strokeStyle = '#2b2333'
  ctx.lineWidth = Math.max(3.5, 0.095 * s)
  ctx.beginPath(); ctx.moveTo(shoulder.x, shoulder.y); ctx.lineTo(elbow.x, elbow.y); ctx.lineTo(bar.x, bar.y); ctx.stroke()
  // glove
  ctx.fillStyle = '#1d1418'
  ctx.beginPath(); ctx.arc(bar.x, bar.y, Math.max(2.5, 0.055 * s), 0, 7); ctx.fill()

  drawHelmet(ctx, w2sx(pose.head.x), w2sy(pose.head.y), -pose.rider.a + 0, s, col)
}

function drawHelmet(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, s: number, col: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  const r = 0.165 * s
  ctx.fillStyle = '#f2e8d8'
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'
  ctx.lineWidth = Math.max(1.5, 0.025 * s)
  ctx.stroke()
  // stripe
  ctx.strokeStyle = col
  ctx.lineWidth = Math.max(2, 0.05 * s)
  ctx.beginPath(); ctx.arc(0, 0, r * 0.8, Math.PI * 0.7, Math.PI * 1.35); ctx.stroke()
  // visor
  ctx.fillStyle = '#26202b'
  ctx.beginPath()
  ctx.arc(0, 0, r, -0.55, 0.75)
  ctx.arc(0, -0.02 * s, r * 0.8, 0.75, -0.55, true)
  ctx.closePath(); ctx.fill()
  ctx.restore()
}

function drawWheel(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-a)
  // tire
  ctx.strokeStyle = '#1d1418'
  ctx.lineWidth = r * 0.34
  ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0, 7); ctx.stroke()
  // knobs
  ctx.strokeStyle = '#1d1418'
  ctx.lineWidth = r * 0.14
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(ang) * r * 0.92, Math.sin(ang) * r * 0.92)
    ctx.lineTo(Math.cos(ang) * r * 1.06, Math.sin(ang) * r * 1.06)
    ctx.stroke()
  }
  // rim
  ctx.strokeStyle = '#b8b2c0'
  ctx.lineWidth = r * 0.07
  ctx.beginPath(); ctx.arc(0, 0, r * 0.56, 0, 7); ctx.stroke()
  // spokes
  ctx.lineWidth = r * 0.045
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI
    ctx.beginPath()
    ctx.moveTo(Math.cos(ang) * r * 0.56, Math.sin(ang) * r * 0.56)
    ctx.lineTo(-Math.cos(ang) * r * 0.56, -Math.sin(ang) * r * 0.56)
    ctx.stroke()
  }
  // hub
  ctx.fillStyle = '#d9d2df'
  ctx.beginPath(); ctx.arc(0, 0, r * 0.13, 0, 7); ctx.fill()
  ctx.restore()
}

/* ============================== FX ============================== */

const speedSeeds = Array.from({ length: 12 }, (_, i) => hash(i * 17.7))

function drawSpeedLines(ctx: CanvasRenderingContext2D, sc: Scene, w: number, h: number) {
  const k = Math.min(1, (sc.speed - 11) / 14)
  ctx.strokeStyle = `rgba(255,236,210,${0.08 * k})`
  ctx.lineWidth = 2
  for (let i = 0; i < speedSeeds.length; i++) {
    const y = speedSeeds[i] * h
    const speed = sc.speed * 46
    const x = ((speedSeeds[i] * w * 2 - sc.time * speed) % (w + 260) + w + 260) % (w + 260) - 130
    const len = 60 + speedSeeds[(i + 3) % 12] * 130
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke()
  }
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95)
  g.addColorStop(0, 'rgba(10,4,10,0)')
  g.addColorStop(1, 'rgba(10,4,10,0.32)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

/** static bike pose for garage cards */
export function staticPose(spec: BikeSpec): Pose {
  return {
    c: { x: 0, y: 0, a: 0 },
    rear: { x: -0.72, y: -0.38, a: 0 },
    front: { x: 0.74, y: -0.38, a: 0 },
    rider: { x: -0.04, y: 0.34, a: -0.12 },
    head: { x: 0.0, y: 0.72 },
    lean: -0.3,
    dead: false,
  }
}
