/** Procedural WebAudio engine — no external assets. */
export class AudioSys {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private engGain: GainNode | null = null
  private engFilter: BiquadFilterNode | null = null
  private engOsc1: OscillatorNode | null = null
  private engOsc2: OscillatorNode | null = null
  private skidGain: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  private lastThump = 0
  private lastBeep = 0

  volume = 0.8
  muted = false

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return }
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext
      this.ctx = new Ctx()
      const master = this.ctx.createGain()
      master.gain.value = this.muted ? 0 : this.volume
      master.connect(this.ctx.destination)
      this.master = master

      // engine: two detuned oscillators through a lowpass
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'; filter.frequency.value = 700; filter.Q.value = 2
      const gain = this.ctx.createGain(); gain.gain.value = 0
      const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 70
      const o2 = this.ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 35
      o1.connect(filter); o2.connect(filter)
      filter.connect(gain); gain.connect(master)
      o1.start(); o2.start()
      this.engGain = gain; this.engFilter = filter; this.engOsc1 = o1; this.engOsc2 = o2

      // looping white noise for skid / thump
      const len = this.ctx.sampleRate
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
      this.noiseBuf = buf

      const skidSrc = this.ctx.createBufferSource()
      skidSrc.buffer = buf; skidSrc.loop = true
      const skidFilter = this.ctx.createBiquadFilter()
      skidFilter.type = 'bandpass'; skidFilter.frequency.value = 550; skidFilter.Q.value = 0.8
      const skidGain = this.ctx.createGain(); skidGain.gain.value = 0
      skidSrc.connect(skidFilter); skidFilter.connect(skidGain); skidGain.connect(master)
      skidSrc.start()
      this.skidGain = skidGain
    } catch { this.ctx = null }
  }

  private env(node: GainNode, t0: number, peak: number, attack: number, decay: number) {
    const g = node.gain
    g.setValueAtTime(0.0001, t0)
    g.linearRampToValueAtTime(peak, t0 + attack)
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay)
  }

  private tone(freq0: number, freq1: number, peak: number, attack: number, decay: number, type: OscillatorType = 'sine', when = 0) {
    if (!this.ctx || !this.master) return
    const t0 = this.ctx.currentTime + when
    const osc = this.ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq0, t0)
    if (freq1 !== freq0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t0 + attack + decay)
    const g = this.ctx.createGain()
    this.env(g, t0, peak, attack, decay)
    osc.connect(g); g.connect(this.master)
    osc.start(t0); osc.stop(t0 + attack + decay + 0.05)
  }

  private noise(peak: number, attack: number, decay: number, filterFreq0: number, filterFreq1: number, type: BiquadFilterType = 'lowpass') {
    if (!this.ctx || !this.master || !this.noiseBuf) return
    const t0 = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    const f = this.ctx.createBiquadFilter()
    f.type = type; f.frequency.setValueAtTime(filterFreq0, t0)
    f.frequency.exponentialRampToValueAtTime(Math.max(20, filterFreq1), t0 + attack + decay)
    const g = this.ctx.createGain()
    this.env(g, t0, peak, attack, decay)
    src.connect(f); f.connect(g); g.connect(this.master)
    src.start(t0); src.stop(t0 + attack + decay + 0.05)
  }

  /** rpm01 0..1, throttle01 0..1, running=false → silence, sputter → dying engine */
  engine(rpm01: number, throttle01: number, running: boolean, sputter = false) {
    if (!this.ctx || !this.engGain || !this.engOsc1 || !this.engOsc2 || !this.engFilter) return
    const t = this.ctx.currentTime
    const targetGain = running ? (sputter ? (Math.random() < 0.5 ? 0.03 : 0.09) : 0.045 + throttle01 * 0.13 + rpm01 * 0.07) : 0
    this.engGain.gain.setTargetAtTime(targetGain, t, 0.06)
    let f = 62 + rpm01 * 210 + throttle01 * 30
    if (sputter) f *= 0.6 + Math.random() * 0.5
    this.engOsc1.frequency.setTargetAtTime(f, t, 0.04)
    this.engOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.04)
    this.engFilter.frequency.setTargetAtTime(500 + rpm01 * 2200, t, 0.08)
  }

  skid(level01: number) {
    if (!this.skidGain || !this.ctx) return
    this.skidGain.gain.setTargetAtTime(level01 * 0.25, this.ctx.currentTime, 0.05)
  }

  thump(intensity01: number) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (now - this.lastThump < 0.09) return
    this.lastThump = now
    const i = Math.min(1, intensity01)
    this.tone(110, 42, 0.4 * i, 0.005, 0.14 + i * 0.08, 'sine')
    this.noise(0.25 * i, 0.004, 0.09, 900, 120)
  }

  chime() {
    this.tone(740, 740, 0.22, 0.005, 0.18, 'sine')
    this.tone(1108, 1108, 0.18, 0.005, 0.26, 'sine', 0.05)
  }

  checkpoint() {
    this.tone(523, 523, 0.2, 0.005, 0.12, 'triangle')
    this.tone(659, 659, 0.2, 0.005, 0.2, 'triangle', 0.08)
  }

  beepLow() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (now - this.lastBeep < 2.2) return
    this.lastBeep = now
    this.tone(220, 220, 0.18, 0.005, 0.12, 'square')
  }

  crash() {
    this.noise(0.55, 0.005, 0.45, 1400, 120)
    this.tone(80, 28, 0.5, 0.005, 0.4, 'triangle')
  }

  shatter() {
    this.noise(0.4, 0.004, 0.22, 2600, 400, 'bandpass')
  }

  finish() {
    const notes = [392, 523, 659, 784]
    notes.forEach((n, i) => this.tone(n, n, 0.22, 0.005, 0.3, 'triangle', i * 0.09))
  }

  click() { this.tone(300, 300, 0.12, 0.002, 0.05, 'square') }

  setVolume(v: number) {
    this.volume = v
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.05)
  }

  setMuted(m: boolean) {
    this.muted = m
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05)
  }
}
