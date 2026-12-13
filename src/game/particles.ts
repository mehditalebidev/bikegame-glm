type Kind = 'dust' | 'smoke' | 'spark' | 'sparkle' | 'debris' | 'confetti'

interface P {
  x: number; y: number; vx: number; vy: number
  life: number; max: number; size: number
  rot: number; vr: number
  kind: Kind; grav: number
}

const MAX = 600

export class Particles {
  list: P[] = []

  clear() { this.list.length = 0 }

  private add(kind: Kind, x: number, y: number, vx: number, vy: number, life: number, size: number, grav: number, vr = 0, rot = 0) {
    if (this.list.length >= MAX) this.list.shift()
    this.list.push({ x, y, vx, vy, life, max: life, size, rot, vr, kind, grav })
  }

  dustBurst(x: number, y: number, n: number, dir: number, speed = 1) {
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * 1.6
      this.add('dust', x, y, dir * (0.5 + Math.random() * 2.2 * speed), Math.random() * 1.6 * speed,
        0.5 + Math.random() * 0.6, 0.14 + Math.random() * 0.22, -1.6)
    }
  }

  puff(x: number, y: number, vx: number, vy: number) {
    this.add('smoke', x, y, vx, vy, 0.6 + Math.random() * 0.4, 0.1 + Math.random() * 0.1, 0.6, (Math.random() - 0.5) * 2)
  }

  sparks(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI - Math.PI
      this.add('spark', x, y, Math.cos(a) * (3 + Math.random() * 5), Math.sin(a) * (2 + Math.random() * 3),
        0.2 + Math.random() * 0.2, 0.3, -18)
    }
  }

  sparkle(x: number, y: number, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 1 + Math.random() * 2.4
      this.add('sparkle', x, y, Math.cos(a) * s, Math.sin(a) * s + 0.6, 0.5 + Math.random() * 0.4, 0.09 + Math.random() * 0.08, -2)
    }
  }

  debris(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = -0.5 - Math.random() * 1.2
      const s = 3 + Math.random() * 6
      this.add('debris', x, y, Math.cos(a) * s, Math.sin(a) * s + 1, 0.8 + Math.random() * 0.6, 0.14 + Math.random() * 0.2, -22, (Math.random() - 0.5) * 14, Math.random() * 3)
    }
  }

  confetti(x: number, y: number, n = 70) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8
      const s = 4 + Math.random() * 9
      this.add('confetti', x, y + Math.random() * 1.5, Math.cos(a) * s, Math.sin(a) * s, 1.4 + Math.random() * 1.2, 0.1 + Math.random() * 0.12, -7, (Math.random() - 0.5) * 12, Math.random() * 3)
    }
  }

  update(dt: number) {
    const l = this.list
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i]
      p.life -= dt
      if (p.life <= 0) { l.splice(i, 1); continue }
      p.vy += p.grav * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      if (p.kind === 'dust') p.vx *= 1 - dt * 2.2
      if (p.kind === 'confetti') p.vx += Math.sin(p.rot * 3) * dt * 2
    }
  }

  draw(ctx: CanvasRenderingContext2D, s: number, w2sx: (x: number) => number, w2sy: (y: number) => number) {
    for (const p of this.list) {
      const a = Math.max(0, p.life / p.max)
      const x = w2sx(p.x), y = w2sy(p.y)
      if (p.kind === 'dust') {
        const r = p.size * (1 + (1 - a) * 2.2) * s
        ctx.fillStyle = `rgba(216,176,138,${a * 0.5})`
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
      } else if (p.kind === 'smoke') {
        const r = p.size * (1 + (1 - a) * 2.4) * s
        ctx.fillStyle = `rgba(120,110,120,${a * 0.4})`
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill()
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = `rgba(255,230,150,${a})`
        ctx.lineWidth = Math.max(1, 0.04 * s)
        ctx.beginPath(); ctx.moveTo(x, y)
        ctx.lineTo(x - p.vx * 0.03 * s, y + p.vy * 0.03 * s); ctx.stroke()
      } else if (p.kind === 'sparkle') {
        const r = p.size * s * (0.6 + 0.6 * Math.sin(p.life * 22))
        ctx.fillStyle = `rgba(255,240,180,${a})`
        ctx.beginPath()
        ctx.moveTo(x, y - r * 2); ctx.lineTo(x + r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 2, y)
        ctx.lineTo(x + r * 0.6, y + r * 0.6); ctx.lineTo(x, y + r * 2); ctx.lineTo(x - r * 0.6, y + r * 0.6)
        ctx.lineTo(x - r * 2, y); ctx.lineTo(x - r * 0.6, y - r * 0.6)
        ctx.closePath(); ctx.fill()
      } else if (p.kind === 'debris' || p.kind === 'confetti') {
        ctx.save()
        ctx.translate(x, y); ctx.rotate(p.rot)
        if (p.kind === 'debris') {
          ctx.fillStyle = `rgba(150,105,60,${a})`
          ctx.fillRect(-p.size * s * 0.5, -p.size * s * 0.25, p.size * s, p.size * s * 0.5)
        } else {
          const hue = (p.rot * 57) % 360
          ctx.fillStyle = `hsla(${hue},85%,65%,${a})`
          ctx.fillRect(-p.size * s, -p.size * s * 0.45, p.size * s * 2, p.size * s * 0.9)
        }
        ctx.restore()
      }
    }
  }
}
