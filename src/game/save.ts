const KEY = 'dustline-save-v1'

export interface Best { time: number; stars: number }

export class Save {
  unlocked = 0
  best: Record<number, Best> = {}
  bike = 0
  volume = 0.8
  muted = false
  tutorialSeen = false

  constructor() {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw) Object.assign(this, JSON.parse(raw))
    } catch { /* fresh start */ }
  }

  flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        unlocked: this.unlocked, best: this.best, bike: this.bike,
        volume: this.volume, muted: this.muted, tutorialSeen: this.tutorialSeen,
      }))
    } catch { /* storage unavailable */ }
  }

  record(levelId: number, time: number, stars: number) {
    const b = this.best[levelId]
    if (!b || time < b.time) this.best[levelId] = { time, stars }
    else b.stars = Math.max(b.stars, stars)
    this.flush()
  }
}
