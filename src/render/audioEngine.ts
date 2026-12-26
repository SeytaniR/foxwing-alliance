import type { SimEvent } from '../core/simTypes';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled = false;
  private lastShot = 0;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on && !this.ctx) {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.28;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && on && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.28 : 0, this.ctx.currentTime, 0.06);
    }
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number): void {
    if (!this.enabled || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  handleEvents(events: SimEvent[]): void {
    while (events.length > 0) {
      const ev = events.shift()!;
      if (!this.enabled) continue;
      if (ev.type === 'shoot') {
        const now = performance.now();
        if (now - this.lastShot < 60) continue;
        this.lastShot = now;
        if (ev.weapon === 'cannon') this.tone('triangle', 200, 52, 0.2, 0.2);
        else if (ev.weapon === 'tesla') this.tone('sawtooth', 1200, 260, 0.14, 0.11);
        else if (ev.weapon === 'missile') this.tone('sawtooth', 420, 920, 0.18, 0.08);
        else if (ev.weapon === 'gatling') this.tone('sawtooth', 390, 150, 0.045, 0.05);
        else this.tone('triangle', 520, 180, 0.06, 0.06);
      } else if (ev.type === 'bomb_drop') {
        this.tone('sine', 1120, 300, 0.52, 0.09);
      } else if (ev.type === 'aa_fire') {
        this.tone('triangle', 125, 42, 0.24, 0.18);
      } else if (ev.type === 'aa_flyby') {
        this.tone('sine', 560, 130, 0.34, 0.16);
      } else if (ev.type === 'boom') {
        this.tone('triangle', ev.ground ? 95 : 120, 26, 0.42 * Math.min(1.4, ev.scale), 0.26);
      } else if (ev.type === 'hit_player') {
        this.tone(ev.shield ? 'sine' : 'sawtooth', ev.shield ? 960 : 210, ev.shield ? 420 : 70, 0.18, 0.2);
      } else if (ev.type === 'dash') {
        this.tone('sawtooth', 260, 680, 0.2, 0.14);
      } else if (ev.type === 'special') {
        this.tone('triangle', 180, 880, 0.38, 0.24);
      }
    }
  }
}
