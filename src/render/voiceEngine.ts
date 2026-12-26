import type { HeroDef } from '../data/heroes';
import type { LocaleId } from '../i18n';

/**
 * Plays unique pre-rendered neural voice lines per pilot (pt-BR & en-US MP3s)
 * with subtle cockpit radio cue, falling back gracefully to Web Speech API only if audio fails.
 */
export class VoiceEngine {
  private readonly cache = new Map<string, HTMLAudioElement>();
  private activeAudio: HTMLAudioElement | null = null;
  private playSeq = 0;

  stop(): void {
    this.playSeq++;
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch { /* noop */ }
      this.activeAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    }
  }

  private getAudio(url: string): HTMLAudioElement {
    const existing = this.cache.get(url);
    if (existing) return existing;
    const el = new Audio(url);
    el.preload = 'auto';
    el.volume = 0.96;
    this.cache.set(url, el);
    return el;
  }

  private fallbackSpeak(hero: HeroDef, text: string, locale: LocaleId): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = locale;
      utt.pitch = hero.voicePitch;
      utt.rate = hero.voiceRate;
      utt.volume = 0.9;
      window.speechSynthesis.speak(utt);
    } catch { /* noop */ }
  }

  speakHeroLine(hero: HeroDef, text: string, locale: LocaleId, enabled: boolean, onRadioCue?: () => void): void {
    this.stop();
    if (!enabled) return;
    const seq = this.playSeq;
    onRadioCue?.();

    const url = `assets/audio/voices/${locale}/${hero.id}.mp3`;
    const audio = this.getAudio(url);
    this.activeAudio = audio;
    audio.currentTime = 0;

    setTimeout(() => {
      if (this.playSeq !== seq) return;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (this.playSeq === seq) this.fallbackSpeak(hero, text, locale);
        });
      }
    }, 55);
  }
}
