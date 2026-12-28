import { getLocale, t } from '../i18n';
import type { GameSimulation } from '../core/simulation';
import { getZoneAt, POIS_FOR_ASCENSION, toRomanTier } from '../data/worldZones';
import { HAZARD_WEATHERS, TIME_ICONS, WEATHER_COLORS, WEATHER_ICONS } from '../data/weather';
import { getActivePoiSnapshot } from '../core/poiSystem';
import { getActiveSupremeBoss } from '../core/ascensionSystem';
import { getHeroDef } from '../data/heroes';
import { isSameClan, MAX_SQUAD_SIZE } from '../core/encounterTypes';
import { getAlliedPilots, getInteractableEncounter } from '../core/encounterActions';
import { computeSquadRelationBuffs } from '../core/relationshipSystem';
import { AMMO_DAMAGE_MULT, ITEMS } from '../data/items';
import { MINING_TIERS } from '../data/miningStation';

export interface WorldBannerEls {
  zoneBtn: HTMLButtonElement;
  weatherPill: HTMLElement;
  hangarBtn: HTMLButtonElement;
  recallBtn: HTMLButtonElement;
  zoneToast: HTMLElement;
  poiBanner: HTMLElement;
}

export interface WorldBannerState {
  lastZoneKey: string;
  lastWeatherKey: string;
  lastWeather: string;
  lastDockKey: string;
  lastPoiKey: string;
  lastRing: number;
  toastTimer: number;
}

/**
 * Updates the top-right danger-zone pill, compact weather/time pill,
 * contextual dock/inventory & 3s Recall buttons, transient toasts,
 * and the top-center banner (Supreme Sovereign HP, Mining Mission, or active POI wave).
 */
export function updateWorldAndBannerHud(
  sim: GameSimulation,
  dt: number,
  els: WorldBannerEls,
  st: WorldBannerState
): void {
  const p = sim.player;
  const dock = sim.getDockContext();
  const onMission = sim.mining.mission !== null;
  const remRecall = sim.recall.active ? (sim.recall.duration - sim.recall.timer).toFixed(1) : '';
  const dockKey = `${dock.kind}:${sim.recall.active}:${remRecall}:${onMission}:${getLocale()}`;
  if (st.lastDockKey !== dockKey) {
    st.lastDockKey = dockKey;
    if (dock.kind === 'base') {
      els.hangarBtn.className = 'fw-btn small fw-hud-hangar dock-base';
      els.hangarBtn.textContent = t('dock.btn_base');
      els.recallBtn.style.display = 'none';
    } else if (dock.kind === 'outpost') {
      els.hangarBtn.className = 'fw-btn small fw-hud-hangar dock-outpost';
      els.hangarBtn.textContent = t('dock.btn_outpost');
      els.recallBtn.style.display = '';
    } else {
      els.hangarBtn.className = 'fw-btn small fw-hud-hangar';
      els.hangarBtn.textContent = t('dock.btn_bag');
      els.recallBtn.style.display = '';
    }
    if (dock.kind !== 'base') {
      els.recallBtn.disabled = onMission;
      els.recallBtn.className = onMission
        ? 'fw-btn small fw-hud-recall locked'
        : (sim.recall.active ? 'fw-btn small fw-hud-recall active' : 'fw-btn small fw-hud-recall');
      els.recallBtn.textContent = onMission
        ? `🔒 ${t('dock.btn_recall')}`
        : (sim.recall.active ? t('dock.btn_recalling', { s: remRecall }) : t('dock.btn_recall'));
    }
  }

  const z = getZoneAt(p.x, p.y, sim.worldTier);
  const ascReady = sim.pois.clearedCount >= POIS_FOR_ASCENSION || sim.ascension.active;
  const zoneKey = `${z.ring}:${z.enemyLevel}:${z.worldTier}:${ascReady}:${getLocale()}`;
  if (st.lastZoneKey !== zoneKey) {
    st.lastZoneKey = zoneKey;
    const tierTxt = t('world.tier_short', { t: z.worldTier });
    const zoneLabel = z.isSafe ? t(z.shortKey) : `${t(z.shortKey)} · ${t('hud.lvl_short', { n: z.enemyLevel })}`;
    els.zoneBtn.innerHTML = `<i class="fw-zone-dot" style="background:${z.color}"></i><span>${zoneLabel} · ${tierTxt}</span>${ascReady ? '<span class="fw-zone-up">↑</span>' : ''}`;
    if (st.lastRing !== -1 && st.lastRing !== z.ring) {
      els.zoneToast.textContent = z.isSafe ? t('zone.safe') : t('world.enter_zone', { name: t(z.nameKey), min: z.minLvl, max: z.maxLvl });
      els.zoneToast.style.borderColor = z.color; els.zoneToast.classList.add('visible'); st.toastTimer = 2.4;
    }
    st.lastRing = z.ring;
  }

  const ws = sim.weather;
  const wKey = `${ws.timeOfDay}:${ws.weather}:${getLocale()}`;
  if (st.lastWeatherKey !== wKey) {
    st.lastWeatherKey = wKey;
    const isStorm = HAZARD_WEATHERS.has(ws.weather);
    els.weatherPill.className = isStorm ? 'fw-weather-pill storm' : 'fw-weather-pill';
    els.weatherPill.style.borderColor = WEATHER_COLORS[ws.weather];
    els.weatherPill.textContent = `${TIME_ICONS[ws.timeOfDay]} ${t('time.' + ws.timeOfDay)} · ${WEATHER_ICONS[ws.weather]} ${t('weather.' + ws.weather + '_short')}`;
    if (st.lastWeather !== '' && st.lastWeather !== ws.weather && isStorm) {
      els.zoneToast.textContent = t('weather.storm_alert', { name: t('weather.' + ws.weather) });
      els.zoneToast.style.borderColor = WEATHER_COLORS[ws.weather]; els.zoneToast.classList.add('visible'); st.toastTimer = 2.6;
    }
    st.lastWeather = ws.weather;
  }

  if (sim.mining.lastToast && sim.mining.lastToast.ttl > 0) {
    els.zoneToast.textContent = sim.mining.lastToast.text;
    els.zoneToast.style.borderColor = sim.mining.lastToast.color;
    els.zoneToast.classList.add('visible'); st.toastTimer = Math.max(st.toastTimer, 0.3);
  }
  if (st.toastTimer > 0) {
    st.toastTimer = Math.max(0, st.toastTimer - dt);
    if (st.toastTimer === 0) els.zoneToast.classList.remove('visible');
  }

  const mm = sim.mining.mission;
  if (mm) {
    const tierLbl = t(`mining.tier.${mm.tier}`);
    const distM = mm.kind === 'transport' ? Math.round(Math.hypot(p.x, p.y) / 10) : Math.round(Math.hypot(p.x - mm.stationX, p.y - mm.stationY) / 10);
    const mKey = `mm:${mm.kind}:${mm.remainingTargets}:${distM}:${getLocale()}`;
    if (st.lastPoiKey !== mKey) {
      st.lastPoiKey = mKey;
      els.poiBanner.className = mm.kind === 'raid' ? 'fw-poi-banner supreme visible' : 'fw-poi-banner visible';
      if (mm.kind === 'transport') {
        const ore = t(ITEMS[MINING_TIERS[mm.tier].oreId].nameKey);
        els.poiBanner.innerHTML = `<div class="fw-poi-title">${t('mining.hud_transport', { qty: mm.cargoQty, ore })}</div><div class="fw-poi-sub">${t('mining.hud_transport_sub', { dist: distM })}</div>`;
      } else {
        const title = t(mm.kind === 'raid' ? 'mining.hud_raid' : 'mining.hud_sweep', { tier: tierLbl });
        const sub = t(mm.kind === 'raid' ? 'mining.hud_raid_sub' : 'mining.hud_sweep_sub', { rem: mm.remainingTargets, tot: mm.totalTargets, dist: distM });
        els.poiBanner.innerHTML = `<div class="fw-poi-title">${title}</div><div class="fw-poi-sub">${sub}</div>`;
      }
    }
    return;
  }

  const boss = getActiveSupremeBoss(sim.ascension, sim.enemyPool);
  if (boss) {
    const pct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)));
    const p2 = boss.phase2 ? 1 : 0;
    const bKey = `boss:${boss.id}:${pct}:${p2}:${sim.worldTier}:${getLocale()}`;
    if (st.lastPoiKey !== bKey) {
      st.lastPoiKey = bKey;
      els.poiBanner.className = 'fw-poi-banner supreme visible';
      const title = t('world.boss_hud', { name: t('world.boss_name'), t: toRomanTier(sim.worldTier) });
      const sub = boss.phase2 ? `${t('world.boss_phase2')} · ${pct}%` : `${Math.ceil(boss.hp)} / ${Math.ceil(boss.maxHp)} HP (${pct}%)`;
      els.poiBanner.innerHTML = `<div class="fw-poi-title">${title}</div><div class="fw-boss-bar"><div class="fw-boss-fill" style="width:${pct}%"></div></div><div class="fw-poi-sub">${sub}</div>`;
    }
    return;
  }

  const poiSnap = getActivePoiSnapshot(sim.pois, sim.enemyPool);
  if (poiSnap) {
    const poiKey = `poi:${poiSnap.poi.id}:${poiSnap.poi.wave}:${poiSnap.remaining}:${getLocale()}`;
    if (st.lastPoiKey !== poiKey) {
      st.lastPoiKey = poiKey;
      els.poiBanner.className = 'fw-poi-banner visible';
      els.poiBanner.innerHTML = `<div class="fw-poi-title">${t('world.wave_hud', { name: t(`poi.${poiSnap.poi.kind}`), w: poiSnap.poi.wave, max: poiSnap.poi.maxWaves })}</div><div class="fw-poi-sub">${t('world.enemies_left', { n: poiSnap.remaining })}</div>`;
    }
    return;
  }

  const nearbyQueen = sim.enemyPool.items.find((e) =>
    e.active && !e.defeated && e.kind === 'bee_queen' && Math.hypot(e.x - p.x, e.y - p.y) <= 1200
  );
  const nearbyBoss = nearbyQueen ?? sim.enemyPool.items.find((e) =>
    e.active && !e.defeated &&
    (e.kind === 'leviathan' || e.kind === 'wasp_queen' || e.kind === 'colossus' || e.kind === 'hive_carrier' || e.kind === 'starfish') &&
    Math.hypot(e.x - p.x, e.y - p.y) <= 1200
  );
  if (nearbyBoss) {
    const isCol = nearbyBoss.kind === 'colossus';
    const cur = isCol ? nearbyBoss.pips : Math.ceil(nearbyBoss.hp);
    const max = isCol ? Math.max(1, nearbyBoss.maxPips) : Math.max(1, Math.ceil(nearbyBoss.maxHp));
    const pct = Math.max(0, Math.min(100, Math.round((cur / max) * 100)));
    const p2 = nearbyBoss.phase2 ? 1 : 0;
    const sh = nearbyBoss.shielded ? 1 : 0;
    const bKey = `nb:${nearbyBoss.id}:${cur}:${p2}:${sh}:${getLocale()}`;
    if (st.lastPoiKey !== bKey) {
      st.lastPoiKey = bKey;
      els.poiBanner.className = 'fw-poi-banner supreme visible';
      const title = `${t('enemy.' + nearbyBoss.kind)}${nearbyBoss.shielded ? ' · ' + t('boss.armored_block') : (nearbyBoss.phase2 ? ' · ' + t('world.boss_phase2') : '')}`;
      const sub = isCol ? t('boss.blocks_hud', { cur, max }) : (nearbyBoss.shielded ? t('boss.hive_shield_hud') : `${cur} / ${max} HP (${pct}%)`);
      els.poiBanner.innerHTML = `<div class="fw-poi-title">${title}</div><div class="fw-boss-bar"><div class="fw-boss-fill" style="width:${pct}%"></div></div><div class="fw-poi-sub">${sub}</div>`;
    }
    return;
  }

  if (st.lastPoiKey !== 'none') {
    st.lastPoiKey = 'none';
    els.poiBanner.className = 'fw-poi-banner';
  }
}

export interface EncounterHudState {
  lastPromptKey: string;
  lastSquadKey: string;
  activeGroupId: number;
}

/** Updates contextual encounter interaction pill & compact top-left active squad strip. */
export function updateEncounterHud(
  sim: GameSimulation,
  promptBtn: HTMLButtonElement,
  squadStrip: HTMLElement,
  st: EncounterHudState
): void {
  const enc = sim.player.hp > 0 ? getInteractableEncounter(sim.encounters, sim.player.x, sim.player.y) : null;
  if (enc) {
    const pSp = getHeroDef(sim.heroId).species;
    const same = isSameClan(pSp, enc.leader.species);
    const key = `${enc.leader.groupId}:${enc.group.length}:${same}:${getLocale()}`;
    st.activeGroupId = enc.leader.groupId;
    if (st.lastPromptKey !== key) {
      st.lastPromptKey = key;
      const h = getHeroDef(enc.leader.heroId);
      const label = enc.group.length > 1
        ? t('enc.interact_multi', { name: t(h.nameKey), n: enc.group.length - 1 })
        : t('enc.interact_btn', { name: t(h.nameKey) });
      promptBtn.className = `fw-enc-prompt visible${same ? '' : ' rival'}`;
      promptBtn.innerHTML = `<img src="${h.portrait}" alt="${t(h.nameKey)}" /><span>${label}</span><span class="fw-enc-prompt-tag">${t(same ? 'enc.same_clan' : 'enc.enemy_clan')}</span>`;
    }
  } else if (st.lastPromptKey !== 'none') {
    st.lastPromptKey = 'none';
    st.activeGroupId = 0;
    promptBtn.className = 'fw-enc-prompt';
  }

  const allies = getAlliedPilots(sim.encounters);
  if (allies.length > 0) {
    const relBuff = computeSquadRelationBuffs(sim.relationships, sim.heroId, allies);
    const sKey = `${allies.map((a) => `${a.id}:${Math.round((a.hp / Math.max(1, a.maxHp)) * 20)}`).join(',')}:${relBuff.tier}:${getLocale()}`;
    if (st.lastSquadKey !== sKey) {
      st.lastSquadKey = sKey;
      squadStrip.className = 'fw-squad-strip visible';
      const matesHtml = allies.map((a) => {
        const h = getHeroDef(a.heroId);
        const pct = Math.max(0, Math.min(100, Math.round((a.hp / Math.max(1, a.maxHp)) * 100)));
        return `<div class="fw-squad-mate" title="${t(h.nameKey)}"><img src="${h.portrait}" alt="${t(h.nameKey)}" /><div class="fw-squad-hp"><i style="width:${pct}%"></i></div></div>`;
      }).join('');
      const buffPill = relBuff.tier !== 'none'
        ? `<span class="fw-squad-buff ${relBuff.tier}">${t(relBuff.tier === 'bonded' ? 'rel.hud_bonded' : 'rel.hud_trusted')}</span>`
        : '';
      squadStrip.innerHTML = `<span class="fw-squad-pill">${t('enc.squad_hud', { cur: 1 + allies.length, max: MAX_SQUAD_SIZE })}</span>${matesHtml}${buffPill}`;
    }
  } else if (st.lastSquadKey !== 'none') {
    st.lastSquadKey = 'none';
    squadStrip.className = 'fw-squad-strip';
    squadStrip.innerHTML = '';
  }
}

export function updateFlightGearHud(
  sim: GameSimulation,
  weldBtn: HTMLButtonElement,
  ammoBtn: HTMLButtonElement,
  st: { lastGearKey: string }
): void {
  const inv = sim.inventory;
  const isAtBase = sim.getDockContext().kind === 'base';
  const wk = inv.items.welding_kit ?? 0;
  const cd = isAtBase ? 0 : inv.weldCooldown;
  const cdTxt = cd > 0.05 ? `${cd.toFixed(1)}s` : '';
  const am = inv.equippedAmmo;
  const amQty = inv.items[am] ?? 0;
  const gKey = `${wk}:${cdTxt}:${am}:${amQty}:${getLocale()}`;
  if (st.lastGearKey === gKey) return;
  st.lastGearKey = gKey;

  weldBtn.className = `fw-gear-btn${wk <= 0 ? ' empty' : (cd > 0.05 ? ' cd' : '')}`;
  weldBtn.title = t('hud.weld_tip');
  weldBtn.innerHTML = `<img src="${ITEMS.welding_kit.icon}" alt="" /><span>${cd > 0.05 ? cdTxt : `x${wk}`}</span>`;

  const pct = Math.round((AMMO_DAMAGE_MULT[am] - 1) * 100);
  ammoBtn.className = `fw-gear-btn ammo${amQty <= 0 ? ' empty' : ''}`;
  ammoBtn.title = t('hud.ammo_tip');
  ammoBtn.style.borderColor = amQty <= 0 ? '' : ITEMS[am].accent;
  ammoBtn.innerHTML = `<img src="${ITEMS[am].icon}" alt="" /><span>${amQty}${pct > 0 && amQty > 0 ? ` +${pct}%` : ''}</span>`;
}

export function updateMiningPromptHud(sim: GameSimulation, btn: HTMLButtonElement, st: { lastMiningKey: string }): void {
  const s = sim.mining.station;
  const near = s && !sim.mining.mission && sim.player.hp > 0 && s.state !== 'active_raid' && s.state !== 'active_sweep' && Math.hypot(sim.player.x - s.x, sim.player.y - s.y) <= s.dockRadius + 60;
  const key = near && s ? `${s.id}:${s.state}:${getLocale()}` : 'none';
  if (st.lastMiningKey === key) return;
  st.lastMiningKey = key;
  if (!near || !s) { btn.className = 'fw-mining-prompt'; return; }
  const def = MINING_TIERS[s.tier];
  btn.className = `fw-mining-prompt visible${s.sameClan ? '' : ' rival'}`;
  btn.innerHTML = `<img src="${ITEMS[def.oreId].icon}" alt="" /><span>${t('mining.btn_dock', { tier: t(`mining.tier.${s.tier}`) })}</span><span class="fw-mining-prompt-tag">${t(s.state === 'looted' ? 'mining.looted_tag' : s.sameClan ? 'mining.allied_tag' : 'mining.rival_tag')}</span>`;
}
