import { t } from '../i18n';
import { RARITY_META } from '../data/balance';
import { AircraftBuild, MODULES, SlotId, SLOT_ORDER, computeAircraftStats, getModuleState } from '../data/modules';
import { DEFAULT_ULTIMATE_ID, getUltimateDef } from '../data/ultimates';
import type { HeroDef } from '../data/heroes';
import type { SpriteBank } from '../render/spriteBaker';

export interface HangarOptions {
  mode: 'setup' | 'ingame';
  onBack?: () => void;
  talents?: Record<string, number>;
}

function getModuleSpriteKey(slot: SlotId, id: string): string | null {
  if (id === 'none') return null;
  if (slot === 'hull') return `mod_hull_${id}`;
  if (slot === 'cabin') return `mod_cabin_${id}`;
  if (slot === 'lift') return `mod_lift_${id}`;
  if (slot === 'prop') return id === 'propeller' ? null : `mod_prop_${id}`;
  if (slot === 'front') return `mod_wpn_${id}`;
  if (slot === 'side') return id === 'missiles' ? 'mod_wpn_side_pod' : id === 'wing_guns' ? 'mod_wpn_mg' : `mod_wpn_${id}`;
  if (slot === 'rear') return id === 'shield' ? 'mod_wpn_shield_gen' : id === 'turret' ? 'mod_wpn_turret' : null;
  return null;
}

/**
 * Minimalist Modular Hangar (Rule 13):
 * - 8 category tabs showing rarity-colored dots for equipped modules.
 * - 2x2 grid for standard slots; bounded scroll grid for the 20 Ultimate Cores.
 * - ONLY the card border color reflects rarity (Green / Blue / Purple / Orange / Red).
 */
export class HangarModal {
  readonly el = document.createElement('div');
  private draft: AircraftBuild;
  private activeSlot: SlotId = 'hull';
  private previewCanvas = document.createElement('canvas');
  private previewCtx: CanvasRenderingContext2D;
  private raf = 0;
  private ultScrollTop = 0;

  constructor(
    current: AircraftBuild,
    private readonly hero: HeroDef,
    private readonly sprites: SpriteBank,
    private readonly onApply: (b: AircraftBuild) => void,
    private readonly onClose: () => void,
    private readonly opts: HangarOptions = { mode: 'ingame' }
  ) {
    this.draft = JSON.parse(JSON.stringify(current)) as AircraftBuild;
    this.draft.slots.ultimate ??= DEFAULT_ULTIMATE_ID;
    this.el.className = `fw-modal-bg ${opts.mode === 'setup' ? 'fw-setup-bg' : ''}`;
    this.previewCanvas.width = 220;
    this.previewCanvas.height = 220;
    this.previewCanvas.className = 'fw-hangar-preview';
    this.previewCtx = this.previewCanvas.getContext('2d')!;
    this.render();
    this.startLoop();
  }

  private startLoop(): void {
    const baked = this.sprites.bakeAircraft(this.draft);
    const tick = (now: number) => {
      if (!this.el.isConnected) return;
      const ctx = this.previewCtx;
      const time = now / 1000;
      ctx.clearRect(0, 0, 220, 220);
      ctx.save();
      ctx.translate(110, 110);
      ctx.rotate(Math.sin(time * 0.9) * 0.08);
      ctx.drawImage(baked.canvas, -84, -84, 168, 168);
      const shield = this.draft.slots.rear === 'shield' ? 1 : 0;
      this.sprites.drawOverlays2D(ctx, this.draft, baked.sockets, 168 / 192, time, 0.48, Math.PI + Math.sin(time * 1.6) * 1.2, shield);
      ctx.restore();
      this.raf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(tick);
  }

  private makeThumb(slot: SlotId, id: string): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'fw-mod-thumb';
    if (slot === 'ultimate') {
      wrap.innerHTML = `<img class="fw-ult-thumb-img" src="${getUltimateDef(id).icon}" alt="" />`;
      return wrap;
    }
    const key = getModuleSpriteKey(slot, id);
    if (key && this.sprites.isReady(key)) {
      const src = this.sprites.images[key];
      const c = document.createElement('canvas');
      c.width = 48; c.height = 48;
      const ctx = c.getContext('2d')!;
      const scale = Math.min(42 / src.width, 42 / src.height);
      const dw = src.width * scale; const dh = src.height * scale;
      ctx.drawImage(src, (48 - dw) * 0.5, (48 - dh) * 0.5, dw, dh);
      wrap.appendChild(c);
    } else {
      wrap.innerHTML = `<span class="fw-mod-glyph">${id === 'none' ? '∅' : slot === 'prop' ? '⚙' : '●'}</span>`;
    }
    return wrap;
  }

  private render(): void {
    this.el.innerHTML = '';
    const isSetup = this.opts.mode === 'setup';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-hangar-shell';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div><div class="fw-modal-title">${t(isSetup ? 'hangar.step_setup' : 'hangar.title')}</div><div class="fw-helper-text">${t(isSetup ? 'hangar.hint_setup' : 'hangar.hint_ingame')}</div></div>`;
    const actions = document.createElement('div');
    actions.className = 'fw-modal-head-actions';
    if (!isSetup && this.opts.onBack) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button'; backBtn.className = 'fw-btn small';
      backBtn.textContent = t('menu.back');
      backBtn.addEventListener('click', () => { cancelAnimationFrame(this.raf); this.opts.onBack!(); });
      actions.appendChild(backBtn);
    }
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t(isSetup ? 'menu.back' : 'settings.close');
    closeBtn.addEventListener('click', () => {
      cancelAnimationFrame(this.raf);
      if (isSetup && this.opts.onBack) this.opts.onBack();
      else this.onClose();
    });
    actions.appendChild(closeBtn);
    head.appendChild(actions);

    const body = document.createElement('div');
    body.className = 'fw-hangar-grid';

    // Left Showcase Column
    const left = document.createElement('div');
    left.className = 'fw-hangar-left';
    const stageBox = document.createElement('div');
    stageBox.className = 'fw-preview-box';
    stageBox.appendChild(this.previewCanvas);
    const pilotTag = document.createElement('div');
    pilotTag.className = 'fw-preview-pilot';
    const shortName = t(this.hero.nameKey).replace(/^Cmd\.\s+|^Prof\.\s+/, '').split(' ')[0];
    pilotTag.innerHTML = `<img src="${this.hero.portrait}" alt="" /><span>${shortName}</span>`;
    const eqUlt = getUltimateDef(this.draft.slots.ultimate);
    const ultTag = document.createElement('button');
    ultTag.type = 'button';
    ultTag.className = 'fw-preview-ult';
    ultTag.title = `${t(eqUlt.nameKey)} — ${t(eqUlt.descKey)}`;
    ultTag.innerHTML = `<img src="${eqUlt.icon}" alt="${t(eqUlt.nameKey)}" />`;
    ultTag.addEventListener('click', () => { this.activeSlot = 'ultimate'; this.render(); this.startLoop(); });
    stageBox.append(pilotTag, ultTag);

    const st = computeAircraftStats(this.draft, this.hero, this.opts.talents);
    const stats = document.createElement('div');
    stats.className = 'fw-stats';
    const addStat = (label: string, pct: number, val: string | number) => {
      const r = document.createElement('div');
      r.className = 'fw-stat-row';
      r.innerHTML = `<span>${label}</span><div class="fw-stat-bar"><div class="fw-stat-fill" style="width:${pct}%"></div></div><span class="fw-stat-val">${val}</span>`;
      stats.appendChild(r);
    };
    addStat(t('stat.speed'), st.speedPct, Math.round(st.cruiseSpeed * 0.62));
    addStat(t('stat.maneuver'), st.maneuverPct, st.turnRate.toFixed(1));
    addStat(t('stat.armor'), st.armorPct, st.maxShield > 0 ? `${st.maxHp}+${st.maxShield}` : st.maxHp);
    addStat(t('stat.firepower'), st.firepowerPct, st.firepowerPct);
    const wTag = document.createElement('div');
    wTag.className = 'fw-weight-badge';
    wTag.textContent = t('hangar.weight', { w: st.totalWeight.toFixed(1) });
    left.append(stageBox, stats, wTag);

    // Right Tabbed Selector
    const right = document.createElement('div');
    right.className = 'fw-hangar-right';

    const tabBar = document.createElement('div');
    tabBar.className = 'fw-slot-tabs';
    for (const slot of SLOT_ORDER) {
      const equipped = getModuleState(this.draft, slot, this.draft.slots[slot]);
      const rCol = RARITY_META[equipped.rarity].border;
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `fw-slot-tab ${this.activeSlot === slot ? 'active' : ''}`;
      tb.innerHTML = `<i class="fw-rarity-dot" style="background:${rCol}"></i><span>${t(`slot_short.${slot}`)}</span>`;
      tb.addEventListener('click', () => { this.activeSlot = slot; this.render(); this.startLoop(); });
      tabBar.appendChild(tb);
    }

    const isUlt = this.activeSlot === 'ultimate';
    let topInfo: HTMLElement;
    if (isUlt) {
      topInfo = document.createElement('div');
      topInfo.className = 'fw-ult-detail';
      topInfo.innerHTML = `<img src="${eqUlt.icon}" alt="${t(eqUlt.nameKey)}" /><div class="fw-ult-detail-body"><div class="fw-ult-detail-head"><span class="fw-ult-badge">${t('hangar.ult_equipped')}</span><strong>${t(eqUlt.nameKey)}</strong><span class="fw-ult-tag">${t(eqUlt.tagKey)}</span></div><div class="fw-ult-detail-desc">${t(eqUlt.descKey)}</div></div>`;
    } else {
      topInfo = document.createElement('div');
      topInfo.className = 'fw-slot-hint';
      topInfo.textContent = t(`slot_hint.${this.activeSlot}`);
    }

    const grid = document.createElement('div');
    grid.className = `fw-mod-grid ${isUlt ? 'fw-ult-grid' : ''}`;
    for (const m of MODULES[this.activeSlot]) {
      const ms = getModuleState(this.draft, this.activeSlot, m.id);
      const rMeta = RARITY_META[ms.rarity];
      const selected = this.draft.slots[this.activeSlot] === m.id;
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `fw-mod-tile ${selected ? 'selected' : ''}`;
      // ONLY the border color reflects rarity (Rule 13!)
      tile.style.borderColor = rMeta.border;
      const bodyInfo = document.createElement('div');
      bodyInfo.className = 'fw-mod-info';
      if (isUlt) {
        const uDef = getUltimateDef(m.id);
        tile.title = t(uDef.descKey);
        bodyInfo.innerHTML = `<div class="fw-mod-name">${t(m.nameKey)}</div><div class="fw-mod-meta">${t(m.tagKey)} · ${t('hangar.lvl', { n: ms.level })}${selected ? ' · ✓' : ''}</div><div class="fw-ult-desc">${t(uDef.descKey)}</div>`;
      } else {
        bodyInfo.innerHTML = `<div class="fw-mod-name">${t(m.nameKey)}</div><div class="fw-mod-tag">${t(m.tagKey)}</div><div class="fw-mod-meta">${t('hangar.lvl', { n: ms.level })}${selected ? ' · ✓' : ''}</div>`;
      }
      tile.append(this.makeThumb(this.activeSlot, m.id), bodyInfo);
      tile.addEventListener('click', () => {
        if (isUlt) this.ultScrollTop = grid.scrollTop;
        this.draft.slots[this.activeSlot] = m.id;
        this.render();
        this.startLoop();
      });
      grid.appendChild(tile);
    }

    right.append(tabBar, topInfo, grid);
    body.append(left, right);

    const foot = document.createElement('div');
    foot.className = 'fw-modal-foot';
    const fly = document.createElement('button');
    fly.type = 'button'; fly.className = 'fw-btn primary';
    fly.textContent = t(isSetup ? 'menu.start_flight' : 'hangar.fly');
    fly.addEventListener('click', () => { cancelAnimationFrame(this.raf); this.onApply(this.draft); });
    foot.appendChild(fly);

    card.append(head, body, foot);
    this.el.appendChild(card);
    if (isUlt) grid.scrollTop = this.ultScrollTop;
  }
}
