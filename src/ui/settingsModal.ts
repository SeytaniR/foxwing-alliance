import { t, LocaleId } from '../i18n';
import type { GameSettings, KeyBinds } from '../storage/saveDb';

export class SettingsModal {
  readonly el = document.createElement('div');
  private listeningKey: keyof KeyBinds | null = null;

  constructor(
    private readonly settings: GameSettings,
    private readonly onUpdate: (s: GameSettings) => void,
    private readonly onOpenEditor: () => void,
    private readonly onClose: () => void,
    private readonly onTestAudio?: () => void
  ) {
    this.el.className = 'fw-modal-bg';
    this.render();
  }

  private render(): void {
    this.el.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal';
    card.style.maxWidth = '460px';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div class="fw-modal-title">${t('settings.title')}</div>`;
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'fw-btn small'; close.textContent = t('settings.close');
    close.addEventListener('click', () => { this.cleanupListen(); this.onClose(); });
    head.appendChild(close);
    card.appendChild(head);

    // Language row
    const langRow = document.createElement('div');
    langRow.style.display = 'flex'; langRow.style.justifyContent = 'space-between'; langRow.style.alignItems = 'center';
    langRow.innerHTML = `<span>${t('settings.language')}</span>`;
    const langBtns = document.createElement('div');
    langBtns.style.display = 'flex'; langBtns.style.gap = '6px';
    (['pt-BR', 'en-US'] as LocaleId[]).forEach((loc) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fw-btn small ${this.settings.locale === loc ? 'primary' : ''}`;
      b.textContent = loc === 'pt-BR' ? 'PT-BR' : 'EN';
      b.addEventListener('click', () => {
        this.settings.locale = loc;
        this.onUpdate(this.settings);
        this.render();
      });
      langBtns.appendChild(b);
    });
    langRow.appendChild(langBtns);
    card.appendChild(langRow);

    // Audio toggle + Test button
    const audRow = document.createElement('div');
    audRow.style.display = 'flex'; audRow.style.justifyContent = 'space-between'; audRow.style.alignItems = 'center'; audRow.style.gap = '6px';
    audRow.innerHTML = `<span>${t('settings.audio')}</span>`;
    const audBtns = document.createElement('div');
    audBtns.style.display = 'flex'; audBtns.style.gap = '6px';
    const audBtn = document.createElement('button');
    audBtn.type = 'button';
    audBtn.className = `fw-btn small ${this.settings.audioOn ? 'primary' : ''}`;
    audBtn.textContent = this.settings.audioOn ? t('settings.audio_on') : t('settings.audio_off');
    audBtn.addEventListener('click', () => {
      this.settings.audioOn = !this.settings.audioOn;
      this.onUpdate(this.settings);
      this.render();
    });
    audBtns.appendChild(audBtn);
    if (this.onTestAudio) {
      const testBtn = document.createElement('button');
      testBtn.type = 'button'; testBtn.className = 'fw-btn small';
      testBtn.textContent = t('settings.test_audio');
      testBtn.addEventListener('click', () => this.onTestAudio?.());
      audBtns.appendChild(testBtn);
    }
    audRow.appendChild(audBtns);
    card.appendChild(audRow);

    // Volume sliders (SFX, Engine/Weather, BGM)
    const sliders: Array<{ key: 'sfxVolume' | 'ambientVolume' | 'bgmVolume'; label: string }> = [
      { key: 'sfxVolume', label: t('settings.vol_sfx') },
      { key: 'ambientVolume', label: t('settings.vol_ambient') },
      { key: 'bgmVolume', label: t('settings.vol_bgm') }
    ];
    for (const s of sliders) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;';
      const lbl = document.createElement('span');
      lbl.textContent = s.label;
      const right = document.createElement('div');
      right.style.cssText = 'display:flex;align-items:center;gap:8px;';
      const val = document.createElement('span');
      val.style.cssText = 'min-width:34px;text-align:right;font-variant-numeric:tabular-nums;color:#ffd978;';
      const cur = Math.round((this.settings[s.key] ?? 0.7) * 100);
      val.textContent = `${cur}%`;
      const input = document.createElement('input');
      input.type = 'range'; input.min = '0'; input.max = '100'; input.step = '5';
      input.value = String(cur);
      input.style.cssText = 'width:116px;accent-color:#f4be55;';
      input.addEventListener('input', () => {
        const pct = Number(input.value);
        val.textContent = `${pct}%`;
        this.settings[s.key] = pct / 100;
        this.onUpdate(this.settings);
      });
      right.append(input, val);
      row.append(lbl, right);
      card.appendChild(row);
    }

    // Edit on-screen controls button
    const edBtn = document.createElement('button');
    edBtn.type = 'button'; edBtn.className = 'fw-btn'; edBtn.textContent = t('settings.edit_controls');
    edBtn.addEventListener('click', () => { this.cleanupListen(); this.onOpenEditor(); });
    card.appendChild(edBtn);

    // PC Keybinds remapping
    const kbTitle = document.createElement('div');
    kbTitle.className = 'fw-subtitle'; kbTitle.style.margin = '4px 0 0'; kbTitle.textContent = t('settings.keybinds');
    card.appendChild(kbTitle);
    const actions: Array<{ k: keyof KeyBinds; lbl: string }> = [
      { k: 'boost', lbl: t('hud.boost') },
      { k: 'dash', lbl: t('hud.dash') },
      { k: 'special', lbl: t('hud.special') },
      { k: 'skill1', lbl: t('hud.skill1') },
      { k: 'skill2', lbl: t('hud.skill2') }
    ];
    for (const a of actions) {
      const row = document.createElement('div');
      row.style.display = 'flex'; row.style.justifyContent = 'space-between'; row.style.alignItems = 'center';
      row.innerHTML = `<span style="font-size:12px">${a.lbl}</span>`;
      const b = document.createElement('button');
      b.type = 'button'; b.className = `fw-btn small ${this.listeningKey === a.k ? 'primary' : ''}`;
      b.textContent = this.listeningKey === a.k ? t('settings.press_key') : this.settings.keybinds[a.k].replace('Key', '').replace('Left', '');
      b.addEventListener('click', () => {
        this.listeningKey = a.k;
        window.addEventListener('keydown', this.onCaptureKey, { once: true });
        this.render();
      });
      row.appendChild(b);
      card.appendChild(row);
    }

    this.el.appendChild(card);
  }

  private onCaptureKey = (e: KeyboardEvent): void => {
    e.preventDefault();
    if (!this.listeningKey) return;
    this.settings.keybinds[this.listeningKey] = e.code;
    this.listeningKey = null;
    this.onUpdate(this.settings);
    this.render();
  };

  private cleanupListen(): void {
    window.removeEventListener('keydown', this.onCaptureKey);
    this.listeningKey = null;
  }
}
