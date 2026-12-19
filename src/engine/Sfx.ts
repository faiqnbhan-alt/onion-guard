/** Procedural Web Audio effects. No audio files. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hum: { o: OscillatorNode; g: GainNode } | null = null;
  private last: Record<string, number> = {};
  muted = false;

  constructor() { try { this.muted = localStorage.getItem('og.mute') === '1'; } catch { /* private mode */ } }

  /** Browsers only allow audio after a user gesture. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.5;
      this.out.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }
  setMuted(m: boolean) {
    this.muted = m;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
    try { localStorage.setItem('og.mute', m ? '1' : '0'); } catch { /* private mode */ }
  }
  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
    if (!this.ctx || !this.out || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  private every(key: string, ms: number) {
    const now = performance.now();
    if (now - (this.last[key] ?? -1e9) < ms) return false;
    this.last[key] = now;
    return true;
  }
  click() { this.tone(900, 700, 0.05, 'square', 0.05); }
  place() { this.tone(180, 90, 0.14, 'triangle', 0.5); this.tone(1400, 900, 0.05, 'square', 0.06, 0.02); }
  shield() { if (this.every('shield', 60)) { this.tone(520, 880, 0.14, 'sine', 0.28); this.tone(1040, 1500, 0.1, 'sine', 0.1, 0.02); } }
  zap() { if (this.every('zap', 90)) this.tone(1600, 220, 0.07, 'sawtooth', 0.05); }
  /** Rises with the combo multiplier. */
  chime(combo: number) { if (this.every('chime', 120)) { const f = 440 * 2 ** (Math.min(16, combo * 3) / 12); this.tone(f, f, 0.18, 'triangle', 0.22); this.tone(f * 1.5, f * 1.5, 0.22, 'triangle', 0.15, 0.07); } }
  alarm() { if (this.every('alarm', 700)) { this.tone(740, 740, 0.12, 'square', 0.1); this.tone(520, 520, 0.18, 'square', 0.1, 0.14); } }
  badge() { [0, 4, 7, 12].forEach((n, i) => this.tone(523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.25, 'triangle', 0.2, i * 0.08)); }
  blackout(on: boolean) {
    if (!this.ctx || !this.out) return;
    if (on && !this.hum) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 52; g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.09, this.ctx.currentTime + 0.4);
      o.connect(g).connect(this.out); o.start();
      this.hum = { o, g };
    } else if (!on && this.hum) {
      this.hum.g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4);
      this.hum.o.stop(this.ctx.currentTime + 0.5);
      this.hum = null;
    }
  }
}
