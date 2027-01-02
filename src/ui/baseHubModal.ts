import { t } from '../i18n';
import { RARITY_META } from '../data/balance';
import { MODULES, SLOT_ORDER, type SlotId, getModuleDurability, getModuleMaxDurability, getModuleState } from '../data/modules';
import { ITEMS } from '../data/items';
import { SHOP_BRONZE_AMMO_QTY, SHOP_ITEMS, type ShopItemId, getLevelMaterial, getNextRarity, getPromoteCrystalCost, getPromoteRarityCost, getUpgradeLevelCost } from '../data/workshop';
import { getTotalRepairCost, repairAllModules } from '../core/inventorySystem';
import { renderForgeTab } from './forgeTab';
import { createModuleThumb } from './moduleThumb';
import type { SpriteBank } from '../render/spriteBaker';
import type { GameSimulation } from '../core/simulation';

declare const __APP_VERSION__: string;

/** Contextual Docking Hub Modal: Workshop (materials/durability/repair), Ammo Forge, Shop & Hangar. */
export class BaseHubModal {
  readonly el = document.createElement('div');
  private activeTab: 'workshop' | 'forge' | 'shop' = 'workshop';
  private wsSlot: SlotId = 'hull';
  private wsScrollTop = 0;
  private feedback: { text: string; isErr: boolean } | null = null;

  constructor(
    private readonly sim: GameSimulation,
    private readonly sprites: SpriteBank,
    private readonly mode: 'base' | 'outpost',
    private readonly onOpenHangar: () => void,
    private readonly onOpenBag: () => void,
    private readonly onOpenTeleport: () => void,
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
    } else if (id === 'ammo_bronze_pack') {
      this.sim.inventory.items.ammo_bronze += SHOP_BRONZE_AMMO_QTY;
    } else if (id === 'welding_kit_pack') {
      this.sim.inventory.items.welding_kit += 1;
    }
    this.sim.events.push({ type: 'ui', kind: 'buy' });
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
    const headActions = document.createElement('div');
    headActions.className = 'fw-modal-head-actions';
    if (isBase) {
      const tpBtn = document.createElement('button');
      tpBtn.type = 'button'; tpBtn.className = 'fw-btn small fw-hud-teleport';
      tpBtn.textContent = t('teleport.btn_hud');
      tpBtn.addEventListener('click', () => this.onOpenTeleport());
      headActions.appendChild(tpBtn);
    }
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t('settings.close');
    closeBtn.addEventListener('click', () => this.onClose());
    headActions.appendChild(closeBtn);
    head.appendChild(headActions);
    card.appendChild(head);

    if (!isBase) {
      const actions = document.createElement('div');
      actions.className = 'fw-outpost-actions';
      const mk = (lbl: string, cls: string, fn: () => void) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = lbl;
        b.addEventListener('click', fn); actions.appendChild(b);
      };
      mk(t('dock.open_field_hangar'), 'fw-btn primary', () => this.onOpenHangar());
      mk(t('teleport.open_panel'), 'fw-btn', () => this.onOpenTeleport());
      mk(t('dock.open_bag'), 'fw-btn', () => this.onOpenBag());
      mk(t('dock.warp_base'), 'fw-btn', () => { this.sim.teleportTo(0, 0, t('zone.safe')); this.onSave(); this.onClose(); });
      card.appendChild(actions); this.el.appendChild(card); return;
    }

    const tabs = document.createElement('div');
    tabs.className = 'fw-hub-tabs four';
    for (const [id, lbl] of [
      ['workshop', t('dock.tab_workshop')],
      ['forge', t('dock.tab_forge')],
      ['shop', t('dock.tab_shop')],
      ['hangar', t('dock.tab_hangar')]
    ] as const) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `fw-tree-tab ${this.activeTab === id ? 'active' : ''}`;
      tb.textContent = lbl;
      tb.addEventListener('click', () => {
        if (id === 'hangar') { this.onOpenHangar(); return; }
        this.activeTab = id; this.feedback = null; this.render();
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
    else if (this.activeTab === 'forge') renderForgeTab(this.sim, card, (msg, isErr) => { this.onSave(); this.setFeedback(msg, !!isErr); });
    else this.renderShop(card);
    this.el.appendChild(card);
  }

  private renderWorkshop(card: HTMLElement): void {
    const rep = getTotalRepairCost(this.sim.build);
    const invItems = this.sim.inventory.items;
    const matBar = document.createElement('div');
    matBar.className = 'fw-ws-matbar';
    matBar.innerHTML = `<span class="fw-mat-chip"><img src="${ITEMS.reinforced_metal.icon}" alt="" />${invItems.reinforced_metal}</span>
      <span class="fw-mat-chip"><img src="${ITEMS.carbon_fiber.icon}" alt="" />${invItems.carbon_fiber}</span>
      <span class="fw-mat-chip"><img src="${ITEMS.crystal_core.icon}" alt="" />${invItems.crystal_core}</span>`;
    const repBtn = document.createElement('button');
    repBtn.type = 'button'; repBtn.className = 'fw-btn small';
    repBtn.disabled = rep.missing <= 0 || this.sim.player.rivets < rep.cost;
    repBtn.textContent = rep.missing > 0 ? t('dock.repair_all', { cost: rep.cost }) : t('dock.all_repaired');
    repBtn.addEventListener('click', () => {
      if (rep.missing <= 0) return;
      if (this.sim.player.rivets < rep.cost) { this.setFeedback(t('dock.no_rivets'), true); return; }
      this.sim.player.rivets -= rep.cost; repairAllModules(this.sim.build);
      this.sim.recomputeStats(false); this.sim.events.push({ type: 'ui', kind: 'forge' }); this.onSave(); this.setFeedback(t('dock.repaired_all'));
    });
    matBar.appendChild(repBtn);
    card.appendChild(matBar);

    const slotTabs = document.createElement('div');
    slotTabs.className = 'fw-slot-tabs';
    for (const slot of SLOT_ORDER) {
      const eq = getModuleState(this.sim.build, slot, this.sim.build.slots[slot]);
      const tb = document.createElement('button');
      tb.type = 'button'; tb.className = `fw-slot-tab ${this.wsSlot === slot ? 'active' : ''}`;
      tb.innerHTML = `<i class="fw-rarity-dot" style="background:${RARITY_META[eq.rarity].border}"></i><span>${t(`slot_short.${slot}`)}</span>`;
      tb.addEventListener('click', () => { this.wsSlot = slot; this.wsScrollTop = 0; this.feedback = null; this.render(); });
      slotTabs.appendChild(tb);
    }
    card.appendChild(slotTabs);

    const list = document.createElement('div');
    list.className = 'fw-workshop-list';
    const equippedId = this.sim.build.slots[this.wsSlot];
    const items = MODULES[this.wsSlot].filter((m) => m.id !== 'none');

    for (const modDef of items) {
      const st = getModuleState(this.sim.build, this.wsSlot, modDef.id);
      const rMeta = RARITY_META[st.rarity];
      const maxD = getModuleMaxDurability(st.rarity);
      const curD = Math.round(getModuleDurability(this.sim.build, this.wsSlot, modDef.id));
      const dPct = Math.round((curD / Math.max(1, maxD)) * 100);
      const lvlCost = getUpgradeLevelCost(st.level, st.rarity);
      const matId = getLevelMaterial(st.rarity);
      const hasMat = invItems[matId] >= 1;
      const nextRar = getNextRarity(st.rarity);
      const rarCost = getPromoteRarityCost(st.rarity);
      const cryCost = getPromoteCrystalCost(st.rarity);
      const key = `${this.wsSlot}:${modDef.id}`;
      const row = document.createElement('div');
      row.className = 'fw-workshop-row';
      row.style.borderColor = rMeta.border;
      const thumb = createModuleThumb(this.sprites, this.wsSlot, modDef.id, 42, 'fw-ws-thumb');
      thumb.style.borderColor = rMeta.border;
      const eqHtml = modDef.id === equippedId ? `<span class="fw-ws-eq-pill">${t('dock.equipped_badge')}</span>` : '';
      const brkHtml = curD <= 0 ? `<span class="fw-ws-brk-pill">${t('dock.broken_tag')}</span>` : '';
      const dCol = curD <= 0 ? '#ff5248' : (dPct < 35 ? '#ffaa38' : '#52e688');
      row.appendChild(thumb);
      const info = document.createElement('div');
      info.className = 'fw-ws-info';
      info.innerHTML = `<div class="fw-ws-head"><span class="fw-ws-name">${t(modDef.nameKey)}</span>${eqHtml}${brkHtml}</div>
        <span class="fw-ws-meta">${t(rMeta.labelKey)} · ${t('hangar.lvl', { n: st.level })} · ${t('dock.durability', { cur: curD, max: maxD })}</span>
        <div class="fw-dur-track"><i style="width:${dPct}%;background:${dCol}"></i></div>`;
      row.appendChild(info);

      const btns = document.createElement('div');
      btns.className = 'fw-ws-btns';
      const upBtn = document.createElement('button');
      upBtn.type = 'button'; upBtn.className = 'fw-btn small primary fw-ws-cost-btn';
      upBtn.disabled = this.sim.player.rivets < lvlCost || !hasMat;
      upBtn.innerHTML = `<img src="${ITEMS[matId].icon}" alt="" />1 · +Nv (${lvlCost})`;
      upBtn.addEventListener('click', () => {
        this.wsScrollTop = list.scrollTop;
        if (!hasMat) { this.setFeedback(t('dock.no_material', { mat: t(ITEMS[matId].nameKey) }), true); return; }
        if (this.sim.player.rivets < lvlCost) { this.setFeedback(t('dock.no_rivets'), true); return; }
        invItems[matId] -= 1; this.sim.player.rivets -= lvlCost;
        this.sim.build.states[key] = { ...st, level: st.level + 1 };
        this.sim.recomputeStats(true); this.sim.events.push({ type: 'ui', kind: 'forge' }); this.onSave(); this.setFeedback(t('dock.upgraded'));
      });
      btns.appendChild(upBtn);

      if (nextRar && rarCost !== null && cryCost !== null) {
        const hasCry = invItems.crystal_core >= cryCost;
        const pBtn = document.createElement('button');
        pBtn.type = 'button'; pBtn.className = 'fw-btn small fw-ws-cost-btn';
        pBtn.style.borderColor = RARITY_META[nextRar].border;
        pBtn.disabled = this.sim.player.rivets < rarCost || !hasCry;
        pBtn.innerHTML = `<img src="${ITEMS.crystal_core.icon}" alt="" />${cryCost} → ${t(RARITY_META[nextRar].labelKey)} (${rarCost})`;
        pBtn.addEventListener('click', () => {
          this.wsScrollTop = list.scrollTop;
          if (!hasCry) { this.setFeedback(t('dock.no_material', { mat: t(ITEMS.crystal_core.nameKey) }), true); return; }
          if (this.sim.player.rivets < rarCost) { this.setFeedback(t('dock.no_rivets'), true); return; }
          invItems.crystal_core -= cryCost; this.sim.player.rivets -= rarCost;
          this.sim.build.states[key] = { ...st, rarity: nextRar, durability: getModuleMaxDurability(nextRar) };
          this.sim.recomputeStats(true); this.sim.events.push({ type: 'ui', kind: 'forge' }); this.onSave(); this.setFeedback(t('dock.upgraded'));
        });
        btns.appendChild(pBtn);
      } else {
        const maxEl = document.createElement('span'); maxEl.className = 'fw-ws-max'; maxEl.textContent = t('dock.max_rarity'); btns.appendChild(maxEl);
      }
      row.appendChild(btns); list.appendChild(row);
    }
    card.appendChild(list); list.scrollTop = this.wsScrollTop;
  }

  private renderShop(card: HTMLElement): void {
    const grid = document.createElement('div');
    grid.className = 'fw-shop-grid';
    for (const item of SHOP_ITEMS) {
      const box = document.createElement('div');
      box.className = 'fw-shop-card';
      const iconHtml = item.iconImg
        ? `<img class="fw-shop-icon-img" src="${item.iconImg}" alt="${t(item.nameKey)}" />`
        : `<div class="fw-shop-icon">${item.icon}</div>`;
      box.innerHTML = `${iconHtml}<div class="fw-shop-name">${t(item.nameKey)}</div><div class="fw-shop-desc">${t(item.descKey)}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'fw-btn small primary';
      btn.disabled = this.sim.player.rivets < item.cost;
      btn.textContent = t('dock.buy', { cost: item.cost });
      btn.addEventListener('click', () => this.buyShopItem(item.id, item.cost));
      box.appendChild(btn); grid.appendChild(box);
    }
    card.appendChild(grid);
  }
}
