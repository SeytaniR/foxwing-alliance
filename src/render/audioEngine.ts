import type { SimEvent } from '../core/simTypes';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private enabled = false;
  private lastShot = 0;
  private lastHit = 0;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on && !this.ctx) {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.28;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 1.5;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048;
          d[i] = (b0 + b1 + b2 + w * 0.04) * 1.4;
        }
        this.noiseBuf = buf;
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && on && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0.28 : 0, this.ctx.currentTime, 0.06);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number): void {
    if (!this.enabled || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g); g.connect(this.master); osc.start(now); osc.stop(now + dur + 0.02);
  }

  private noise(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number): void {
    if (!this.enabled || !this.ctx || !this.master || !this.noiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter(); flt.type = type;
    flt.frequency.setValueAtTime(f0, now); flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master); src.start(now); src.stop(now + dur + 0.03);
  }

  handleEvents(events: SimEvent[]): void {
    while (events.length > 0) {
      const ev = events.shift()!;
      if (!this.enabled) continue;
      const now = performance.now();
      switch (ev.type) {
        case 'shoot':
          if (now - this.lastShot < 60) continue;
          this.lastShot = now;
          if (ev.weapon === 'cannon') this.tone('triangle', 200, 52, 0.2, 0.2);
          else if (ev.weapon === 'tesla') this.tone('sawtooth', 1200, 260, 0.14, 0.11);
          else if (ev.weapon === 'missile') this.tone('sawtooth', 420, 920, 0.18, 0.08);
          else if (ev.weapon === 'gatling') this.tone('sawtooth', 390, 150, 0.045, 0.05);
          else this.tone('triangle', 520, 180, 0.06, 0.06);
          break;
        case 'armor_hit':
          if (now - this.lastHit < 60) continue;
          this.lastHit = now;
          this.tone('square', 920 + Math.random() * 220, 320, 0.04, 0.03);
          break;
        case 'turret_lock':
          this.tone('sine', 880, 1120, 0.14, 0.11);
          setTimeout(() => this.tone('sine', 1120, 1320, 0.14, 0.1), 160);
          break;
        case 'cannon_boom':
          this.tone('triangle', 150, 40, 0.34, 0.3); this.noise('lowpass', 720, 120, 0.38, 0.26); break;
        case 'dash_charge':
          this.tone('sawtooth', 110, 420, 0.9, 0.13); this.noise('bandpass', 240, 1100, 0.9, 0.1); break;
        case 'dash_launch':
          this.tone('sawtooth', 260, 65, 0.45, 0.24); this.noise('lowpass', 1400, 280, 0.55, 0.26); break;
        case 'hook_windup': this.tone('square', 380, 640, 0.16, 0.11); break;
        case 'hook_launch': this.noise('bandpass', 1800, 650, 0.28, 0.2); this.tone('sawtooth', 680, 190, 0.22, 0.14); break;
        case 'hook_latch':
          this.tone('square', 280, 160, 0.14, 0.24);
          setTimeout(() => this.tone('square', 660, 520, 0.16, 0.2), 90);
          break;
        case 'crunch_impact': this.tone('sawtooth', 130, 32, 0.42, 0.34); this.noise('lowpass', 1200, 90, 0.44, 0.34); break;
        case 'centipede_hiss': this.noise('bandpass', 2200, 750, 0.36, 0.2); this.tone('sawtooth', 320, 140, 0.25, 0.08); break;
        case 'venom_splash': this.noise('bandpass', 1400, 420, 0.32, 0.22); this.tone('sine', 480, 180, 0.2, 0.12); break;
        case 'drone_arm': this.tone('square', 520, 980, 0.16, 0.1); break;
        case 'drone_launch': this.noise('bandpass', 900, 2100, 0.3, 0.18); this.tone('sawtooth', 340, 720, 0.24, 0.12); break;
        case 'kamikaze_boom': this.tone('triangle', 125, 28, 0.48, 0.34); this.noise('lowpass', 1100, 110, 0.52, 0.32); break;
        case 'bomb_drop': this.tone('sine', 1120, 300, 0.52, 0.09); break;
        case 'aa_fire': this.tone('triangle', 125, 42, 0.24, 0.18); this.noise('lowpass', 580, 140, 0.2, 0.15); break;
        case 'aa_flyby': this.noise('bandpass', 1600, 280, 0.36, 0.2); this.tone('sine', 560, 130, 0.34, 0.14); break;
        case 'boom': this.tone('triangle', ev.ground ? 95 : 120, 26, 0.42 * Math.min(1.4, ev.scale), 0.24); this.noise('lowpass', 820, 110, 0.36, 0.2); break;
        case 'hit_player':
          this.tone(ev.shield ? 'sine' : 'sawtooth', ev.shield ? 960 : 210, ev.shield ? 420 : 70, 0.18, 0.2);
          if (!ev.shield) this.noise('lowpass', 900, 160, 0.18, 0.18);
          break;
        case 'dash': this.tone('sawtooth', 260, 680, 0.2, 0.14); break;
        case 'special': this.tone('triangle', 180, 880, 0.38, 0.24); break;
        case 'skill_fx':
          if (ev.fx === 'mobility') { this.tone('sawtooth', 240, 760, 0.26, 0.16); this.noise('bandpass', 700, 1900, 0.24, 0.12); }
          else if (ev.fx === 'defense') { this.tone('sine', 340, 520, 0.28, 0.18); this.tone('triangle', 520, 680, 0.22, 0.1); }
          else if (ev.fx === 'emp') { this.tone('sawtooth', 1100, 120, 0.42, 0.2); this.noise('bandpass', 2200, 320, 0.4, 0.18); }
          else if (ev.fx === 'heal') { this.tone('sine', 520, 880, 0.26, 0.18); setTimeout(() => this.tone('sine', 660, 1080, 0.26, 0.15), 100); }
          else if (ev.fx === 'buff') { this.tone('triangle', 320, 660, 0.3, 0.16); }
          else if (ev.fx === 'tactical') { this.tone('square', 680, 960, 0.14, 0.1); setTimeout(() => this.tone('square', 960, 1180, 0.14, 0.08), 80); }
          else { this.tone('triangle', 220, 62, 0.28, 0.22); this.noise('lowpass', 980, 180, 0.26, 0.18); }
          break;
        case 'weather_thunder':
          this.noise('lowpass', 420, 65, 0.75, 0.3); this.tone('triangle', 85, 26, 0.55, 0.24);
          break;
        case 'weather_lightning_warn':
          this.noise('bandpass', 1800, 3200, 0.18, 0.11); this.tone('sawtooth', 640, 1320, 0.16, 0.07);
          break;
        case 'weather_solar_warn':
          this.tone('sine', 1240, 1680, 0.12, 0.09);
          setTimeout(() => this.tone('sine', 1560, 1980, 0.12, 0.08), 120);
          break;
        case 'weather_solar_fire':
          this.tone('sawtooth', 520, 110, 0.42, 0.22); this.noise('bandpass', 2400, 420, 0.46, 0.24);
          break;
        case 'weather_geiger':
          this.tone('square', 2600, 1800, 0.018, 0.05);
          setTimeout(() => this.tone('square', 2600, 1800, 0.018, 0.05), 55);
          setTimeout(() => this.tone('square', 2600, 1800, 0.018, 0.05), 135);
          break;
        case 'weather_rad_hit':
          this.noise('bandpass', 1600, 500, 0.3, 0.2); this.tone('sawtooth', 290, 95, 0.24, 0.18);
          break;
        case 'boss_roar':
          this.tone('sawtooth', 120, 48, 0.65, 0.26); this.noise('lowpass', 520, 110, 0.7, 0.24);
          break;
        case 'boss_beam':
          this.tone('sawtooth', 420, 190, 0.55, 0.2); this.noise('bandpass', 1600, 620, 0.55, 0.18);
          break;
        case 'boss_mortar':
          this.tone('triangle', 140, 38, 0.32, 0.24); this.noise('lowpass', 620, 130, 0.3, 0.2);
          break;
        case 'boss_shield':
          this.tone('sine', 1480, 980, 0.08, 0.09); this.tone('triangle', 1920, 1320, 0.06, 0.05);
          break;
        case 'hive_shield_up':
          this.tone('square', 280, 560, 0.26, 0.14); this.tone('triangle', 620, 420, 0.32, 0.16);
          setTimeout(() => this.tone('sine', 840, 620, 0.22, 0.14), 110);
          break;
        case 'hive_shield_break':
          this.noise('bandpass', 1800, 260, 0.55, 0.26); this.tone('sawtooth', 780, 92, 0.48, 0.22);
          break;
        case 'bee_sting':
          this.tone('sawtooth', 1420, 320, 0.16, 0.14); this.noise('bandpass', 2400, 900, 0.14, 0.12);
          break;
        case 'level_up': {
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((f, idx) => {
            setTimeout(() => {
              this.tone('triangle', f, f * 1.015, idx === 3 ? 0.52 : 0.22, idx === 3 ? 0.22 : 0.16);
              this.tone('sine', f * 2, f * 2, idx === 3 ? 0.44 : 0.16, idx === 3 ? 0.1 : 0.06);
            }, idx * 80);
          });
          break;
        }
      }
    }
  }
}
