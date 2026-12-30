import type { GameSimulation } from '../core/simulation';
import { getEnemyVisual } from '../data/dossierData';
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
import type { SpriteBank } from '../render/spriteBaker';
import { makeSpecimenEl } from './dossierVisuals';

declare const __APP_VERSION__: string;

export type MetaFilter = 'all' | EnemyTier;

/** Claims a single enemy milestone reward and grants Rivets, XP, and crafting items. */
export function grantMetaReward(sim: GameSimulation, kind: EnemyKind): boolean {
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

/** Claims every ready procedural Meta milestone across all enemies. */
export function claimAllMetaRewards(sim: GameSimulation): number {
  let claimed = 0;
  for (const k of getMetaEnemyKinds()) {
    while (grantMetaReward(sim, k)) claimed++;
  }
  return claimed;
}

/**
 * Renders the procedural "Metas de Caça" bounty ledger as parchment pages inside
 * the unified open-book Threat Dossier modal. Zero emojis.
 */
export function renderMetaBookView(
  container: HTMLElement,
  sim: GameSimulation,
  sprites: SpriteBank,
  filter: MetaFilter,
  cbs: {
    onFilter(next: MetaFilter): void;
    onChanged(): void;
    onInspectEnemy(kind: EnemyKind): void;
  }
): void {
  const allKinds = getMetaEnemyKinds();
  const totalKills = allKinds.reduce((sum, k) => sum + (sim.meta.kills[k] ?? 0), 0);
  const readyCount = countClaimableMeta(sim.meta);

  const tabs: Array<{ id: MetaFilter; label: string }> = [
    { id: 'all', label: t('meta.tab_all') },
    { id: 'normal', label: t('meta.tab_normal') },
    { id: 'boss', label: t('meta.tab_boss') },
    { id: 'mega_boss', label: t('meta.tab_mega') }
  ];

  const kinds = allKinds
    .filter((k) => filter === 'all' || getEnemyTier(k) === filter)
    .sort((a, b) => {
      const ca = isMetaClaimable(sim.meta, a) ? 1 : 0;
      const cb = isMetaClaimable(sim.meta, b) ? 1 : 0;
      if (ca !== cb) return cb - ca;
      const ra = (sim.meta.kills[a] ?? 0) / getMetaTarget(sim.meta.claimed[a] ?? 0);
      const rb = (sim.meta.kills[b] ?? 0) / getMetaTarget(sim.meta.claimed[b] ?? 0);
      return rb - ra;
    });

  container.className = 'fw-ledger-spread';
  container.innerHTML = `
    <div class="fw-ledger-head">
      <div class="fw-ledger-title-blk">
        <div class="fw-ledger-title">${t('meta.title')}</div>
        <div class="fw-ledger-sub">${t('meta.subtitle')}</div>
      </div>
      <div class="fw-ledger-meta-pill">${t('dossier.meta_summary', { kills: totalKills.toLocaleString(), ready: readyCount })}</div>
    </div>
    <div class="fw-ledger-tabs">
      ${tabs.map((tb) => `<button type="button" class="fw-idx-tab${filter === tb.id ? ' active' : ''}" data-mtab="${tb.id}">${tb.label}</button>`).join('')}
    </div>
    <div class="fw-ledger-grid"></div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-mtab]').forEach((b) => {
    b.addEventListener('click', () => cbs.onFilter((b.dataset.mtab as MetaFilter) || 'all'));
  });

  const grid = container.querySelector('.fw-ledger-grid') as HTMLElement;
  for (const k of kinds) {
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

    const card = document.createElement('div');
    card.className = `fw-ledger-card${ready ? ' ready' : ''} tier-${tier}`;

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'fw-ledger-thumb';
    thumbBtn.title = t('dossier.view_dossier');
    thumbBtn.appendChild(makeSpecimenEl(getEnemyVisual(k), t(arch.nameKey), sprites, 48, false));
    thumbBtn.addEventListener('click', () => cbs.onInspectEnemy(k));

    const body = document.createElement('div');
    body.className = 'fw-ledger-body';
    body.innerHTML = `
      <div class="fw-ledger-top">
        <div class="fw-ledger-enemy">
          <strong>${t(arch.nameKey)}</strong>
          <span class="fw-ledger-tier ${tier}">${t(`meta.tier_${tier}`)}</span>
        </div>
        <span class="fw-ledger-milestone">${t('meta.milestone_badge', { m: claimedTier + 1, n: target.toLocaleString() })}</span>
      </div>
      <div class="fw-ledger-prog">
        <div class="fw-ledger-bar"><i style="width:${pct}%"></i></div>
        <span class="fw-ledger-count">${kills.toLocaleString()} / ${target.toLocaleString()}</span>
      </div>
      <div class="fw-ledger-bot">
        <div class="fw-meta-rewards">
          <span class="fw-meta-chip rivet"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" />+${reward.rivets.toLocaleString()}</span>
          <span class="fw-meta-chip xp">+${reward.xp.toLocaleString()} ${t('meta.xp_label')}</span>
          ${itemsHtml}
        </div>
        <div class="fw-ledger-actions">
          <button type="button" class="fw-ledger-link" data-inspect="${k}">${t('dossier.view_dossier')}</button>
          ${ready
            ? `<button type="button" class="fw-btn small fw-meta-claim" data-claim="${k}">${t('meta.claim')}</button>`
            : `<span class="fw-ledger-pct">${pct}%</span>`}
        </div>
      </div>
    `;

    body.querySelector(`[data-inspect="${k}"]`)?.addEventListener('click', () => cbs.onInspectEnemy(k));
    body.querySelector(`[data-claim="${k}"]`)?.addEventListener('click', () => {
      if (grantMetaReward(sim, k)) cbs.onChanged();
    });

    card.append(thumbBtn, body);
    grid.appendChild(card);
  }
}
