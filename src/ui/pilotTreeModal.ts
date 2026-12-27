import { t } from '../i18n';
import { pilotXpForNextLevel, RARITY_META } from '../data/balance';
import { getHeroDef } from '../data/heroes';
import { getHeroSkills } from '../data/skills';
import { getUltimateDef } from '../data/ultimates';
import {
  formatTalentEffect, getAvailableTalentPoints, getNextTierRank,
  getSpentTalentPoints, getTalentTier, PILOT_TREE, type TalentId
} from '../data/pilotTree';
import type { GameSimulation } from '../core/simulation';

/**
 * Pilot Upgrade Tree & Profile Modal (Rule 14).
 * - Opens directly on the 20-node Upgrade Tree (1 point per pilot level-up).
 * - Border color on every node evolves every 20 ranks: Green -> Blue -> Purple -> Orange -> Red.
 * - Second tab preserves pilot lore, H1, H2, and equipped Ultimate Core.
 */
export class PilotTreeModal {
  readonly el = document.createElement('div');
  private activeTab: 'tree' | 'profile' = 'tree';
  private selectedId: TalentId = 'eagle_eye';
  private gridScrollTop = 0;

  constructor(
    private readonly sim: GameSimulation,
    private readonly onSave: () => void,
    private readonly onClose: () => void
  ) {
    this.el.className = 'fw-modal-bg';
    this.render();
  }

  private spend(id: TalentId, amount: number): void {
    const avail = getAvailableTalentPoints(this.sim.player.pilotLevel, this.sim.talents);
    const add = Math.min(avail, amount);
    if (add <= 0) return;
    this.sim.talents[id] = (this.sim.talents[id] ?? 0) + add;
    this.sim.recomputeStats(true);
    this.onSave();
    this.render();
  }

  private respec(): void {
    if (getSpentTalentPoints(this.sim.talents) <= 0) return;
    this.sim.talents = {};
    this.sim.recomputeStats(true);
    this.onSave();
    this.render();
  }

  private render(): void {
    this.el.innerHTML = '';
    const p = this.sim.player;
    const hero = getHeroDef(this.sim.heroId);
    const avail = getAvailableTalentPoints(p.pilotLevel, this.sim.talents);
    const spent = getSpentTalentPoints(this.sim.talents);
    const xpReq = pilotXpForNextLevel(p.pilotLevel);
    const xpPct = Math.max(0, Math.min(100, (p.pilotXp / xpReq) * 100));

    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal fw-tree-shell';

    // Top Header
    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'fw-tree-head-left';
    titleWrap.innerHTML = `<div class="fw-tree-mini-ava"><img src="${hero.portrait}" alt="${t(hero.nameKey)}" /></div>
      <div class="fw-tree-head-meta">
        <div class="fw-tree-head-row"><strong>${t(hero.nameKey)}</strong><span class="fw-pilot-hud-lvl">${t('hud.lvl_short', { n: p.pilotLevel })}</span>
        <span class="fw-pts-pill ${avail > 0 ? 'has-pts' : ''}">${avail > 0 ? t('tree.points_avail', { n: avail }) : t('tree.points_none')}</span></div>
        <div class="fw-xp-row"><div class="fw-xp-track"><div class="fw-xp-fill" style="width:${xpPct.toFixed(1)}%"></div></div><span class="fw-xp-txt">${p.pilotXp}/${xpReq}</span></div>
      </div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t('settings.close');
    closeBtn.addEventListener('click', () => this.onClose());
    head.append(titleWrap, closeBtn);

    // Tab Switcher
    const tabs = document.createElement('div');
    tabs.className = 'fw-tree-tabs';
    for (const [id, key] of [['tree', 'tree.tab_tree'], ['profile', 'tree.tab_profile']] as const) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `fw-tree-tab ${this.activeTab === id ? 'active' : ''}`;
      tb.textContent = t(key);
      tb.addEventListener('click', () => { this.activeTab = id; this.render(); });
      tabs.appendChild(tb);
    }

    card.append(head, tabs);

    if (this.activeTab === 'tree') {
      const selNode = PILOT_TREE.find((n) => n.id === this.selectedId) ?? PILOT_TREE[0];
      const selRank = this.sim.talents[selNode.id] ?? 0;
      const selTier = getTalentTier(selRank);
      const selMeta = RARITY_META[selTier];
      const nextTierRank = getNextTierRank(selRank);
      const nextTierLabel = nextTierRank !== null
        ? t('tree.next_tier', { n: nextTierRank, tier: t(RARITY_META[getTalentTier(nextTierRank)].labelKey) })
        : t('tree.max_tier');

      const detail = document.createElement('div');
      detail.className = 'fw-talent-detail';
      detail.style.borderColor = selMeta.border;
      detail.innerHTML = `<div class="fw-talent-detail-icon" style="border-color:${selMeta.border}"><img src="${selNode.icon}" alt="${t(selNode.nameKey)}" /></div>
        <div class="fw-talent-detail-body">
          <div class="fw-talent-detail-head"><strong>${t(selNode.nameKey)}</strong><span class="fw-talent-rank" style="background:${selMeta.border}">${t('hud.lvl_short', { n: selRank })}</span><span class="fw-talent-tier-lbl" style="color:${selMeta.border}">${t(selMeta.labelKey)}</span></div>
          <div class="fw-talent-desc">${t(selNode.descKey)}</div>
          <div class="fw-talent-sub">${t('tree.current_bonus', { val: formatTalentEffect(selNode, selRank) })} · ${nextTierLabel}</div>
        </div>`;

      const acts = document.createElement('div');
      acts.className = 'fw-talent-acts';
      const up1 = document.createElement('button');
      up1.type = 'button'; up1.className = 'fw-btn primary small';
      up1.textContent = t('tree.upgrade_1');
      up1.disabled = avail < 1;
      up1.addEventListener('click', () => { this.gridScrollTop = grid.scrollTop; this.spend(selNode.id, 1); });
      acts.appendChild(up1);

      if (avail >= 5) {
        const up5 = document.createElement('button');
        up5.type = 'button'; up5.className = 'fw-btn small';
        up5.textContent = t('tree.upgrade_5');
        up5.addEventListener('click', () => { this.gridScrollTop = grid.scrollTop; this.spend(selNode.id, 5); });
        acts.appendChild(up5);
      }
      if (spent > 0) {
        const rst = document.createElement('button');
        rst.type = 'button'; rst.className = 'fw-btn small fw-tree-respec';
        rst.textContent = t('tree.reset');
        rst.addEventListener('click', () => { this.gridScrollTop = grid.scrollTop; this.respec(); });
        acts.appendChild(rst);
      }
      detail.appendChild(acts);

      const tierHint = document.createElement('div');
      tierHint.className = 'fw-tree-hint';
      tierHint.textContent = t('tree.tier_hint');

      const grid = document.createElement('div');
      grid.className = 'fw-talent-grid';
      for (const node of PILOT_TREE) {
        const rank = this.sim.talents[node.id] ?? 0;
        const tier = getTalentTier(rank);
        const rMeta = RARITY_META[tier];
        const isSel = node.id === this.selectedId;
        const tile = document.createElement('div');
        tile.className = `fw-talent-node ${isSel ? 'selected' : ''}`;
        tile.dataset.talent = node.id;
        tile.dataset.empty = rank === 0 ? '1' : '0';
        tile.style.borderColor = rMeta.border;
        tile.setAttribute('role', 'button');
        tile.tabIndex = 0;
        tile.innerHTML = `<img class="fw-talent-img" src="${node.icon}" alt="${t(node.nameKey)}" />
          <div class="fw-talent-name">${t(node.nameKey)}</div>
          <div class="fw-talent-foot"><span class="fw-talent-lvl" style="color:${rMeta.border}">${t('hud.lvl_short', { n: rank })}</span></div>`;
        if (avail > 0) {
          const plus = document.createElement('button');
          plus.type = 'button'; plus.className = 'fw-talent-plus';
          plus.textContent = '+';
          plus.title = t('tree.upgrade_1');
          plus.addEventListener('click', (e) => {
            e.stopPropagation();
            this.selectedId = node.id;
            this.gridScrollTop = grid.scrollTop;
            this.spend(node.id, 1);
          });
          tile.appendChild(plus);
        }
        tile.addEventListener('click', () => {
          this.gridScrollTop = grid.scrollTop;
          this.selectedId = node.id;
          this.render();
        });
        grid.appendChild(tile);
      }

      card.append(detail, tierHint, grid);
      this.el.appendChild(card);
      grid.scrollTop = this.gridScrollTop;
    } else {
      const [sk1, sk2] = getHeroSkills(this.sim.heroId);
      const eqUlt = getUltimateDef(this.sim.build.slots.ultimate);
      const renderSk = (lbl: string, sk: typeof sk1) => `<div class="fw-modal-skill-card"><img src="${sk.icon}" alt="${t(sk.nameKey)}" />
        <div class="fw-skill-body"><div class="fw-skill-head"><span class="fw-skill-key">${lbl}</span><span class="fw-skill-name">${t(sk.nameKey)}</span><span class="fw-skill-cd">${t(sk.tagKey)} · ${sk.cooldownSec}s</span></div>
        <div class="fw-skill-desc" style="-webkit-line-clamp:3">${t(sk.descKey)}</div></div></div>`;
      const prof = document.createElement('div');
      prof.className = 'fw-tree-profile';
      prof.innerHTML = `<div style="display:flex;gap:12px;align-items:center"><div class="fw-pilot-modal-portrait"><img src="${hero.portrait}" alt="${t(hero.nameKey)}" /></div>
        <div><strong style="font-size:15px">${t(hero.nameKey)}</strong> · <span style="color:#ffd97a">${t(hero.roleKey)}</span>
        <div class="fw-subtitle" style="margin:2px 0">${t(hero.loreKey)}</div>
        <div class="fw-quote-box" style="margin-top:4px"><span class="fw-quote-text">"${t(hero.quoteKey)}"</span></div></div></div>
        <div class="fw-modal-skills-title">${t('pilot.skills_heading')}</div>
        <div class="fw-modal-skills">${renderSk('H1', sk1)}${renderSk('H2', sk2)}</div>
        <div class="fw-modal-skills-title">${t('pilot.ult_heading')}</div>
        <div class="fw-modal-skill-card"><img src="${eqUlt.icon}" alt="${t(eqUlt.nameKey)}" /><div class="fw-skill-body"><div class="fw-skill-head"><span class="fw-skill-key">${t('hud.special')}</span><span class="fw-skill-name">${t(eqUlt.nameKey)}</span><span class="fw-skill-cd">${t(eqUlt.tagKey)}</span></div><div class="fw-skill-desc" style="-webkit-line-clamp:3">${t(eqUlt.descKey)}</div></div></div>`;
      card.appendChild(prof);
      this.el.appendChild(card);
    }
  }
}
