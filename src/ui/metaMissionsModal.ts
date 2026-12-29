import type { GameSimulation } from '../core/simulation';
import { ENEMY_ARCHETYPES, type EnemyKind, type EnemyTier, getEnemyTier } from '../data/enemies';
import { ITEMS } from '../data/items';
import {
  claimMetaMilestone,
  countClaimableMeta,
  getMetaEnemyKinds,
  getMetaReward,
  getMetaTarget,
  isMetaClaimable
} from '../data/metaMissions';
import { t } from '../i18n';

declare const __APP_VERSION__: string;

type MetaFilter = 'all' | EnemyTier;

function grantReward(sim: GameSimulation, kind: EnemyKind): boolean {
  const reward = claimMetaMilestone(sim.meta, kind);
  if (!reward) return false;
  sim.player.rivets += reward.rivets;
  sim.sortie.rivetsEarned += reward.rivets;
  sim.grantPilotXp(reward.xp);
  for (const it of reward.items) {
    sim.inventory.items[it.id] = (sim.inventory.items[it.id] ?? 0) + it.qty;
  }
  sim.events.push({ type: 'skill_fx', fx: 'tactical' });
  return true;
}

/**
 * Procedural Meta Missions modal listing every archetype in ENEMY_ARCHETYPES
 * with infinite 10 -> 100 -> 1,000 -> 10,000... kill milestones and rewards.
 */
export function createMetaMissionsModal(
  sim: GameSimulation,
  onChanged: () => void,
  onClose: () => void
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'fw-modal-backdrop';

  const shell = document.createElement('div');
  shell.className = 'fw-panel fw-meta-shell';

  let filter: MetaFilter = 'all';

  const render = () => {
    const claimableTotal = countClaimableMeta(sim.meta);
    const tabs: Array<{ id: MetaFilter; label: string }> = [
      { id: 'all', label: t('meta.tab_all') },
      { id: 'normal', label: t('meta.tab_normal') },
      { id: 'boss', label: t('meta.tab_boss') },
      { id: 'mega_boss', label: t('meta.tab_mega') }
    ];

    const kinds = getMetaEnemyKinds()
      .filter((k) => filter === 'all' || getEnemyTier(k) === filter)
      .sort((a, b) => {
        const ca = isMetaClaimable(sim.meta, a) ? 1 : 0;
        const cb = isMetaClaimable(sim.meta, b) ? 1 : 0;
        if (ca !== cb) return cb - ca;
        const ra = (sim.meta.kills[a] ?? 0) / getMetaTarget(sim.meta.claimed[a] ?? 0);
        const rb = (sim.meta.kills[b] ?? 0) / getMetaTarget(sim.meta.claimed[b] ?? 0);
        return rb - ra;
      });

    const rowsHtml = kinds.map((k) => {
      const arch = ENEMY_ARCHETYPES[k];
      const tier = getEnemyTier(k);
      const claimedTier = sim.meta.claimed[k] ?? 0;
      const kills = sim.meta.kills[k] ?? 0;
      const target = getMetaTarget(claimedTier);
      const pct = Math.min(100, Math.round((kills / target) * 100));
      const ready = kills >= target;
      const reward = getMetaReward(k, claimedTier);
      const itemsHtml = reward.items.map((it) =>
        `<span class="fw-meta-chip"><img src="${ITEMS[it.id].icon}" alt="" />x${it.qty}</span>`
      ).join('');
      return `
        <div class="fw-meta-card${ready ? ' ready' : ''} tier-${tier}">
          <div class="fw-meta-card-top">
            <div class="fw-meta-enemy">
              <strong>${t(arch.nameKey)}</strong>
              <span class="fw-meta-tier ${tier}">${t(`meta.tier_${tier}`)}</span>
            </div>
            <span class="fw-meta-milestone">${t('meta.milestone_badge', { m: claimedTier + 1, n: target.toLocaleString() })}</span>
          </div>
          <div class="fw-meta-prog-row">
            <div class="fw-meta-bar"><i style="width:${pct}%"></i></div>
            <span class="fw-meta-count">${kills.toLocaleString()} / ${target.toLocaleString()}</span>
          </div>
          <div class="fw-meta-card-bot">
            <div class="fw-meta-rewards">
              <span class="fw-meta-chip rivet"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" />+${reward.rivets.toLocaleString()}</span>
              <span class="fw-meta-chip xp">+${reward.xp.toLocaleString()} ${t('meta.xp_label')}</span>
              ${itemsHtml}
            </div>
            ${ready
              ? `<button type="button" class="fw-btn small fw-meta-claim" data-claim="${k}">${t('meta.claim')}</button>`
              : `<span class="fw-meta-pct">${pct}%</span>`}
          </div>
        </div>
      `;
    }).join('');

    shell.innerHTML = `
      <div class="fw-modal-head">
        <div>
          <div class="fw-modal-title">${t('meta.title')}</div>
          <div class="fw-helper-text">${t('meta.subtitle')}</div>
        </div>
        <div class="fw-modal-head-actions">
          ${claimableTotal > 0 ? `<button type="button" class="fw-btn small fw-meta-claim" data-claim-all="1">${t('meta.claim_all', { n: claimableTotal })}</button>` : ''}
          <button type="button" class="fw-btn small" data-close="1">${t('settings.close')}</button>
        </div>
      </div>
      <div class="fw-meta-tabs">
        ${tabs.map((tb) => `<button type="button" class="fw-btn small${filter === tb.id ? ' primary' : ''}" data-tab="${tb.id}">${tb.label}</button>`).join('')}
      </div>
      <div class="fw-meta-list">${rowsHtml}</div>
    `;

    shell.querySelector('[data-close="1"]')?.addEventListener('click', onClose);
    shell.querySelector('[data-claim-all="1"]')?.addEventListener('click', () => {
      let claimedAny = false;
      for (const k of getMetaEnemyKinds()) {
        while (grantReward(sim, k)) claimedAny = true;
      }
      if (claimedAny) { onChanged(); render(); }
    });
    shell.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => { filter = (b.dataset.tab as MetaFilter) || 'all'; render(); });
    });
    shell.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.claim as EnemyKind;
        if (grantReward(sim, k)) { onChanged(); render(); }
      });
    });
  };

  render();
  backdrop.appendChild(shell);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) onClose(); });
  return backdrop;
}
