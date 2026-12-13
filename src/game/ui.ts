import type { Game } from './game'
import { fmtTime } from './game'
import { LEVELS } from './levels'
import { BIKES } from './bike'
import { AudioSys } from './audio'
import { Save } from './save'
import { drawBike, staticPose } from './render'

const $ = (id: string) => document.getElementById(id)!
const SCREENS = ['s-menu', 's-levels', 's-garage', 's-controls', 's-sound', 's-pause', 's-over', 's-complete', 's-tutorial']

export class UI {
  tutorialVisible = false
  private toastTimer = 0

  constructor(private audio: AudioSys, private save: Save) {}

  show(id: string | null) {
    for (const s of SCREENS) $(s).classList.toggle('on', s === id)
    ;(document.activeElement as HTMLElement | null)?.blur?.()
  }

  showMenu() {
    $('hud').classList.add('hidden')
    this.show('s-menu')
  }

  showGame() {
    $('hud').classList.remove('hidden')
    this.show(null)
  }

  togglePause(g: Game) {
    if (g.state !== 'playing') return
    g.paused = !g.paused
    if (g.paused) { this.audio.skid(0); this.show('s-pause') } else this.show(null)
    this.audio.click()
  }

  showOver(g: Game, cause: 'head' | 'impact' | 'fell' | 'fuel' | 'stuck') {
    const titles = { head: 'CRASHED', impact: 'CRASHED', fell: 'LOST TO THE CANYON', fuel: 'TANK EMPTY', stuck: 'JAMMED' }
    const causes = {
      head: 'THE RIDER ATE DIRT',
      impact: 'TOO MUCH SPEED FOR THAT IMPACT',
      fell: 'GRAVITY CLAIMED ANOTHER RIDER',
      fuel: 'THE ENGINE GURGLED ITS LAST SPUTTER',
      stuck: 'THE BIKE WEDGED ITSELF INTO THE WORLD',
    }
    const tips = {
      head: 'Lean back (A) before landings to keep the front wheel up.',
      impact: 'Feather the brake (S) — slow before obstacles.',
      fell: 'Some gaps need full speed. Some need respect.',
      fuel: 'Cans refill the tank — ride through them.',
      stuck: 'The bike jammed. Take the checkpoint and try a different line.',
    }
    $('over-title').textContent = titles[cause]
    $('over-cause').textContent = causes[cause]
    $('over-tip').textContent = tips[cause]
    this.show('s-over')
  }

  showComplete(g: Game, t: number, stars: number, isRecord: boolean) {
    $('comp-title').textContent = LEVELS[g.levelId].name + ' — COMPLETE'
    const starEl = $('comp-stars')
    starEl.innerHTML = ''
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span')
      s.textContent = '★'
      if (i < stars) s.className = 'lit'
      starEl.appendChild(s)
    }
    const stats = $('comp-stats')
    const best = g.save.best[g.levelId]
    stats.innerHTML = `
      <div class="srow"><span>TIME</span><b>${fmtTime(t)}${isRecord ? ' <span class="newrec">NEW BEST</span>' : ''}</b></div>
      <div class="srow"><span>BEST</span><b>${fmtTime(best?.time ?? t)}</b></div>
      <div class="srow"><span>FUEL LEFT</span><b>${Math.round(g.fuel)}%</b></div>
      <div class="srow"><span>FUEL CANS</span><b>${g.cans} / ${g.level.pickups.length}</b></div>
      <div class="srow"><span>CRASHES</span><b>${g.crashes}</b></div>
      <div class="srow"><span>PAR TIME</span><b>${fmtTime(g.level.par)}</b></div>`
    const nextBtn = $('b-next') as HTMLButtonElement
    nextBtn.style.display = g.levelId + 1 < LEVELS.length ? '' : 'none'
    this.show('s-complete')
  }

  showTutorial() {
    this.tutorialVisible = true
    this.show('s-tutorial')
  }

  dismissTutorial() {
    if (!this.tutorialVisible) return
    this.tutorialVisible = false
    this.save.tutorialSeen = true
    this.save.flush()
    this.show(null)
  }

  toast(msg: string) {
    const t = $('toast')
    t.textContent = msg
    t.classList.remove('show')
    void t.offsetWidth
    t.classList.add('show')
  }

  updateHUD(g: Game) {
    if (g.state === 'menu') return
    const pct = Math.max(0, Math.min(100, g.fuel))
    const fill = $('fuel-fill') as HTMLElement
    fill.style.width = pct + '%'
    ;(fill.parentElement as HTMLElement).classList.toggle('low', pct < 30)
    $('fuel-num').textContent = String(Math.round(pct))
    $('cans-num').textContent = `${g.cans} / ${g.level.pickups.length}`
    $('lvl-name').textContent = LEVELS[g.levelId].name
    const bikeX = g.bike ? g.bike.chassis.getPosition().x : g.level.spawn.x
    const prog = Math.max(0, Math.min(1, (bikeX - g.level.spawn.x) / (g.level.finishX - g.level.spawn.x)))
    ;($('prog-fill') as HTMLElement).style.width = (prog * 100).toFixed(1) + '%'
    ;($('prog-dot') as HTMLElement).style.left = (prog * 100).toFixed(1) + '%'
    $('speed-num').textContent = String(Math.round(g.speedKmh))
    $('time-num').textContent = fmtTime(g.time)
    $('hint').textContent = g.bike && g.bike.dead ? 'SPACE — RESPAWN AT CHECKPOINT' : 'ESC pause · R restart · M mute'
  }

  buildLevelGrid(g: Game) {
    const grid = $('level-grid')
    grid.innerHTML = ''
    LEVELS.forEach((def, i) => {
      const locked = i > g.save.unlocked
      const card = document.createElement('button')
      card.className = 'lvl-card' + (locked ? ' locked' : '')
      const best = g.save.best[i]
      const stars = best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) : '☆☆☆'
      card.innerHTML = `<div class="n">LEVEL ${i}</div><div class="nm">${locked ? 'LOCKED' : def.name}</div>
        <div class="st">${locked ? '···' : stars}</div>
        <div class="bt">${best && !locked ? 'BEST ' + fmtTime(best.time) : (locked ? '' : `PAR ${fmtTime(g.level.par)}`)}</div>`
      if (!locked) card.addEventListener('click', () => { this.audio.click(); g.startLevel(i) })
      grid.appendChild(card)
    })
  }

  buildGarage(g: Game) {
    const wrap = $('bike-cards')
    wrap.innerHTML = ''
    BIKES.forEach((spec, i) => {
      const card = document.createElement('button')
      card.className = 'bike-card' + (g.save.bike === i ? ' sel' : '')
      card.innerHTML = `<canvas width="220" height="100"></canvas>
        <div class="nm">${spec.name}</div><div class="ds">${spec.desc}</div>
        <div class="stat-row"><span>SPD</span><div class="sbar"><i style="width:${Math.round(spec.maxSpin / 60 * 100)}%"></i></div></div>
        <div class="stat-row"><span>TQ</span><div class="sbar"><i style="width:${Math.round(spec.engine / 90 * 100)}%"></i></div></div>
        <div class="stat-row"><span>AIR</span><div class="sbar"><i style="width:${Math.round(spec.leanAir / 40 * 100)}%"></i></div></div>`
      card.addEventListener('click', () => {
        g.save.bike = i
        g.save.flush()
        this.audio.click()
        this.buildGarage(g)
      })
      wrap.appendChild(card)
      const ctx = (card.querySelector('canvas') as HTMLCanvasElement).getContext('2d')!
      drawBikeIcon(ctx, spec)
    })
  }

  bind(g: Game) {
    $('b-ride').addEventListener('click', () => { this.audio.init(); this.audio.click(); g.rideNext() })
    $('b-levels').addEventListener('click', () => { this.audio.init(); this.audio.click(); this.buildLevelGrid(g); this.show('s-levels') })
    $('b-garage').addEventListener('click', () => { this.audio.init(); this.buildGarage(g); this.show('s-garage') })
    $('b-controls').addEventListener('click', () => { this.audio.init(); this.show('s-controls') })
    $('b-sound').addEventListener('click', () => { this.audio.init(); this.show('s-sound') })
    $('b-levels-back').addEventListener('click', () => this.show('s-menu'))
    $('b-garage-back').addEventListener('click', () => this.show('s-menu'))
    $('b-controls-back').addEventListener('click', () => this.show('s-menu'))
    $('b-sound-back').addEventListener('click', () => this.show('s-menu'))

    $('b-resume').addEventListener('click', () => this.togglePause(g))
    $('b-restart').addEventListener('click', () => { g.paused = false; g.restartLevel() })
    $('b-pause-menu').addEventListener('click', () => { g.paused = false; g.toMenu() })

    $('b-again').addEventListener('click', () => g.respawn())
    $('b-over-menu').addEventListener('click', () => g.toMenu())

    $('b-next').addEventListener('click', () => g.nextLevel())
    $('b-replay').addEventListener('click', () => g.restartLevel())
    $('b-comp-menu').addEventListener('click', () => g.toMenu())

    const vol = $('volume') as HTMLInputElement
    const mute = $('mute') as HTMLInputElement
    vol.value = String(Math.round(g.save.volume * 100))
    mute.checked = g.save.muted
    vol.addEventListener('input', () => {
      g.save.volume = Number(vol.value) / 100
      this.audio.setVolume(g.save.volume)
      g.save.flush()
    })
    mute.addEventListener('change', () => {
      g.save.muted = mute.checked
      this.audio.setMuted(mute.checked)
      g.save.flush()
    })
  }
}

function drawBikeIcon(ctx: CanvasRenderingContext2D, spec: (typeof BIKES)[number]) {
  // draw a small static side-view using the main draw code at fixed scale
  const w = 220, h = 100, s = 46
  ctx.clearRect(0, 0, w, h)
  const sx = w * 0.5, sy = h * 0.62
  const pose = staticPose(spec)
  drawBike(ctx, pose, spec, (x: number) => sx + x * s, (y: number) => sy - y * s, s)
}
