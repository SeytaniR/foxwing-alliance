import { t } from '../i18n';
import { RARITY_META } from '../data/balance';
import { MODULES, SLOT_ORDER, type SlotId, getModuleState } from '../data/modules';
import { getUltimateDef } from '../data/ultimates';
import { SHOP_ITEMS, type ShopItemId, getNextRarity, getPromoteRarityCost, getUpgradeLevelCost } from '../data/workshop';
import type { GameSimulation } from '../core/simulation';

declare const __APP_VERSION__: string;

/**
 * Contextual Docking Hub Modal (Option A):
 * - At Alliance Safe Base (0,0): Full Workshop (Level & Rarity upgrades for ALL modules),
 *   Rivet Shop (Core Overcharge), and direct access to the Modular Hangar.
 * - At Cleared Allied Outposts: Aerial repair notice, Field Hangar access,
 *   read-only Loadout viewer, and instant Warp back to Safe Base.
 */
export class BaseHubModal {
  readonly el = document.createElement('div');
  private activeTab: 'workshop' | 'shop' = 'workshop';
  private wsSlot: SlotId = 'hull';
  private wsScrollTop = 0;
  private feedback: { text: string; isErr: boolean } | null = null;

  constructor(
    private readonly sim: GameSimulation,
    private readonly mode: 'base' | 'outpost',
    private readonly onOpenHangar: () => void,
    private readonly onOpenBag: () => void,
    private readonly onSave: () => void,
    private readonly onClose: () => void
  ) {
    this.el.className = 'fw-modal-bg';
    this.render();
  }

  private setFeedback(text: string, isErr = false): void {
    this.feedback = { text, isErr };
    this.render();
  }

  private buyShopItem(id: ShopItemId, cost: number): void {
    const p = this.sim.player;
    if (p.rivets < cost) { this.setFeedback(t('dock.no_rivets'), true); return; }
    p.rivets -= cost;
    if (id === 'overcharge') {
      p.hp = p.maxHp; p.shield = p.maxShield; p.poisonTimer = 0; p.special = 100;
    }
    this.onSave();
    this.setFeedback(t('dock.bought'));
  }

  private render(): void {
    this.el.innerHTML = '';
    const isBase = this.mode === 'base';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal fw-hub-modal';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    const imgFile = isBase ? 'alliance_base.png' : 'allied_outpost.png';
    head.innerHTML = `<div class="fw-hub-hero">
      <div class="fw-hub-emblem"><img src="assets/structures/${imgFile}?v=${__APP_VERSION__}" alt="" /></div>
      <div class="fw-hub-meta">
        <div class="fw-modal-title">${t(isBase ? 'dock.base_title' : 'dock.outpost_title')}</div>
        <div class="fw-hub-sub">${t(isBase ? 'dock.base_sub' : 'dock.outpost_sub')}</div>
        <div class="fw-hub-rivet-pill"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" /><span>${this.sim.player.rivets} ${t('hud.rivets')}</span></div>
      </div>
    </div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t('settings.close');
    closeBtn.addEventListener('click', () => this.onClose());
    head.appendChild(closeBtn);
    card.appendChild(head);

    if (!isBase) {
      const actions = document.createElement('div');
      actions.className = 'fw-outpost-actions';
      const hangarBtn = document.createElement('button');
      hangarBtn.type = 'button'; hangarBtn.className = 'fw-btn primary';
      hangarBtn.textContent = t('dock.open_field_hangar');
      hangarBtn.addEventListener('click', () => this.onOpenHangar());
      const bagBtn = document.createElement('button');
      bagBtn.type = 'button'; bagBtn.className = 'fw-btn';
      bagBtn.textContent = t('dock.open_bag');
      bagBtn.addEventListener('click', () => this.onOpenBag());
      const warpBtn = document.createElement('button');
      warpBtn.type = 'button'; warpBtn.className = 'fw-btn';
      warpBtn.textContent = t('dock.warp_base');
      warpBtn.addEventListener('click', () => {
        this.sim.teleportTo(0, 0, t('zone.safe'));
        this.onSave();
        this.onClose();
      });
      actions.append(hangarBtn, bagBtn, warpBtn);
      card.appendChild(actions);
      this.el.appendChild(card);
      return;
    }

    const tabs = document.createElement('div');
    tabs.className = 'fw-hub-tabs';
    for (const [id, lbl] of [
      ['workshop', t('dock.tab_workshop')],
      ['shop', t('dock.tab_shop')],
      ['hangar', t('dock.tab_hangar')]
    ] as const) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `fw-tree-tab ${this.activeTab === id ? 'active' : ''}`;
      tb.textContent = lbl;
      tb.addEventListener('click', () => {
        if (id === 'hangar') { this.onOpenHangar(); return; }
        this.activeTab = id;
        this.feedback = null;
        this.render();
      });
      tabs.appendChild(tb);
    }
    card.appendChild(tabs);

    if (this.feedback) {
      const fb = document.createElement('div');
      fb.className = `fw-hub-feedback ${this.feedback.isErr ? 'err' : ''}`;
      fb.textContent = this.feedback.text;
      card.appendChild(fb);
    }

    if (this.activeTab === 'workshop') this.renderWorkshop(card);
    else this.renderShop(card);

    this.el.appendChild(card);
  }

  private renderWorkshop(card: HTMLElement): void {
    const slotTabs = document.createElement('div');
    slotTabs.className = 'fw-slot-tabs';
    for (const slot of SLOT_ORDER) {
      const eq = getModuleState(this.sim.build, slot, this.sim.build.slots[slot]);
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `fw-slot-tab ${this.wsSlot === slot ? 'active' : ''}`;
      tb.innerHTML = `<i class="fw-rarity-dot" style="background:${RARITY_META[eq.rarity].border}"></i><span>${t(`slot_short.${slot}`)}</span>`;
      tb.addEventListener('click', () => {
        this.wsSlot = slot;
        this.wsScrollTop = 0;
        this.feedback = null;
        this.render();
      });
      slotTabs.appendChild(tb);
    }
    card.appendChild(slotTabs);

    const list = document.createElement('div');
    list.className = 'fw-workshop-list';
    const isUlt = this.wsSlot === 'ultimate';
    const equippedId = this.sim.build.slots[this.wsSlot];
    const items = MODULES[this.wsSlot].filter((m) => m.id !== 'none');

    for (const modDef of items) {
      const st = getModuleState(this.sim.build, this.wsSlot, modDef.id);
      const rMeta = RARITY_META[st.rarity];
      const lvlCost = getUpgradeLevelCost(st.level, st.rarity);
      const nextRar = getNextRarity(st.rarity);
      const rarCost = getPromoteRarityCost(st.rarity);
      const key = `${this.wsSlot}:${modDef.id}`;
      const isEq = modDef.id === equippedId;

      const row = document.createElement('div');
      row.className = 'fw-workshop-row';
      row.style.borderColor = rMeta.border;
      const iconHtml = isUlt ? `<img class="fw-ws-ult-icon" src="${getUltimateDef(modDef.id).icon}" alt="" />` : '';
      const eqHtml = isEq ? `<span class="fw-ws-eq-pill">${t('dock.equipped_badge')}</span>` : '';
      row.innerHTML = `${iconHtml}<div class="fw-ws-info">
        <div class="fw-ws-head"><span class="fw-ws-name">${t(modDef.nameKey)}</span>${eqHtml}</div>
        <span class="fw-ws-meta">${t(rMeta.labelKey)} · ${t('hangar.lvl', { n: st.level })} · ${t(modDef.tagKey)}</span>
      </div>`;

      const btns = document.createElement('div');
      btns.className = 'fw-ws-btns';
      const upBtn = document.createElement('button');
      upBtn.type = 'button'; upBtn.className = 'fw-btn small primary';
      upBtn.disabled = this.sim.player.rivets < lvlCost;
      upBtn.textContent = t('dock.up_lvl', { cost: lvlCost });
      upBtn.addEventListener('click', () => {
        this.wsScrollTop = list.scrollTop;
        if (this.sim.player.rivets < lvlCost) { this.setFeedback(t('dock.no_rivets'), true); return; }
        this.sim.player.rivets -= lvlCost;
        this.sim.build.states[key] = { ...st, level: st.level + 1 };
        this.sim.recomputeStats(true);
        this.onSave();
        this.setFeedback(t('dock.upgraded'));
      });
      btns.appendChild(upBtn);

      if (nextRar && rarCost !== null) {
        const pBtn = document.createElement('button');
        pBtn.type = 'button'; pBtn.className = 'fw-btn small';
        pBtn.style.borderColor = RARITY_META[nextRar].border;
        pBtn.disabled = this.sim.player.rivets < rarCost;
        pBtn.textContent = t('dock.up_rarity', { rarity: t(RARITY_META[nextRar].labelKey), cost: rarCost });
        pBtn.addEventListener('click', () => {
          this.wsScrollTop = list.scrollTop;
          if (this.sim.player.rivets < rarCost) { this.setFeedback(t('dock.no_rivets'), true); return; }
          this.sim.player.rivets -= rarCost;
          this.sim.build.states[key] = { ...st, rarity: nextRar };
          this.sim.recomputeStats(true);
          this.onSave();
          this.setFeedback(t('dock.upgraded'));
        });
        btns.appendChild(pBtn);
      } else {
        const maxEl = document.createElement('span');
        maxEl.className = 'fw-ws-max';
        maxEl.textContent = t('dock.max_rarity');
        btns.appendChild(maxEl);
      }
      row.appendChild(btns);
      list.appendChild(row);
    }
    card.appendChild(list);
    list.scrollTop = this.wsScrollTop;
  }

  private renderShop(card: HTMLElement): void {
    const grid = document.createElement('div');
    grid.className = 'fw-shop-grid';
    for (const item of SHOP_ITEMS) {
      const box = document.createElement('div');
      box.className = 'fw-shop-card';
      box.innerHTML = `<div class="fw-shop-icon">${item.icon}</div>
        <div class="fw-shop-name">${t(item.nameKey)}</div>
        <div class="fw-shop-desc">${t(item.descKey)}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'fw-btn small primary';
      btn.disabled = this.sim.player.rivets < item.cost;
      btn.textContent = t('dock.buy', { cost: item.cost });
      btn.addEventListener('click', () => this.buyShopItem(item.id, item.cost));
      box.appendChild(btn);
      grid.appendChild(box);
    }
    card.appendChild(grid);
  }
}
