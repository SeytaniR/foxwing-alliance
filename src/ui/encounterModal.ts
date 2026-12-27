import { t } from '../i18n';
import { getHeroDef, type HeroId } from '../data/heroes';
import type { GameSimulation } from '../core/simulation';
import { CLAN_META, isSameClan, MAX_SQUAD_SIZE } from '../core/encounterTypes';
import { getAlliedPilots, resolveDismiss, resolveOfferTeam, resolveThreaten } from '../core/encounterActions';
import { getRelationScore, getRelationTier, RELATION_META } from '../core/relationshipSystem';

function renderPortraitCards(sim: GameSimulation, heroIds: HeroId[]): string {
  return heroIds.map((hid) => {
    const h = getHeroDef(hid);
    const sc = getRelationScore(sim.relationships, sim.heroId, hid);
    const tier = getRelationTier(sc);
    const meta = RELATION_META[tier];
    const pct = Math.max(0, Math.min(100, Math.round((sc + 100) / 2)));
    const sign = sc > 0 ? `+${sc}` : String(sc);
    return `<div class="fw-enc-card">
      <div class="fw-enc-ava"><img src="${h.portrait}" alt="${t(h.nameKey)}" /></div>
      <div class="fw-enc-name">${t(h.nameKey)}</div>
      <div class="fw-rel-tag" style="color:${meta.color}">${t(meta.labelKey)} ${sign}</div>
      <div class="fw-rel-bar"><i style="width:${pct}%;background:${meta.color}"></i></div>
    </div>`;
  }).join('');
}

/**
 * Radio Comms & Diplomacy Modal for encountered clan or rival pilot patrols.
 * Displays each pilot's relationship score, buff preview for Trusted/Wingbound pilots,
 * and persists every diplomatic outcome immediately.
 */
export function createEncounterModal(
  sim: GameSimulation, groupId: number, onClose: () => void, onSave?: () => void
): HTMLElement {
  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg';
  const box = document.createElement('div');
  bg.appendChild(box);

  const renderOffer = () => {
    const group = sim.encounters.pilots.filter((n) => n.groupId === groupId && n.stance === 'neutral');
    if (group.length === 0) { onClose(); return; }
    const playerSp = getHeroDef(sim.heroId).species;
    const sameClan = isSameClan(playerSp, group[0].species);
    const clanMeta = CLAN_META[group[0].species];
    const squadCur = 1 + getAlliedPilots(sim.encounters).length;
    const squadFull = squadCur >= MAX_SQUAD_SIZE;

    const bestScore = Math.max(...group.map((n) => getRelationScore(sim.relationships, sim.heroId, n.heroId)));
    const bestTier = getRelationTier(bestScore);
    const buffHtml = bestTier === 'bonded'
      ? `<div class="fw-rel-buff bonded">${t('rel.buff_bonded')}</div>`
      : bestTier === 'trusted'
        ? `<div class="fw-rel-buff trusted">${t('rel.buff_trusted')}</div>`
        : '';

    box.className = `fw-panel fw-modal fw-enc-modal${sameClan ? '' : ' rival'}`;
    const portraitsHtml = renderPortraitCards(sim, group.map((n) => n.heroId));
    const greetText = sameClan
      ? t('enc.greet_same')
      : (group.length > 1 ? t('enc.greet_rival_multi', { n: group.length }) : t('enc.greet_rival'));

    const actionsHtml = sameClan
      ? `<button type="button" class="fw-btn primary" id="fw-enc-team"${squadFull ? ' disabled' : ''}>${squadFull ? t('enc.squad_full') : t('enc.btn_team')}</button>
         <button type="button" class="fw-btn" id="fw-enc-skip">${t('enc.btn_dismiss')}</button>`
      : `<button type="button" class="fw-btn primary" id="fw-enc-ally"${squadFull ? ' disabled' : ''}>${squadFull ? t('enc.squad_full') : t('enc.btn_ally')}</button>
         <button type="button" class="fw-btn danger" id="fw-enc-threat">${t('enc.btn_threaten')}</button>
         <button type="button" class="fw-btn" id="fw-enc-skip">${t('enc.btn_dismiss')}</button>`;

    box.innerHTML = `<div class="fw-modal-title" style="margin:0">${t(sameClan ? 'enc.title_same' : 'enc.title_rival')}</div>
      <div class="fw-enc-badges">
        <span class="fw-enc-badge ${sameClan ? 'same' : 'enemy'}">${t(sameClan ? 'enc.same_clan' : 'enc.enemy_clan')} · ${t(clanMeta.nameKey)}</span>
        ${group.length > 1 ? `<span class="fw-enc-badge">${t('enc.patrol_count', { n: group.length })}</span>` : ''}
        <span class="fw-enc-badge">${t('enc.squad_count', { cur: squadCur, max: MAX_SQUAD_SIZE })}</span>
      </div>
      <div class="fw-enc-portraits">${portraitsHtml}</div>
      ${buffHtml}
      <div class="fw-enc-quote">${greetText}</div>
      <div class="fw-enc-actions">${actionsHtml}</div>`;

    box.querySelector('#fw-enc-team')?.addEventListener('click', () => {
      const res = resolveOfferTeam(sim.encounters, groupId, sim.heroId, sim.player, undefined, sim.relationships);
      if (res.outcome === 'joined') {
        sim.events.push({ type: 'skill_fx', fx: 'heal' });
        sim.floats.push({ x: sim.player.x, y: sim.player.y - 42, vy: -34, text: t('enc.ally_joined', { name: t(getHeroDef(group[0].heroId).nameKey) }), color: '#7affdf', life: 0, maxLife: 0.75 });
      }
      onSave?.();
      onClose();
    });
    box.querySelector('#fw-enc-ally')?.addEventListener('click', () => {
      const res = resolveOfferTeam(sim.encounters, groupId, sim.heroId, sim.player, undefined, sim.relationships);
      if (res.outcome === 'full') { onClose(); return; }
      const joined = res.outcome === 'joined';
      sim.events.push(joined ? { type: 'skill_fx', fx: 'heal' } : { type: 'turret_lock' });
      onSave?.();
      renderResult(group.map((n) => n.heroId), joined ? 'ally' : 'hostile', t(joined ? 'enc.res_joined_rival' : 'enc.res_refused_attack'));
    });
    box.querySelector('#fw-enc-threat')?.addEventListener('click', () => {
      resolveThreaten(sim.encounters, groupId, sim.player, undefined, sim.heroId, sim.relationships);
      sim.events.push({ type: 'turret_lock' });
      onSave?.();
      renderResult(group.map((n) => n.heroId), 'hostile', t('enc.res_threatened'));
    });
    box.querySelector('#fw-enc-skip')?.addEventListener('click', () => {
      resolveDismiss(sim.encounters, groupId, sim.heroId, sim.relationships);
      onSave?.();
      onClose();
    });
  };

  const renderResult = (heroIds: HeroId[], kind: 'ally' | 'hostile', text: string) => {
    box.className = `fw-panel fw-modal fw-enc-modal${kind === 'hostile' ? ' hostile' : ''}`;
    box.innerHTML = `<div class="fw-enc-badges"><span class="fw-enc-badge ${kind === 'ally' ? 'same' : 'hostile'}">${t(kind === 'ally' ? 'enc.same_clan' : 'enc.rival_hostile')}</span></div>
      <div class="fw-enc-portraits">${renderPortraitCards(sim, heroIds)}</div>
      <div class="fw-enc-quote">${text}</div>
      <div class="fw-enc-actions"><button type="button" class="fw-btn ${kind === 'ally' ? 'primary' : 'danger'}" id="fw-enc-done">${t(kind === 'ally' ? 'enc.btn_fly_together' : 'enc.btn_fight')}</button></div>`;
    box.querySelector('#fw-enc-done')?.addEventListener('click', onClose);
  };

  renderOffer();
  return bg;
}
