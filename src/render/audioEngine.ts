import type { SimEvent } from '../core/simTypes';
import type { GameSimulation } from '../core/simulation';
import { SFX_FILES, type BgmTrackId, type SfxId } from '../data/audioManifest';
import { AudioAmbient } from './audioAmbient';
import { AudioBgm } from './audioBgm';

export interface SfxPlayOpts {
  vol?: number;
  rate?: number;
  jitter?: number;
  pan?: number;
  reverb?: number;
}

function buildSkyImpulse(ctx: AudioContext, duration = 0.65): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.8) * (1 - Math.exp(-i / (ctx.sampleRate * 0.008)));
      const w = Math.random() * 2 - 1;
      lp += 0.28 * (w - lp);
      d[i] = lp * env * 0.9;
    }
  }
  return buf;
}

/**
 * Studio Web Audio Engine for Foxwing Alliance:
 * - Master DynamicsCompressor + open-sky stereo Convolver reverb bus
 * - Dedicated SFX, Ambient (Engine/Weather), and BGM volume buses
 * - Pre-rendered layered dieselpunk MP3 sample bank with pitch variation & stereo panning
 * - Reactive engine & weather ambience + ready-to-use BGM crossfader
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private readonly buffers = new Map<SfxId, AudioBuffer>();
  private loadingStarted = false;
  private enabled = true;
  private sfxVol = 0.85;
  private ambientVol = 0.65;
  private bgmVol = 0.6;
  private readonly ambient = new AudioAmbient();
  private readonly bgm = new AudioBgm();
  private readonly lastCat = new Map<string, number>();
  private unlockBound = false;

  constructor() {
    this.bindUnlockOnce();
  }

  private bindUnlockOnce(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.enabled) this.ensureContext();
      this.bgm.unlock();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private ensureContext(): void {
    if (!this.ctx) {
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctx();
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 6;
        comp.attack.value = 0.004; comp.release.value = 0.14;

        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.82 : 0;
        comp.connect(this.master);
        this.master.connect(this.ctx.destination);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = this.sfxVol;
        this.sfxBus.connect(comp);

        this.ambientBus = this.ctx.createGain();
        this.ambientBus.gain.value = this.ambientVol;
        this.ambientBus.connect(comp);

        const conv = this.ctx.createConvolver();
        conv.buffer = buildSkyImpulse(this.ctx, 0.65);
        this.reverbSend = this.ctx.createGain();
        this.reverbSend.gain.value = 0.34;
        this.reverbSend.connect(conv);
        conv.connect(comp);

        this.ambient.attach(this.ctx, this.ambientBus);
        this.preloadAllSfx();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private preloadAllSfx(): void {
    if (this.loadingStarted || !this.ctx) return;
    this.loadingStarted = true;
    const ctx = this.ctx;
    const entries = Object.entries(SFX_FILES) as Array<[SfxId, string]>;
    for (const [id, url] of entries) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
        .then((buf) => { if (buf) this.buffers.set(id, buf); })
        .catch(() => {});
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.bgm.setEnabled(on);
    if (on) this.ensureContext();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.82 : 0, this.ctx.currentTime, 0.06);
    }
  }

  setVolumes(vols: { sfx: number; ambient: number; bgm: number }): void {
    this.sfxVol = Math.max(0, Math.min(1, vols.sfx));
    this.ambientVol = Math.max(0, Math.min(1, vols.ambient));
    this.bgmVol = Math.max(0, Math.min(1, vols.bgm));
    this.bgm.setVolume(this.bgmVol);
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.sfxBus?.gain.setTargetAtTime(this.sfxVol, now, 0.04);
      this.ambientBus?.gain.setTargetAtTime(this.ambientVol, now, 0.06);
    }
  }

  private allow(cat: string, minMs: number): boolean {
    const now = performance.now();
    if (now - (this.lastCat.get(cat) ?? 0) < minMs) return false;
    this.lastCat.set(cat, now);
    return true;
  }

  playSfx(id: SfxId, opts: SfxPlayOpts = {}): void {
    if (!this.enabled) return;
    if (!this.ctx) this.ensureContext();
    const ctx = this.ctx;
    const buf = this.buffers.get(id);
    if (!ctx || !this.sfxBus || !buf || ctx.state !== 'running') return;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const jit = opts.jitter ?? 0.06;
    const rate = (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * jit);
    src.playbackRate.value = Math.max(0.4, Math.min(2.2, rate));

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.4, opts.vol ?? 0.7));
    src.connect(gain);

    if (typeof ctx.createStereoPanner === 'function' && opts.pan) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, opts.pan));
      gain.connect(panner);
      panner.connect(this.sfxBus);
      if (this.reverbSend && opts.reverb) {
        const send = ctx.createGain();
        send.gain.value = opts.reverb;
        panner.connect(send);
        send.connect(this.reverbSend);
      }
    } else {
      gain.connect(this.sfxBus);
      if (this.reverbSend && opts.reverb) {
        const send = ctx.createGain();
        send.gain.value = opts.reverb;
        gain.connect(send);
        send.connect(this.reverbSend);
      }
    }
    src.start(ctx.currentTime);
  }

  playUi(kind: 'click' | 'forge' | 'buy' | 'equip'): void {
    if (kind === 'forge') this.playSfx('forge', { vol: 0.72, jitter: 0.05, reverb: 0.25 });
    else if (kind === 'buy') this.playSfx('armor_hit', { vol: 0.58, rate: 1.38, jitter: 0.04, reverb: 0.14 });
    else if (kind === 'equip') this.playSfx('mine', { vol: 0.62, rate: 1.15, jitter: 0.03, reverb: 0.12 });
    else this.playSfx('ui_click', { vol: 0.55, jitter: 0.04 });
  }

  playTest(): void {
    this.ensureContext();
    this.playSfx('cannon', { vol: 0.78, jitter: 0.03, reverb: 0.28 });
    setTimeout(() => this.playSfx('forge', { vol: 0.62, jitter: 0.02, reverb: 0.2 }), 260);
  }

  setMenuContext(): void {
    this.ambient.update(null, false);
    this.bgm.setTrack('menu');
  }

  updateContinuous(sim: GameSimulation | null, paused: boolean): void {
    this.ambient.update(sim, this.enabled && !paused);
    if (!sim) { this.bgm.setTrack('menu'); return; }
    let track: BgmTrackId = 'flight';
    const inRaid = sim.mining.mission?.kind === 'raid' || sim.ascension.active;
    if (inRaid) track = 'boss';
    else {
      for (const e of sim.enemyPool.items) {
        if (e.active && !e.defeated && (e.kind === 'mining_mothership' || e.kind === 'hive_carrier' || e.kind === 'leviathan' || e.kind === 'colossus' || e.kind === 'starfish' || e.kind === 'crab')) {
          if (Math.hypot(e.x - sim.player.x, e.y - sim.player.y) < 1200) { track = 'boss'; break; }
        }
      }
    }
    this.bgm.setTrack(track);
  }

  handleEvents(events: SimEvent[]): void {
    while (events.length > 0) {
      const ev = events.shift()!;
      if (!this.enabled) continue;
      const pan = () => (Math.random() - 0.5) * 0.45;
      switch (ev.type) {
        case 'shoot':
          if (!this.allow('shoot', 58)) continue;
          if (ev.weapon === 'cannon') this.playSfx('cannon', { vol: 0.62, jitter: 0.06, reverb: 0.18 });
          else if (ev.weapon === 'tesla') this.playSfx('tesla', { vol: 0.48, jitter: 0.09, reverb: 0.12 });
          else if (ev.weapon === 'missile') this.playSfx('missile', { vol: 0.46, jitter: 0.08, reverb: 0.12 });
          else if (ev.weapon === 'gatling') this.playSfx('gatling', { vol: 0.36, jitter: 0.09 });
          else if (ev.weapon === 'flamer') this.playSfx('flamer', { vol: 0.42, jitter: 0.1 });
          else if (ev.weapon === 'mine') this.playSfx('mine', { vol: 0.52, jitter: 0.05 });
          else this.playSfx('mg', { vol: 0.38, jitter: 0.08 });
          break;
        case 'armor_hit': if (this.allow('hit', 65)) this.playSfx('armor_hit', { vol: 0.34, jitter: 0.12, pan: pan() }); break;
        case 'turret_lock': this.playSfx('ui_click', { vol: 0.6, rate: 1.45, jitter: 0.02 }); break;
        case 'cannon_boom': if (this.allow('cboom', 90)) this.playSfx('cannon', { vol: 0.85, rate: 0.78, jitter: 0.06, pan: pan(), reverb: 0.3 }); break;
        case 'dash_charge': this.playSfx('hive_shield', { vol: 0.6, rate: 0.9, jitter: 0.04, reverb: 0.18 }); break;
        case 'dash_launch': this.playSfx('dash', { vol: 0.78, rate: 0.85, jitter: 0.06, reverb: 0.22 }); break;
        case 'hook_windup': this.playSfx('hook', { vol: 0.55, rate: 1.25 }); break;
        case 'hook_launch': this.playSfx('hook', { vol: 0.72, jitter: 0.05, pan: pan(), reverb: 0.16 }); break;
        case 'hook_latch': this.playSfx('crunch', { vol: 0.65, rate: 1.32 }); break;
        case 'crunch_impact': this.playSfx('crunch', { vol: 0.9, jitter: 0.05, reverb: 0.28 }); break;
        case 'centipede_hiss': this.playSfx('venom', { vol: 0.62, rate: 1.15, pan: pan() }); break;
        case 'venom_splash': case 'bee_sting': this.playSfx('venom', { vol: 0.68, jitter: 0.08, pan: pan() }); break;
        case 'drone_arm': this.playSfx('ui_click', { vol: 0.52, rate: 1.35 }); break;
        case 'drone_launch': this.playSfx('missile', { vol: 0.62, rate: 1.12, pan: pan() }); break;
        case 'kamikaze_boom': this.playSfx('kamikaze', { vol: 0.86, jitter: 0.06, pan: pan(), reverb: 0.32 }); break;
        case 'bomb_drop': this.playSfx('bomb_drop', { vol: 0.56, jitter: 0.04 }); break;
        case 'aa_fire': if (this.allow('aa', 90)) this.playSfx('aa_fire', { vol: 0.64, jitter: 0.07, pan: pan(), reverb: 0.24 }); break;
        case 'aa_flyby': this.playSfx('aa_flyby', { vol: 0.62, jitter: 0.06, pan: (Math.random() - 0.5) * 0.8 }); break;
        case 'boom':
          if (!this.allow('boom', 75)) continue;
          this.playSfx(ev.ground ? 'boom_ground' : 'boom_air', { vol: Math.min(1, 0.55 + ev.scale * 0.25), rate: ev.scale > 1.3 ? 0.82 : 1, jitter: 0.08, pan: pan(), reverb: 0.32 });
          break;
        case 'hit_player': this.playSfx(ev.shield ? 'hit_shield' : 'hit_hull', { vol: 0.78, jitter: 0.06, reverb: 0.14 }); break;
        case 'dash': this.playSfx('dash', { vol: 0.62, jitter: 0.05 }); break;
        case 'special': this.playSfx('skill_buff', { vol: 0.82, rate: 1.05, reverb: 0.34 }); break;
        case 'skill_fx':
          if (ev.fx === 'mobility') this.playSfx('dash', { vol: 0.68, rate: 1.12 });
          else if (ev.fx === 'emp') this.playSfx('skill_emp', { vol: 0.8, reverb: 0.28 });
          else if (ev.fx === 'defense' || ev.fx === 'buff' || ev.fx === 'heal') this.playSfx('skill_buff', { vol: 0.64, rate: ev.fx === 'heal' ? 1.18 : 1 });
          else if (ev.fx === 'tactical') this.playSfx('ui_click', { vol: 0.58, rate: 1.15 });
          else this.playSfx('cannon', { vol: 0.68, rate: 0.92, reverb: 0.22 });
          break;
        case 'weather_thunder': this.playSfx('thunder', { vol: 0.88, jitter: 0.08, reverb: 0.44 }); break;
        case 'weather_lightning_warn': this.playSfx('tesla', { vol: 0.42, rate: 1.35, jitter: 0.05 }); break;
        case 'weather_solar_warn': this.playSfx('hive_shield', { vol: 0.38, rate: 1.45 }); break;
        case 'weather_solar_fire': this.playSfx('solar_beam', { vol: 0.78, jitter: 0.06, reverb: 0.3 }); break;
        case 'weather_geiger': if (this.allow('geiger', 180)) this.playSfx('ui_click', { vol: 0.28, rate: 1.7, jitter: 0.14 }); break;
        case 'weather_rad_hit': this.playSfx('venom', { vol: 0.66, rate: 0.82 }); break;
        case 'boss_roar': this.playSfx('boss_roar', { vol: 0.88, jitter: 0.04, reverb: 0.4 }); break;
        case 'boss_beam': this.playSfx('boss_beam', { vol: 0.78, jitter: 0.05, reverb: 0.28 }); break;
        case 'boss_mortar': this.playSfx('cannon', { vol: 0.76, rate: 0.72, jitter: 0.06, reverb: 0.32 }); break;
        case 'boss_shield': if (this.allow('bsh', 90)) this.playSfx('hit_shield', { vol: 0.42, rate: 1.35 }); break;
        case 'hive_shield_up': this.playSfx('hive_shield', { vol: 0.76, reverb: 0.28 }); break;
        case 'hive_shield_break': this.playSfx('skill_emp', { vol: 0.84, rate: 0.86, reverb: 0.34 }); break;
        case 'level_up': this.playSfx('level_up', { vol: 0.88, reverb: 0.36 }); break;
        case 'weld': this.playSfx('weld', { vol: 0.8, jitter: 0.06, reverb: 0.18 }); break;
        case 'ui': this.playUi(ev.kind); break;
      }
    }
  }
}
