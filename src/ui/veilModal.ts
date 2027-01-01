import type { GameSimulation } from '../core/simulation';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { getHeroDef } from '../data/heroes';
import { ITEMS } from '../data/items';
import { acceptVeilInvite, declineVeilInvite, exitVeilToBase } from '../core/veilSystem';
import type { VeilResult } from '../core/veilTypes';
import { t } from '../i18n';

declare const __APP_VERSION__: string;

export function createVeilInviteModal(
  sim: GameSimulation, onAccept: () => void, onDecline: () => void
): HTMLElement {
  const inv = sim.veil.pendingInvite!;
  const ally = getHeroDef(inv.allyHeroId);
  const clan = t(`species.${ally.species}`);
  const isBoss = inv.mode === 'global_boss';
  const modeTitle = isBoss
    ? t('veil.invite_boss_title')
    : t(inv.mode === 'clan_vs_clan' ? 'veil.invite_cvc_title' : 'veil.invite_ffa_title');
  const bossName = inv.bossKind ? t(ENEMY_ARCHETYPES[inv.bossKind].nameKey) : '';
  const body = isBoss
    ? t('veil.invite_boss_body', { boss: bossName, x: Math.round(inv.coordX / 10), y: Math.round(inv.coordY / 10) })
    : t(inv.mode === 'clan_vs_clan' ? 'veil.invite_cvc_body' : 'veil.invite_ffa_body');

  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg fw-veil-backdrop';
  bg.innerHTML = `
    <div class="fw-intro-card fw-veil-invite-card">
      <div class="fw-intro-portrait" style="--ally-accent:#a86eff">
        <div class="fw-intro-frame"><img src="${ally.portrait}" alt="${t(ally.nameKey)}" /></div>
        <div class="fw-intro-name">${t(ally.nameKey)}</div>
        <div class="fw-intro-clan">${clan} · ${t('intro.ally_tag')}</div>
      </div>
      <div class="fw-intro-bubble fw-veil-bubble">
        <div class="fw-intro-top"><span class="fw-intro-title">${modeTitle}</span><span class="fw-veil-tag">${t('veil.tag_dimension')}</span></div>
        <p class="fw-intro-text">${body}</p>
        <div class="fw-veil-pills">
          ${isBoss ? `<span>300× HP Boss</span><span>3:00</span><span>${t('veil.free_tag')}</span>` : `<span>10× HP</span><span>${t('veil.free_tag')}</span><span>${t('veil.storm_tag')}</span>`}
        </div>
        <div class="fw-intro-actions">
          <button type="button" class="fw-btn small" data-act="no">${t('veil.decline')}</button>
          <button type="button" class="fw-btn small primary fw-veil-go" data-act="yes">${t('veil.accept')}</button>
        </div>
      </div>
    </div>`;
  bg.querySelector('[data-act="no"]')?.addEventListener('click', (e) => { e.stopPropagation(); onDecline(); });
  bg.querySelector('[data-act="yes"]')?.addEventListener('click', (e) => { e.stopPropagation(); onAccept(); });
  return bg;
}

export function createVeilResultModal(res: VeilResult, onReturnBase: () => void): HTMLElement {
  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg fw-veil-backdrop';
  const title = res.mode === 'global_boss'
    ? t(res.bossKilled ? 'veil.res_boss_killed' : 'veil.res_boss_timeout')
    : t(res.won ? 'veil.res_champion' : 'veil.res_eliminated');
  const sub = res.mode === 'clan_vs_clan'
    ? t('veil.res_clan_win', { clan: t(`species.${res.winningClan ?? 'fox'}`), p: res.placement })
    : res.mode === 'free_for_all'
      ? t('veil.res_ffa_pos', { p: res.placement, tot: res.totalEntrants, name: res.championName ?? '' })
      : t('veil.res_boss_sub', { p: res.placement, dmg: res.playerDamage.toLocaleString() });

  const tagsHtml = res.rewards.tags.map((k) => `<span class="fw-veil-prize-tag">${t(k)}</span>`).join('');
  const itemsHtml = res.rewards.items.map((it) => `<span class="fw-meta-chip"><img src="${ITEMS[it.id].icon}" alt="" />x${it.qty}</span>`).join('');

  let rankHtml = '';
  if (res.mode === 'global_boss' && res.clanRankings && res.pilotRankings) {
    const cRows = res.clanRankings.map((c, i) => `<div class="fw-veil-rkrow"><span>#${i + 1} ${t(`species.${c.species}`)}</span><strong>${c.damage.toLocaleString()}</strong></div>`).join('');
    const pRows = res.pilotRankings.map((p, i) => `<div class="fw-veil-rkrow${p.isPlayer ? ' me' : ''}"><span>#${i + 1} ${p.name}${p.isLastHit ? ` [${t('veil.prize_last_hit')}]` : ''}</span><strong>${p.damage.toLocaleString()}</strong></div>`).join('');
    rankHtml = `<div class="fw-veil-rank-grid"><div><h4>${t('veil.rank_clans')}</h4>${cRows}</div><div><h4>${t('veil.rank_pilots')}</h4>${pRows}</div></div>`;
  }

  bg.innerHTML = `
    <div class="fw-panel fw-veil-res">
      <div class="fw-modal-head"><div><div class="fw-modal-title">${title}</div><div class="fw-helper-text">${sub}</div></div></div>
      ${tagsHtml ? `<div class="fw-veil-pills">${tagsHtml}</div>` : ''}
      ${rankHtml}
      <div class="fw-veil-rewards">
        <span class="fw-meta-chip rivet"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" />+${res.rewards.rivets}</span>
        <span class="fw-meta-chip xp">+${res.rewards.xp} XP</span>
        ${itemsHtml}
      </div>
      <div class="fw-intro-actions" style="justify-content:flex-end;">
        <button type="button" class="fw-btn primary" data-act="back">${t('veil.return_base')}</button>
      </div>
    </div>`;
  bg.querySelector('[data-act="back"]')?.addEventListener('click', (e) => { e.stopPropagation(); onReturnBase(); });
  return bg;
}

/** Polls pending Veil invite / result modals cleanly from the main loop. */
export function pollVeilModals(
  sim: GameSimulation, hasModal: boolean, openModal: (el: HTMLElement) => void,
  closeModal: () => void, persist: () => void, playClick: () => void
): void {
  if (hasModal) return;
  if (sim.veil.pendingInvite && !sim.veil.inviteDismissedInModal) {
    sim.veil.inviteDismissedInModal = true;
    openModal(createVeilInviteModal(
      sim,
      () => { playClick(); acceptVeilInvite(sim); closeModal(); },
      () => { playClick(); declineVeilInvite(sim); closeModal(); }
    ));
  } else if (sim.veil.active && sim.veil.stage === 'ended' && sim.veil.result) {
    openModal(createVeilResultModal(sim.veil.result, () => {
      playClick(); exitVeilToBase(sim); persist(); closeModal();
    }));
  }
}
