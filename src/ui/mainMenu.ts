import { t } from '../i18n';
import { HEROES, HERO_SPECIES, HeroDef, HeroId, HeroSpecies, getHeroDef, getHeroesBySpecies } from '../data/heroes';
import { getHeroSkills } from '../data/skills';
import { SaveSlotData } from '../storage/saveDb';
import { createMenuBanner } from './menuBanner';

export interface MainMenuCallbacks {
  onProceedToHangar(heroId: HeroId): void;
  onLoadGame(data: SaveSlotData): void;
  onDeleteSave(slot: number): Promise<void>;
  onOpenSettings(): void;
}

declare const __APP_VERSION__: string;

export class MainMenu {
  readonly el = document.createElement('div');
  private view: 'home' | 'pilot' | 'saves' = 'home';
  private selectedHero: HeroId = 'fox';
  private selectedSpecies: HeroSpecies = 'fox';
  private notice = '';
  private saves: (SaveSlotData | null)[] = [];
  private bannerEl = createMenuBanner();

  constructor(private readonly cb: MainMenuCallbacks) {
    this.el.className = 'fw-screen fw-menu-screen';
    this.render();
  }

  setSaves(saves: (SaveSlotData | null)[]): void {
    this.saves = saves;
    if (this.view === 'saves') this.render();
  }

  openPilotView(heroId?: HeroId): void {
    if (heroId) {
      this.selectedHero = heroId;
      this.selectedSpecies = getHeroDef(heroId).species;
    }
    this.view = 'pilot';
    this.notice = '';
    this.render();
  }

  refresh(): void {
    this.render();
  }

  private fmtTime(sec: number): string {
    const m = Math.floor(sec / 60);
    return `${m}m ${Math.floor(sec % 60)}s`;
  }

  private bonusChips(hero: HeroDef): string {
    const chips: string[] = [];
    if (hero.bonusSpeed !== 0) chips.push(`${hero.bonusSpeed > 0 ? '+' : ''}${Math.round(hero.bonusSpeed * 0.62)} ${t('stat.speed')}`);
    if (hero.bonusHp !== 0) chips.push(`+${hero.bonusHp} HP`);
    if (hero.bonusFireRate > 0) chips.push(`+${Math.round(hero.bonusFireRate * 100)}% CAD`);
    if (hero.bonusDmg > 1) chips.push(`+${Math.round((hero.bonusDmg - 1) * 100)}% ${t('stat.firepower')}`);
    return chips.map((c) => `<span class="fw-bonus-pill">${c}</span>`).join('');
  }

  private cycleHero(delta: number): void {
    const idx = HEROES.findIndex((h) => h.id === this.selectedHero);
    const next = HEROES[(idx + delta + HEROES.length) % HEROES.length];
    this.selectedHero = next.id;
    this.selectedSpecies = next.species;
    this.render();
  }

  private renderHome(): void {
    const wrap = document.createElement('div');
    wrap.className = 'fw-home-stage';

    const emblem = document.createElement('div');
    emblem.className = 'fw-emblem';
    emblem.innerHTML = `<div class="fw-emblem-crest">✦</div>
      <h1 class="fw-title fw-title-hero">${t('app.title')}</h1>
      <p class="fw-subtitle fw-subtitle-hero">${t('app.subtitle')}</p>`;

    const dock = document.createElement('div');
    dock.className = 'fw-home-dock';
    const mk = (label: string, cls: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `fw-btn ${cls}`; b.textContent = label;
      b.addEventListener('click', onClick);
      return b;
    };
    dock.append(
      mk(t('menu.new_game'), 'primary fw-cta-main', () => {
        this.view = 'pilot'; this.notice = ''; this.render();
      }),
      mk(t('menu.saved_games'), '', () => { this.view = 'saves'; this.notice = ''; this.render(); }),
      mk(t('menu.online'), '', () => { this.notice = t('menu.online_soon'); this.render(); }),
      mk(t('menu.settings'), '', () => this.cb.onOpenSettings())
    );
    wrap.append(emblem, dock);

    if (this.notice) {
      const n = document.createElement('div');
      n.className = 'fw-notice-pill';
      n.textContent = this.notice;
      wrap.appendChild(n);
    }

    const ver = document.createElement('div');
    ver.className = 'fw-ver-corner';
    ver.textContent = `v${__APP_VERSION__}`;
    this.el.append(wrap, ver);
  }

  private renderPilotSelect(): void {
    const hero = getHeroDef(this.selectedHero);
    this.selectedSpecies = hero.species;
    const globalIdx = HEROES.findIndex((h) => h.id === hero.id) + 1;

    const card = document.createElement('div');
    card.className = 'fw-panel fw-pilot-modal';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div><div class="fw-modal-title">${t('menu.step_pilot')}</div><div class="fw-helper-text">${t('menu.pilot_hint')}</div></div>`;
    const backTop = document.createElement('button');
    backTop.type = 'button'; backTop.className = 'fw-btn small'; backTop.textContent = t('menu.back');
    backTop.addEventListener('click', () => { this.view = 'home'; this.render(); });
    head.appendChild(backTop);

    const speciesTabs = document.createElement('div');
    speciesTabs.className = 'fw-species-tabs';
    for (const sp of HERO_SPECIES) {
      const spHeroes = getHeroesBySpecies(sp);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fw-species-tab ${sp === this.selectedSpecies ? 'active' : ''}`;
      b.textContent = `${t(`species.${sp}`)} (${spHeroes.length})`;
      b.addEventListener('click', () => {
        if (this.selectedSpecies === sp) return;
        this.selectedSpecies = sp;
        if (getHeroDef(this.selectedHero).species !== sp) {
          this.selectedHero = spHeroes[0].id;
        }
        this.render();
      });
      speciesTabs.appendChild(b);
    }

    const tabs = document.createElement('div');
    tabs.className = 'fw-pilot-pills';
    for (const h of getHeroesBySpecies(this.selectedSpecies)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fw-pilot-pill ${h.id === this.selectedHero ? 'selected' : ''}`;
      b.style.setProperty('--accent', h.accent);
      const shortName = t(h.nameKey).replace(/^Cmd\.\s+|^Prof\.\s+/, '').split(' ')[0];
      b.innerHTML = `<div class="fw-mini-frame"><img src="${h.portrait}" alt="${t(h.nameKey)}" /></div><span>${shortName}</span>`;
      b.addEventListener('click', () => {
        this.selectedHero = h.id;
        this.render();
      });
      tabs.appendChild(b);
    }

    const [sk1, sk2] = getHeroSkills(hero.id);
    const skillCard = (label: string, sk: typeof sk1) => `<div class="fw-skill-card">
      <img class="fw-skill-icon" src="${sk.icon}" alt="${t(sk.nameKey)}" />
      <div class="fw-skill-body">
        <div class="fw-skill-head"><span class="fw-skill-key">${label}</span><span class="fw-skill-name">${t(sk.nameKey)}</span><span class="fw-skill-cd">${t(sk.tagKey)} · ${sk.cooldownSec}s</span></div>
        <div class="fw-skill-desc">${t(sk.descKey)}</div>
      </div>
    </div>`;

    const spot = document.createElement('div');
    spot.className = 'fw-pilot-spotlight';
    spot.style.setProperty('--accent', hero.accent);
    spot.innerHTML = `<div class="fw-pilot-art"><img src="${hero.portrait}" alt="${t(hero.nameKey)}" /></div>
      <div class="fw-pilot-info">
        <div class="fw-pilot-name-row">
          <h2 class="fw-pilot-name">${t(hero.nameKey)}</h2>
          <span class="fw-role-badge">${t(hero.roleKey)}</span>
        </div>
        <div class="fw-bonus-row">${this.bonusChips(hero)}</div>
        <p class="fw-pilot-lore">${t(hero.loreKey)}</p>
        <div class="fw-quote-box">
          <span class="fw-quote-text">“${t(hero.quoteKey)}”</span>
        </div>
        <div class="fw-skill-strip">${skillCard('H1', sk1)}${skillCard('H2', sk2)}</div>
      </div>`;

    const foot = document.createElement('div');
    foot.className = 'fw-modal-foot fw-pilot-nav';
    const nav = document.createElement('div');
    nav.className = 'fw-pager';
    const prev = document.createElement('button');
    prev.type = 'button'; prev.className = 'fw-btn small'; prev.textContent = '‹';
    prev.addEventListener('click', () => this.cycleHero(-1));
    const count = document.createElement('span');
    count.className = 'fw-pager-count';
    count.textContent = `${globalIdx} / ${HEROES.length}`;
    const nxt = document.createElement('button');
    nxt.type = 'button'; nxt.className = 'fw-btn small'; nxt.textContent = '›';
    nxt.addEventListener('click', () => this.cycleHero(1));
    nav.append(prev, count, nxt);

    const next = document.createElement('button');
    next.type = 'button'; next.className = 'fw-btn primary'; next.textContent = t('menu.next_hangar');
    next.addEventListener('click', () => { this.cb.onProceedToHangar(this.selectedHero); });
    foot.append(nav, next);

    card.append(head, speciesTabs, tabs, spot, foot);
    this.el.appendChild(card);
  }

  private renderSaves(): void {
    const card = document.createElement('div');
    card.className = 'fw-panel fw-pilot-modal';
    card.style.maxWidth = '540px';
    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div class="fw-modal-title">${t('menu.saved_games')}</div>`;
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'fw-btn small'; back.textContent = t('menu.back');
    back.addEventListener('click', () => { this.view = 'home'; this.render(); });
    head.appendChild(back);

    const active = this.saves.filter((s): s is SaveSlotData => s !== null).sort((a, b) => b.updatedAt - a.updatedAt);
    const list = document.createElement('div');
    list.className = 'fw-slot-list';

    if (active.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'fw-empty-msg';
      empty.textContent = t('menu.no_saves');
      list.appendChild(empty);
    } else {
      for (const s of active) {
        const hero = getHeroDef(s.heroId);
        const row = document.createElement('div');
        row.className = 'fw-slot-row';
        row.innerHTML = `<div class="fw-slot-meta"><img src="${hero.portrait}" alt="" /><div><strong>${t(hero.nameKey)}</strong><div class="fw-helper-text">${t('menu.campaign_info', { lvl: s.pilotLevel, time: this.fmtTime(s.playTimeSec), kills: s.kills })}</div></div></div>`;
        const btns = document.createElement('div');
        btns.style.display = 'flex'; btns.style.gap = '6px';
        const load = document.createElement('button');
        load.type = 'button'; load.className = 'fw-btn small primary'; load.textContent = t('menu.load');
        load.addEventListener('click', () => this.cb.onLoadGame(s));
        const del = document.createElement('button');
        del.type = 'button'; del.className = 'fw-btn small'; del.textContent = t('menu.delete');
        del.addEventListener('click', async () => { await this.cb.onDeleteSave(s.slot); });
        btns.append(load, del);
        row.appendChild(btns);
        list.appendChild(row);
      }
    }

    card.append(head, list);
    this.el.appendChild(card);
  }

  private render(): void {
    this.el.innerHTML = '';
    this.el.appendChild(this.bannerEl);
    if (this.view === 'home') this.renderHome();
    else if (this.view === 'pilot') this.renderPilotSelect();
    else this.renderSaves();
  }
}
