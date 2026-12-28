import { t } from '../i18n';
import { RARITY_META } from '../data/balance';
import { getHeroDef } from '../data/heroes';
import { ITEM_ORDER, ITEMS } from '../data/items';
import { MODULES, SLOT_ORDER, computeAircraftStats, getModuleDurability, getModuleMaxDurability, getModuleState } from '../data/modules';
import { getUltimateDef } from '../data/ultimates';
import { toRomanTier } from '../data/worldZones';
import type { GameSimulation } from '../core/simulation';

declare const __APP_VERSION__: string;

/** Read-only In-Flight Loadout, Materials/Ammo Inventory & Durability viewer. */
export class InventoryModal {
  readonly el = document.createElement('div');

  constructor(
    private readonly sim: GameSimulation,
    private readonly onRecall: () => void,
    private readonly onClose: () => void
  ) {
    this.el.className = 'fw-modal-bg';
    this.render();
  }

  private render(): void {
    this.el.innerHTML = '';
    const p = this.sim.player;
    const hero = getHeroDef(this.sim.heroId);
    const st = computeAircraftStats(this.sim.build, hero, this.sim.talents);

    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal fw-hub-modal';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div class="fw-modal-title">${t('dock.inv_title')}</div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t('settings.close');
    closeBtn.addEventListener('click', () => this.onClose());
    head.appendChild(closeBtn);

    const banner = document.createElement('div');
    banner.className = 'fw-inv-banner';
    banner.textContent = t('dock.inv_hint');

    const summary = document.createElement('div');
    summary.className = 'fw-inv-summary';
    const bars = document.createElement('div');
    bars.className = 'fw-stats';
    bars.style.marginTop = '0';
    for (const [label, pct, val] of [
      [t('stat.speed'), st.speedPct, Math.round(st.cruiseSpeed * 0.62)],
      [t('stat.maneuver'), st.maneuverPct, st.turnRate.toFixed(1)],
      [t('stat.armor'), st.armorPct, st.maxShield > 0 ? `${st.maxHp}+${st.maxShield}` : st.maxHp],
      [t('stat.firepower'), st.firepowerPct, st.firepowerPct]
    ] as const) {
      const r = document.createElement('div');
      r.className = 'fw-stat-row';
      r.innerHTML = `<span>${label}</span><div class="fw-stat-bar"><div class="fw-stat-fill" style="width:${pct}%"></div></div><span class="fw-stat-val">${val}</span>`;
      bars.appendChild(r);
    }
    const badges = document.createElement('div');
    badges.className = 'fw-inv-badges';
    badges.innerHTML = `<span>${t(hero.nameKey)} · ${t('hud.lvl_short', { n: p.pilotLevel })}</span>
      <span>${t('world.tier_label', { t: toRomanTier(this.sim.worldTier) })}</span>
      <span class="fw-hub-rivet-pill"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" /><span>${p.rivets} ${t('hud.rivets')}</span></span>`;
    summary.append(bars, badges);

    // 12-item Materials & Ammo Grid
    const matHead = document.createElement('div');
    matHead.className = 'fw-modal-skills-title';
    matHead.textContent = t('dock.inv_items');
    const matGrid = document.createElement('div');
    matGrid.className = 'fw-items-grid';
    for (const id of ITEM_ORDER) {
      const def = ITEMS[id];
      const qty = this.sim.inventory.items[id] ?? 0;
      const cell = document.createElement('div');
      cell.className = `fw-item-cell${qty <= 0 ? ' empty' : ''}${this.sim.inventory.equippedAmmo === id ? ' eq' : ''}`;
      cell.title = `${t(def.nameKey)} — ${t(def.descKey)}`;
      cell.innerHTML = `<img src="${def.icon}" alt="${t(def.nameKey)}" />
        <div class="fw-item-meta"><span>${t(def.nameKey)}</span><strong>${qty}</strong></div>`;
      matGrid.appendChild(cell);
    }

    const heading = document.createElement('div');
    heading.className = 'fw-modal-skills-title';
    heading.textContent = t('dock.inv_equipped');

    const grid = document.createElement('div');
    grid.className = 'fw-inv-grid';
    for (const slot of SLOT_ORDER) {
      const modId = this.sim.build.slots[slot];
      const modDef = MODULES[slot].find((m) => m.id === modId) ?? MODULES[slot][0];
      const ms = getModuleState(this.sim.build, slot, modId);
      const rMeta = RARITY_META[ms.rarity];
      const maxD = getModuleMaxDurability(ms.rarity);
      const curD = Math.round(getModuleDurability(this.sim.build, slot, modId));
      const dPct = Math.round((curD / Math.max(1, maxD)) * 100);
      const dCol = curD <= 0 ? '#ff5248' : (dPct < 35 ? '#ffaa38' : '#52e688');
      const item = document.createElement('div');
      item.className = 'fw-inv-card';
      item.style.borderColor = rMeta.border;
      const iconHtml = slot === 'ultimate' ? `<img src="${getUltimateDef(modId).icon}" alt="" />` : '';
      item.innerHTML = `${iconHtml}<div class="fw-ws-info">
        <span class="fw-ws-slot">${t(`slot_short.${slot}`)}</span>
        <span class="fw-ws-name">${t(modDef.nameKey)}</span>
        <span class="fw-ws-meta">${t(rMeta.labelKey)} · ${t('hangar.lvl', { n: ms.level })} · ${t('dock.durability', { cur: curD, max: maxD })}</span>
        <div class="fw-dur-track"><i style="width:${dPct}%;background:${dCol}"></i></div>
      </div>`;
      grid.appendChild(item);
    }

    const foot = document.createElement('div');
    foot.className = 'fw-modal-foot';
    const recallBtn = document.createElement('button');
    recallBtn.type = 'button'; recallBtn.className = 'fw-btn primary';
    const onMission = this.sim.mining.mission !== null;
    recallBtn.disabled = onMission;
    recallBtn.textContent = t(onMission ? 'mining.recall_blocked_short' : 'dock.inv_recall_cta');
    recallBtn.addEventListener('click', () => { if (!onMission) this.onRecall(); });
    foot.appendChild(recallBtn);

    card.append(head, banner, summary, matHead, matGrid, heading, grid, foot);
    this.el.appendChild(card);
  }
}
