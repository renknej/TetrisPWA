/** Dezente synthetische Klänge über WebAudio – keine Audiodateien nötig. */
export class SoundBoard {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = true;

  /** Muss aus einer Nutzerinteraktion heraus aufgerufen werden (iOS-Autoplay). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slideTo?: number): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  move(): void {
    this.tone(220, 0.035, 'square', 0.025);
  }

  rotate(): void {
    this.tone(330, 0.05, 'triangle', 0.04, 0, 392);
  }

  softDrop(): void {
    this.tone(160, 0.025, 'square', 0.02);
  }

  lock(): void {
    this.tone(110, 0.07, 'square', 0.045, 0, 82);
  }

  hardDrop(): void {
    this.tone(90, 0.1, 'square', 0.06, 0, 60);
  }

  hold(): void {
    this.tone(440, 0.07, 'triangle', 0.045, 0, 330);
  }

  denied(): void {
    this.tone(120, 0.06, 'sawtooth', 0.025);
  }

  clear(lines: number, levelUp = false): void {
    const notes = lines >= 4 ? [523, 659, 784, 1047] : [523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.06, i * 0.055));
    if (lines >= 4) this.tone(1319, 0.22, 'triangle', 0.05, notes.length * 0.055);
    if (levelUp) {
      this.tone(392, 0.1, 'triangle', 0.06, 0.28);
      this.tone(523, 0.16, 'triangle', 0.06, 0.37);
    }
  }

  start(): void {
    this.tone(392, 0.09, 'triangle', 0.05);
    this.tone(523, 0.12, 'triangle', 0.05, 0.09);
    this.tone(659, 0.16, 'triangle', 0.05, 0.18);
  }

  gameOver(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.055, i * 0.13));
  }
}
