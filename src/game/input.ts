const GAME_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyM', 'Escape', 'Enter',
])

export class Input {
  private down = new Set<string>()
  private edges = new Set<string>()

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault()
      if (!e.repeat) {
        this.down.add(e.code)
        this.edges.add(e.code)
      }
    })
    window.addEventListener('keyup', (e) => this.down.delete(e.code))
    window.addEventListener('blur', () => this.down.clear())
  }

  get accel() { return this.down.has('KeyW') || this.down.has('ArrowUp') }
  get brake() { return this.down.has('KeyS') || this.down.has('ArrowDown') }
  get leanBack() { return this.down.has('KeyA') || this.down.has('ArrowLeft') }
  get leanFwd() { return this.down.has('KeyD') || this.down.has('ArrowRight') }

  edge(code: string): boolean {
    if (this.edges.has(code)) { this.edges.delete(code); return true }
    return false
  }
  anyEdge(): boolean { return this.edges.size > 0 }
  endFrame() { this.edges.clear() }
}
