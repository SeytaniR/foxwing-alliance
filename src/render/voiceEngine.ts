import type { HeroDef } from '../data/heroes';
import type { LocaleId } from '../i18n';

const FEMALE_HINTS = ['luciana', 'francisca', 'vitoria', 'vitória', 'maria', 'ana', 'camila', 'fernanda', 'google português', 'samantha', 'victoria', 'zira', 'aria'];
const MALE_HINTS = ['daniel', 'antonio', 'antônio', 'ricardo', 'felipe', 'marcos', 'lucas', 'joao', 'joão', 'david', 'mark', 'guy'];

/**
 * Web Speech API pilot voice synthesizer (zero external MP3 bloat).
 * Plays each hero's localized spoken callout with custom pitch/rate tuning.
 */
export class VoiceEngine {
  private voices: SpeechSynthesisVoice[] = [];
  private bound = false;

  private ensureVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    if (!this.bound) {
      this.bound = true;
      synth.addEventListener('voiceschanged', () => { this.voices = synth.getVoices(); });
    }
    if (this.voices.length === 0) this.voices = synth.getVoices();
  }

  private pickVoice(locale: LocaleId, gender: 'female' | 'male'): SpeechSynthesisVoice | null {
    this.ensureVoices();
    const pref = locale.toLowerCase();
    const langPrefix = pref.split('-')[0];
    const pool = this.voices.filter((v) => v.lang.toLowerCase().replace('_', '-') === pref);
    const broad = pool.length > 0 ? pool : this.voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (broad.length === 0) return null;

    const hints = gender === 'male' ? MALE_HINTS : FEMALE_HINTS;
    const gendered = broad.find((v) => hints.some((h) => v.name.toLowerCase().includes(h)));
    return gendered ?? broad[0];
  }

  stop(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    }
  }

  speakHeroLine(hero: HeroDef, text: string, locale: LocaleId, enabled: boolean, onRadioCue?: () => void): void {
    this.stop();
    if (!enabled) return;
    onRadioCue?.();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const utt = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice(locale, hero.voiceGender);
      if (voice) utt.voice = voice;
      utt.lang = locale;
      utt.pitch = hero.voicePitch;
      utt.rate = hero.voiceRate;
      utt.volume = 0.92;
      window.speechSynthesis.speak(utt);
    } catch { /* ignore unsupported browsers */ }
  }
}
