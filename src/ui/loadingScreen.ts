import { t } from '../i18n';

export class LoadingScreen {
  readonly el = document.createElement('div');
  private readonly fill = document.createElement('div');
  private readonly sub = document.createElement('div');

  constructor() {
    this.el.className = 'fw-screen';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-menu-card';
    const title = document.createElement('h2');
    title.className = 'fw-title';
    title.textContent = t('loading.title');
    this.sub.className = 'fw-subtitle';
    this.sub.textContent = t('loading.sub', { pct: 0 });
    const outer = document.createElement('div');
    outer.className = 'fw-progress-outer';
    this.fill.className = 'fw-progress-fill';
    outer.appendChild(this.fill);
    card.append(title, this.sub, outer);
    this.el.appendChild(card);
  }

  setProgress(pct: number): void {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    this.fill.style.width = `${p}%`;
    this.sub.textContent = p >= 100 ? t('loading.ready') : t('loading.sub', { pct: p });
  }
}
