import type { GameSimulation } from '../core/simulation';

function createPinkNoiseBuffer(ctx: AudioContext, seconds = 2.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.5362) * 0.11));
  }
  return buf;
}

/**
 * Continuous reactive aircraft engine (adapts timbre to equipped propulsor:
 * propeller / turbine / rockets / pulse) + dynamic altitude wind & weather wash.
 */
export class AudioAmbient {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private engOsc: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private engLfo: OscillatorNode | null = null;
  private engLfoGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private radOsc: OscillatorNode | null = null;
  private radGain: GainNode | null = null;
  private activeProp = 'propeller';
  private started = false;

  attach(ctx: AudioContext, ambientBus: GainNode): void {
    if (this.started) return;
    this.ctx = ctx;
    this.bus = ambientBus;
    const now = ctx.currentTime;
    const noiseBuf = createPinkNoiseBuffer(ctx, 2.5);

    // 1. Reactive aircraft engine voice
    this.engOsc = ctx.createOscillator();
    this.engSub = ctx.createOscillator();
    this.engLfo = ctx.createOscillator();
    this.engLfoGain = ctx.createGain();
    this.engFilter = ctx.createBiquadFilter();
    this.engGain = ctx.createGain();

    this.engOsc.type = 'sawtooth';
    this.engSub.type = 'triangle';
    this.engLfo.type = 'sine';
    this.engOsc.frequency.setValueAtTime(56, now);
    this.engSub.frequency.setValueAtTime(28, now);
    this.engLfo.frequency.setValueAtTime(12, now);
    this.engLfoGain.gain.setValueAtTime(0.014, now);
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.setValueAtTime(210, now);
    this.engFilter.Q.setValueAtTime(2.0, now);
    this.engGain.gain.setValueAtTime(0, now);

    const subMix = ctx.createGain();
    subMix.gain.value = 0.7;
    this.engOsc.connect(this.engFilter);
    this.engSub.connect(subMix);
    subMix.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engLfo.connect(this.engLfoGain);
    this.engLfoGain.connect(this.engGain.gain);
    this.engGain.connect(ambientBus);

    // 2. Altitude wind bed
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.setValueAtTime(420, now);
    this.windFilter.Q.setValueAtTime(0.85, now);
    this.windGain = ctx.createGain();
    this.windGain.gain.setValueAtTime(0, now);
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(ambientBus);

    // 3. Rain / storm hiss bed
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.setValueAtTime(1650, now);
    this.rainFilter.Q.setValueAtTime(0.55, now);
    this.rainGain = ctx.createGain();
    this.rainGain.gain.setValueAtTime(0, now);
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(ambientBus);

    // 4. Subtle radioactive storm hum
    this.radOsc = ctx.createOscillator();
    this.radOsc.type = 'sawtooth';
    this.radOsc.frequency.setValueAtTime(48, now);
    const radLp = ctx.createBiquadFilter();
    radLp.type = 'lowpass';
    radLp.frequency.setValueAtTime(115, now);
    this.radGain = ctx.createGain();
    this.radGain.gain.setValueAtTime(0, now);
    this.radOsc.connect(radLp);
    radLp.connect(this.radGain);
    this.radGain.connect(ambientBus);

    this.engOsc.start(now);
    this.engSub.start(now);
    this.engLfo.start(now);
    windSrc.start(now);
    rainSrc.start(now);
    this.radOsc.start(now);
    this.started = true;
  }

  private applyPropProfile(prop: string): void {
    if (!this.ctx || !this.engOsc || !this.engSub || !this.engFilter) return;
    this.activeProp = prop;
    if (prop === 'propeller') {
      this.engOsc.type = 'sawtooth'; this.engSub.type = 'triangle'; this.engFilter.Q.value = 2.2;
    } else if (prop === 'turbine') {
      this.engOsc.type = 'triangle'; this.engSub.type = 'sine'; this.engFilter.Q.value = 3.2;
    } else if (prop === 'rockets') {
      this.engOsc.type = 'sawtooth'; this.engSub.type = 'sawtooth'; this.engFilter.Q.value = 1.1;
    } else {
      this.engOsc.type = 'sine'; this.engSub.type = 'triangle'; this.engFilter.Q.value = 4.0;
    }
  }

  update(sim: GameSimulation | null, active: boolean): void {
    if (!this.started || !this.ctx || !this.bus) return;
    const now = this.ctx.currentTime;
    if (!sim || !active || sim.player.hp <= 0) {
      this.engGain?.gain.setTargetAtTime(0, now, 0.25);
      this.windGain?.gain.setTargetAtTime(0, now, 0.25);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.3);
      this.radGain?.gain.setTargetAtTime(0, now, 0.25);
      return;
    }

    const prop = sim.build.slots.prop;
    if (prop !== this.activeProp) this.applyPropProfile(prop);

    const p = sim.player;
    const speedNorm = Math.max(0, Math.min(1.4, p.speed / Math.max(120, sim.stats.cruiseSpeed)));
    const boost = p.boostHeat;
    const dash = p.dashTimer > 0 ? 1 : 0;

    let baseF = 54, lfoF = 11 + speedNorm * 9, fc = 190 + speedNorm * 140 + boost * 220 + dash * 160, g = 0.055;
    if (prop === 'turbine') { baseF = 105; lfoF = 18; fc = 360 + speedNorm * 280 + boost * 380; g = 0.042; }
    else if (prop === 'rockets') { baseF = 44; lfoF = 24; fc = 165 + speedNorm * 150 + boost * 280; g = 0.068; }
    else if (prop === 'pulse') { baseF = 76; lfoF = 7 + speedNorm * 6; fc = 260 + speedNorm * 180 + boost * 260; g = 0.046; }

    const freq = baseF * (0.86 + speedNorm * 0.24 + boost * 0.28 + dash * 0.22);
    this.engOsc?.frequency.setTargetAtTime(freq, now, 0.08);
    this.engSub?.frequency.setTargetAtTime(freq * 0.5, now, 0.08);
    this.engLfo?.frequency.setTargetAtTime(lfoF, now, 0.12);
    this.engLfoGain?.gain.setTargetAtTime(prop === 'propeller' ? 0.014 : 0.006, now, 0.12);
    this.engFilter?.frequency.setTargetAtTime(fc, now, 0.08);
    this.engGain?.gain.setTargetAtTime(g + boost * 0.025 + dash * 0.02, now, 0.12);

    this.windFilter?.frequency.setTargetAtTime(320 + speedNorm * 260 + boost * 340, now, 0.15);
    this.windGain?.gain.setTargetAtTime(0.065 + speedNorm * 0.045 + boost * 0.06, now, 0.18);

    const w = sim.weather.weather;
    const rainTarget = w === 'rain' ? 0.12 : (w === 'lightning' ? 0.2 : (w === 'fog' ? 0.05 : 0));
    this.rainGain?.gain.setTargetAtTime(rainTarget, now, 0.45);
    this.rainFilter?.frequency.setTargetAtTime(w === 'lightning' ? 1950 : 1450, now, 0.4);
    this.radGain?.gain.setTargetAtTime(w === 'radioactive' ? 0.055 : (w === 'solar' ? 0.032 : 0), now, 0.45);
    this.radOsc?.frequency.setTargetAtTime(w === 'solar' ? 66 : 46, now, 0.4);
  }
}
