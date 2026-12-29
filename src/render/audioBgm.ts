import { BGM_FILES, type BgmTrackId } from '../data/audioManifest';

/**
 * Crossfading BGM player for future user-supplied MP3 tracks (`menu`, `flight`, `boss`).
 * Reads URLs from `BGM_FILES`; silently does nothing when a track slot is empty (zero 404s).
 */
export class AudioBgm {
  private currentId: BgmTrackId | null = null;
  private currentEl: HTMLAudioElement | null = null;
  private fadingEl: HTMLAudioElement | null = null;
  private fadeTimer = 0;
  private volume = 0.6;
  private enabled = true;
  private fadeRaf: number | null = null;
  private readonly fadeDur = 1.4;
  private lastTick = 0;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.currentEl?.pause();
      this.fadingEl?.pause();
    } else if (this.currentEl) {
      this.currentEl.volume = this.volume * 0.6;
      this.currentEl.play().catch(() => {});
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.currentEl && !this.fadeRaf) {
      this.currentEl.volume = this.enabled ? this.volume * 0.6 : 0;
    }
  }

  unlock(): void {
    if (this.enabled && this.currentEl && this.currentEl.paused) {
      this.currentEl.play().catch(() => {});
    }
  }

  setTrack(id: BgmTrackId | null): void {
    if (id === this.currentId) return;
    this.currentId = id;
    const url = id ? BGM_FILES[id] : undefined;
    if (!url) {
      // No music file registered yet for this slot — fade out gracefully with zero network requests.
      if (this.currentEl) {
        this.fadingEl = this.currentEl;
        this.currentEl = null;
        this.startFade();
      }
      return;
    }

    if (this.fadingEl) {
      this.fadingEl.pause();
      this.fadingEl = null;
    }
    this.fadingEl = this.currentEl;

    const el = new Audio(url);
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    this.currentEl = el;
    if (this.enabled) {
      el.play().catch(() => {});
    }
    this.startFade();
  }

  private startFade(): void {
    this.fadeTimer = 0;
    this.lastTick = performance.now();
    if (this.fadeRaf !== null) cancelAnimationFrame(this.fadeRaf);
    this.fadeRaf = requestAnimationFrame(this.tickFade);
  }

  private tickFade = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    this.fadeTimer += dt;
    const u = Math.min(1, this.fadeTimer / this.fadeDur);
    const target = this.enabled ? this.volume * 0.6 : 0;

    if (this.currentEl) this.currentEl.volume = target * u;
    if (this.fadingEl) this.fadingEl.volume = Math.max(0, target * (1 - u));

    if (u >= 1) {
      if (this.fadingEl) {
        this.fadingEl.pause();
        this.fadingEl = null;
      }
      this.fadeRaf = null;
      return;
    }
    this.fadeRaf = requestAnimationFrame(this.tickFade);
  };
}
