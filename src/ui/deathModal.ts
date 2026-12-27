import { t } from '../i18n';
import { getHeroDef } from '../data/heroes';
import type { GameSimulation } from '../core/simulation';

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * Combat Report & Central Base Respawn modal displayed whenever the player falls.
 * Shows sortie statistics accumulated strictly since the last death/respawn.
 */
export function createDeathModal(sim: GameSimulation, onRespawn: () => void): HTMLElement {
  const hero = getHeroDef(sim.heroId);
  const st = sim.sortie;
  const xpText = st.levelsGained > 0 ? `+${st.xpGained} (${t('death.lvl_gain', { n: st.levelsGained })})` : `+${st.xpGained}`;
  const stats: Array<{ label: string; value: string; accent?: string }> = [
    { label: t('death.time'), value: fmtDuration(st.timeAliveSec) },
    { label: t('death.kills'), value: String(st.kills), accent: '#ffe48c' },
    { label: t('death.bosses'), value: String(st.bossKills), accent: '#ff9a52' },
    { label: t('death.dmg_dealt'), value: st.damageDealt.toLocaleString(), accent: '#9effa8' },
    { label: t('death.dmg_taken'), value: st.damageTaken.toLocaleString(), accent: '#ff8a8a' },
    { label: t('death.xp_gained'), value: xpText, accent: '#7ce8ff' },
    { label: t('death.rivets'), value: `+${st.rivetsEarned}`, accent: '#ffd966' },
    { label: t('death.max_dist'), value: `${st.maxDistMeters.toLocaleString()} m` }
  ];

  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg';

  const gridHtml = stats
    .map(
      (item) => `<div class="fw-death-stat">
        <span class="fw-death-lbl">${item.label}</span>
        <strong class="fw-death-val"${item.accent ? ` style="color:${item.accent}"` : ''}>${item.value}</strong>
      </div>`
    )
    .join('');

  bg.innerHTML = `<div class="fw-panel fw-modal fw-death-box">
    <div class="fw-death-head">
      <div class="fw-death-portrait"><img src="${hero.portrait}" alt="${t(hero.nameKey)}" /></div>
      <div class="fw-death-title-wrap">
        <div class="fw-modal-title fw-death-title">${t('hud.down')}</div>
        <div class="fw-death-sub">${t('death.subtitle')}</div>
      </div>
    </div>
    <div class="fw-death-grid">${gridHtml}</div>
    <div class="fw-death-note">${t('death.base_note')}</div>
    <button type="button" class="fw-btn primary fw-death-btn" id="fw-resp">${t('hud.respawn_base')}</button>
  </div>`;

  bg.querySelector('#fw-resp')?.addEventListener('click', onRespawn);
  return bg;
}
