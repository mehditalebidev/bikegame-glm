import './style.css'
import { Input } from './game/input'
import { AudioSys } from './game/audio'
import { Save } from './game/save'
import { UI } from './game/ui'
import { Game } from './game/game'

const canvas = document.getElementById('game') as HTMLCanvasElement
const input = new Input()
const audio = new AudioSys()
const save = new Save()
const ui = new UI(audio, save)
const game = new Game(canvas, input, audio, save, ui)

ui.bind(game)
;(window as any).game = game // debug/testing hook

// audio needs a user gesture; any click or key wakes it up
const wake = () => { audio.init(); audio.setVolume(save.volume); audio.setMuted(save.muted) }
window.addEventListener('pointerdown', wake, { once: false })
window.addEventListener('keydown', wake, { once: true })

game.boot()
