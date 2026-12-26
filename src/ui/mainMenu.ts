import { t } from '../i18n';
import { HEROES, HeroId, getHeroDef } from '../data/heroes';
import { MAX_SAVE_SLOTS, SaveSlotData } from '../storage/saveDb';

export interface MainMenuCallbacks {
  onNewGame(slot: number, heroId: HeroId): void;
  onLoadGame(data: SaveSlotData): void;
  onDeleteSave(slot: number): Promise<void>;
  onOpenSettings(): void;
}

declare const __APP_VERSION__: string;

export class MainMenu {
  readonly el = document.createElement('div');
  private view: 'home' | 'new' | 'saves' = 'home';
  private selectedHero: HeroId = 'fox';
  private selectedSlot = 0;
  private notice = '';
  private saves: (SaveSlotData | null)[] = Array(MAX_SAVE_SLOTS).fill(null);

  constructor(private readonly cb: MainMenuCallbacks) {
    this.el.className = 'fw-screen';
    this.render();
  }

  setSaves(saves: (SaveSlotData | null)[]): void {
    this.saves = saves;
    const firstEmpty = saves.findIndex((s) => s === null);
    if (firstEmpty >= 0) this.selectedSlot = firstEmpty;
    this.render();
  }

  refresh(): void {
    this.render();
  }

  private fmtTime(sec: number): string {
    const m = Math.floor(sec / 60);
    return `${m}m ${Math.floor(sec % 60)}s`;
  }

  private render(): void {
    this.el.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-menu-card';

    const title = document.createElement('h1');
    title.className = 'fw-title';
    title.textContent = t('app.title');
    const sub = document.createElement('p');
    sub.className = 'fw-subtitle';
    sub.textContent = t('app.subtitle');
    card.append(title, sub);

    if (this.view === 'home') {
      const strip = document.createElement('div');
      strip.className = 'fw-hero-strip';
      for (const h of HEROES) {
        const box = document.createElement('div');
        box.className = 'fw-hero-card';
        box.innerHTML = `<img src="${h.portrait}" alt="${t(h.nameKey)}" /><span class="fw-hero-name">${t(h.nameKey)}</span><span class="fw-hero-role">${t(h.roleKey)}</span>`;
        strip.appendChild(box);
      }
      card.appendChild(strip);

      const acts = document.createElement('div');
      acts.className = 'fw-menu-actions';
      const mk = (label: string, cls: string, onClick: () => void) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = `fw-btn ${cls}`; b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
      };
      acts.append(
        mk(t('menu.new_game'), 'primary', () => { this.view = 'new'; this.notice = ''; this.render(); }),
        mk(t('menu.saved_games'), '', () => { this.view = 'saves'; this.notice = ''; this.render(); }),
        mk(t('menu.online'), '', () => { this.notice = t('menu.online_soon'); this.render(); }),
        mk(t('menu.settings'), '', () => this.cb.onOpenSettings())
      );
      card.appendChild(acts);
      if (this.notice) {
        const n = document.createElement('div');
        n.className = 'fw-subtitle';
        n.style.color = '#ffd478';
        n.textContent = this.notice;
        card.appendChild(n);
      }
    } else if (this.view === 'new') {
      const hLbl = document.createElement('div');
      hLbl.className = 'fw-subtitle'; hLbl.textContent = t('menu.choose_hero');
      const strip = document.createElement('div');
      strip.className = 'fw-hero-strip';
      for (const h of HEROES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `fw-hero-card ${this.selectedHero === h.id ? 'selected' : ''}`;
        btn.innerHTML = `<img src="${h.portrait}" alt="" /><span class="fw-hero-name">${t(h.nameKey)}</span><span class="fw-hero-role">${t(h.roleKey)}</span>`;
        btn.addEventListener('click', () => { this.selectedHero = h.id; this.render(); });
        strip.appendChild(btn);
      }
      const sLbl = document.createElement('div');
      sLbl.className = 'fw-subtitle'; sLbl.textContent = t('menu.choose_slot');
      const slotRow = document.createElement('div');
      slotRow.className = 'fw-menu-actions';
      for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = `fw-btn small ${this.selectedSlot === i ? 'primary' : ''}`;
        sb.textContent = `${t('menu.slot_label', { n: i + 1 })}${this.saves[i] ? ' *' : ''}`;
        sb.addEventListener('click', () => { this.selectedSlot = i; this.render(); });
        slotRow.appendChild(sb);
      }
      const footer = document.createElement('div');
      footer.className = 'fw-menu-actions';
      const back = document.createElement('button');
      back.type = 'button'; back.className = 'fw-btn'; back.textContent = t('menu.back');
      back.addEventListener('click', () => { this.view = 'home'; this.render(); });
      const go = document.createElement('button');
      go.type = 'button'; go.className = 'fw-btn primary'; go.textContent = t('menu.start_flight');
      go.addEventListener('click', () => this.cb.onNewGame(this.selectedSlot, this.selectedHero));
      footer.append(back, go);
      card.append(hLbl, strip, sLbl, slotRow, footer);
    } else {
      const list = document.createElement('div');
      list.className = 'fw-slot-list';
      for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
        const s = this.saves[i];
        const row = document.createElement('div');
        row.className = 'fw-slot-row';
        if (s) {
          const hero = getHeroDef(s.heroId);
          row.innerHTML = `<div class="fw-slot-meta"><img src="${hero.portrait}" alt="" /><div><strong>${t('menu.slot_label', { n: i + 1 })}</strong><div class="fw-subtitle" style="margin:0">${t('menu.slot_info', { hero: t(hero.nameKey), lvl: s.pilotLevel, time: this.fmtTime(s.playTimeSec) })}</div></div></div>`;
          const btns = document.createElement('div');
          btns.style.display = 'flex'; btns.style.gap = '6px';
          const load = document.createElement('button');
          load.type = 'button'; load.className = 'fw-btn small primary'; load.textContent = t('menu.load');
          load.addEventListener('click', () => this.cb.onLoadGame(s));
          const del = document.createElement('button');
          del.type = 'button'; del.className = 'fw-btn small'; del.textContent = t('menu.delete');
          del.addEventListener('click', async () => { await this.cb.onDeleteSave(i); });
          btns.append(load, del);
          row.appendChild(btns);
        } else {
          row.innerHTML = `<span class="fw-subtitle" style="margin:0">${t('menu.slot_label', { n: i + 1 })} — ${t('menu.empty_slot')}</span>`;
        }
        list.appendChild(row);
      }
      const back = document.createElement('button');
      back.type = 'button'; back.className = 'fw-btn'; back.textContent = t('menu.back');
      back.addEventListener('click', () => { this.view = 'home'; this.render(); });
      card.append(list, back);
    }

    const ver = document.createElement('div');
    ver.className = 'fw-version';
    ver.textContent = `v${__APP_VERSION__}`;
    card.appendChild(ver);
    this.el.appendChild(card);
  }
}
