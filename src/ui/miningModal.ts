import { t } from '../i18n';
import { HEROES } from '../data/heroes';
import { ITEMS } from '../data/items';
import { MINING_TIERS } from '../data/miningStation';
import { CLAN_META } from '../core/encounterTypes';
import { getRelationScore } from '../core/relationshipSystem';
import { startRaidMission, startSweepMission, startTransportMission } from '../core/miningSystem';
import type { GameSimulation } from '../core/simulation';

function avgClanRelation(sim: GameSimulation, clan: string): number {
  const members = HEROES.filter((h) => h.species === clan && h.id !== sim.heroId);
  if (members.length === 0) return 0;
  const sum = members.reduce((s, h) => s + getRelationScore(sim.relationships, sim.heroId, h.id), 0);
  return Math.round(sum / members.length);
}

export function createMiningStationModal(
  sim: GameSimulation,
  onClose: () => void,
  onSave: () => void
): HTMLElement {
  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg';
  const st = sim.mining.station;
  if (!st) { onClose(); return bg; }

  const def = MINING_TIERS[st.tier];
  const ore = ITEMS[def.oreId];
  const clanMeta = CLAN_META[st.clan];
  const rel = avgClanRelation(sim, st.clan);
  const relTxt = rel >= 0 ? `+${rel}` : `${rel}`;

  const card = document.createElement('div');
  card.className = 'fw-panel fw-modal fw-mining-modal';
  card.style.borderColor = def.color;

  const head = document.createElement('div');
  head.className = 'fw-modal-head';
  head.innerHTML = `<div class="fw-mining-hero">
    <div class="fw-mining-ore" style="border-color:${def.color}"><img src="${ore.icon}" alt="${t(ore.nameKey)}" /></div>
    <div class="fw-mining-meta">
      <div class="fw-modal-title">${t('mining.station_title', { tier: t(`mining.tier.${st.tier}`) })}</div>
      <div class="fw-mining-badges">
        <span class="fw-mining-badge" style="color:${st.sameClan ? '#7affdc' : clanMeta.color}">${t(st.sameClan ? 'mining.allied_tag' : 'mining.rival_tag')} · ${t(clanMeta.nameKey)}</span>
        <span class="fw-mining-badge">${t('mining.clan_rel', { clan: t(clanMeta.nameKey), score: relTxt })}</span>
      </div>
    </div>
  </div>`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
  closeBtn.textContent = t('settings.close');
  closeBtn.addEventListener('click', onClose);
  head.appendChild(closeBtn);
  card.appendChild(head);

  if (st.state === 'looted') {
    const info = document.createElement('div');
    info.className = 'fw-mining-rules';
    info.textContent = t('mining.looted_desc');
    card.appendChild(info);
  } else {
    const rules = document.createElement('div');
    rules.className = 'fw-mining-rules';
    rules.textContent = t('mining.mission_rules');
    card.appendChild(rules);

    const cards = document.createElement('div');
    cards.className = st.sameClan ? 'fw-mining-cards' : 'fw-mining-cards two';

    if (st.sameClan) {
      const c = document.createElement('div');
      c.className = 'fw-mining-card';
      c.innerHTML = `<h4>${t('mining.transport_title')}</h4>
        <p>${t('mining.transport_desc', { qty: st.cargoOffer.qty, ore: t(ore.nameKey) })}</p>
        <div class="fw-mining-reward">${t('mining.transport_reward', { rivets: st.cargoOffer.rewardRivets })}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'fw-btn primary';
      btn.textContent = t('mining.transport_accept');
      btn.addEventListener('click', () => { startTransportMission(sim); onSave(); onClose(); });
      c.appendChild(btn);
      cards.appendChild(c);
    } else {
      const sweep = document.createElement('div');
      sweep.className = 'fw-mining-card';
      sweep.innerHTML = `<h4>${t('mining.sweep_title')}</h4>
        <p>${t('mining.sweep_desc', { n: st.sweepOffer.targetCount })}</p>
        <div class="fw-mining-reward">${t('mining.sweep_reward', { rivets: st.sweepOffer.rewardRivets })}</div>`;
      const sBtn = document.createElement('button');
      sBtn.type = 'button'; sBtn.className = 'fw-btn primary';
      sBtn.textContent = t('mining.sweep_accept');
      sBtn.addEventListener('click', () => { startSweepMission(sim); onSave(); onClose(); });
      sweep.appendChild(sBtn);

      const raid = document.createElement('div');
      raid.className = 'fw-mining-card raid';
      raid.innerHTML = `<h4>${t('mining.raid_title')}</h4>
        <p>${t('mining.raid_desc')}</p>
        <div class="fw-mining-reward">${t('mining.raid_reward', { rivets: `${def.raidRivets[0]}-${def.raidRivets[1]}`, ore: t(ore.nameKey) })}</div>`;
      const rBtn = document.createElement('button');
      rBtn.type = 'button'; rBtn.className = 'fw-btn danger';
      rBtn.textContent = t('mining.raid_accept');
      rBtn.addEventListener('click', () => { startRaidMission(sim); onSave(); onClose(); });
      raid.appendChild(rBtn);
      cards.append(sweep, raid);
    }
    card.appendChild(cards);
  }

  const foot = document.createElement('div');
  foot.className = 'fw-modal-foot';
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'fw-btn';
  back.textContent = t('mining.dock_close');
  back.addEventListener('click', onClose);
  foot.appendChild(back);
  card.appendChild(foot);

  bg.appendChild(card);
  return bg;
}

export function createMiningOobModal(
  onReturn: () => void,
  onAbandon: () => void
): HTMLElement {
  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg';
  const card = document.createElement('div');
  card.className = 'fw-panel fw-modal fw-oob-modal';
  card.innerHTML = `<h3>${t('mining.oob_title')}</h3><p>${t('mining.oob_body')}</p>`;
  const actions = document.createElement('div');
  actions.className = 'fw-oob-actions';
  const retBtn = document.createElement('button');
  retBtn.type = 'button'; retBtn.className = 'fw-btn primary';
  retBtn.textContent = t('mining.oob_return');
  retBtn.addEventListener('click', onReturn);
  const abdBtn = document.createElement('button');
  abdBtn.type = 'button'; abdBtn.className = 'fw-btn danger';
  abdBtn.textContent = t('mining.oob_abandon');
  abdBtn.addEventListener('click', onAbandon);
  actions.append(retBtn, abdBtn);
  card.appendChild(actions);
  bg.appendChild(card);
  return bg;
}
