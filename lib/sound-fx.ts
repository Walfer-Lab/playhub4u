class CasinoSoundEngine {
  private ctx: AudioContext | null = null
  public enabled = true

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = "sine",
    gainPeak = 0.08,
    endFreq?: number,
    delaySec = 0
  ) {
    try {
      const ctx = this.getCtx()
      if (!ctx) return
      const start = ctx.currentTime + delaySec
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, start)
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(30, endFreq),
          start + durationSec
        )
      }
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + durationSec + 0.02)
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  playClick() {
    this.playTone(520, 0.05, "triangle", 0.05, 360)
  }

  playGem(comboIndex = 1) {
    const pitch = Math.min(1320, 480 + comboIndex * 55)
    this.playTone(pitch, 0.14, "sine", 0.09, pitch * 1.25)
    this.playTone(pitch * 1.5, 0.12, "triangle", 0.05, undefined, 0.04)
  }

  playMineBoom() {
    this.playTone(135, 0.36, "sawtooth", 0.14, 38)
    this.playTone(88, 0.42, "square", 0.09, 32, 0.03)
  }

  playCashoutWin() {
    this.playTone(523.25, 0.11, "triangle", 0.08, undefined, 0)
    this.playTone(659.25, 0.11, "triangle", 0.08, undefined, 0.07)
    this.playTone(783.99, 0.13, "triangle", 0.09, undefined, 0.14)
    this.playTone(1046.5, 0.24, "sine", 0.1, undefined, 0.21)
  }

  playTakeoff() {
    this.playTone(220, 0.28, "sine", 0.06, 540)
  }

  playCrash() {
    this.playTone(300, 0.32, "sawtooth", 0.11, 75)
  }

  playDiceRoll() {
    this.playTone(420, 0.06, "triangle", 0.06, 620, 0)
    this.playTone(580, 0.06, "triangle", 0.06, 840, 0.06)
  }

  playCoinFlip() {
    this.playTone(740, 0.08, "sine", 0.07, 1180, 0)
    this.playTone(980, 0.09, "sine", 0.06, 1360, 0.07)
  }

  playRpsClash() {
    this.playTone(340, 0.08, "triangle", 0.07, 510, 0)
    this.playTone(510, 0.1, "sine", 0.07, 680, 0.07)
  }

  playDraw() {
    this.playTone(440, 0.12, "sine", 0.06, 440, 0)
    this.playTone(440, 0.14, "sine", 0.05, 440, 0.12)
  }

  playBalloonPump(pumpCount = 1) {
    const base = Math.min(880, 260 + pumpCount * 28)
    this.playTone(base, 0.11, "sine", 0.075, base * 1.28, 0)
  }

  playBalloonPop() {
    this.playTone(190, 0.08, "sawtooth", 0.16, 48, 0)
    this.playTone(95, 0.22, "square", 0.1, 30, 0.02)
  }
}

export const soundFx = new CasinoSoundEngine()
