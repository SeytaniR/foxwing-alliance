import { t } from '../i18n';
import { getHeroDef, HEROES, type HeroId, type HeroSpecies } from '../data/heroes';
import { getZoneAt } from '../data/worldZones';
import {
  MINING_TIERS, MISSION_AREA_RADIUS, randInt, rollMiningRaidLoot, rollMiningTierForRing,
  STATION_DOCK_RADIUS, STATION_PARKING_PADS, STATION_RUNWAY_X, type MiningTier
} from '../data/miningStation';
import { ITEMS, type ItemId } from '../data/items';
import { buildNpcAircraftForHero } from './encounterTypes';
import { adjustClanRipple } from './relationshipSystem';
import { clearMiningMissionEntities, spawnRebelFighter, spawnRivalLooter, spawnStationRaidForces } from './miningCombat';
import type { MiningStation, ParkedFighter } from './miningTypes';
import { hasActiveBossOrMega, type SimCallbacks } from './enemyHelpers';
import type { GameSimulation } from './simulation';

const CLANS: readonly HeroSpecies[] = ['fox', 'wolf', 'eagle', 'owl'];

export function spawnMiningStation(
  sim: GameSimulation,
  opts?: { forceSameClan?: boolean; forceTier?: MiningTier; dist?: number }
): MiningStation {
  const p = sim.player;
  const pClan = getHeroDef(sim.heroId).species;
  const sameClan = opts?.forceSameClan !== undefined ? opts.forceSameClan : Math.random() < 0.42;
  const rivalClans = CLANS.filter((c) => c !== pClan);
  const clan: HeroSpecies = sameClan ? pClan : rivalClans[Math.floor(Math.random() * rivalClans.length)];
  const dist = opts?.dist ?? 560;
  const sx = p.x + Math.cos(p.angle) * dist;
  const sy = p.y + Math.sin(p.angle) * dist;
  const z = getZoneAt(sx, sy, sim.worldTier);
  const tier = opts?.forceTier ?? rollMiningTierForRing(z.ring);
  const def = MINING_TIERS[tier];

  // Clear previous idle/looted station if spawning a new one
  if (sim.mining.mission) failActiveMiningMission(sim, 'mining.failed_left');
  const clanHeroes = HEROES.filter((h) => h.species === clan);
  const parkedFighters: ParkedFighter[] = [];
  for (let i = 0; i < def.fighterCount; i++) {
    const h = clanHeroes[i % clanHeroes.length];
    const [ox, oy] = STATION_PARKING_PADS[i % STATION_PARKING_PADS.length];
    parkedFighters.push({
      id: sim.mining.nextFighterId++, heroId: h.id, build: buildNpcAircraftForHero(h.id),
      padIndex: i, x: sx + ox, y: sy + oy, takeoffT: 0, launched: false
    });
  }
  const qty = randInt(def.cargoMin, def.cargoMax);
  const station: MiningStation = {
    id: `ms_${sim.mining.nextStationId++}`, x: sx, y: sy, tier, clan, sameClan,
    dockRadius: STATION_DOCK_RADIUS, state: 'idle', drillAngle: 0, parkedFighters,
    cargoOffer: { qty, rewardRivets: qty * def.cargoRivetsPerOre },
    sweepOffer: { targetCount: def.sweepCount, rewardRivets: randInt(def.sweepRivets[0], def.sweepRivets[1]) }
  };
  sim.mining.station = station;
  sim.mining.discoveryTimer = 95;
  sim.mining.lastToast = { text: t('mining.discovered', { tier: t(`mining.tier.${tier}`) }), color: def.color, ttl: 3.4 };
  sim.events.push({ type: 'skill_fx', fx: 'tactical' });
  return station;
}

export function startTransportMission(sim: GameSimulation): boolean {
  const st = sim.mining.station;
  if (!st || !st.sameClan || st.state !== 'idle' || sim.mining.mission) return false;
  sim.recall.active = false; sim.recall.timer = 0;
  sim.mining.mission = {
    kind: 'transport', stationId: st.id, stationX: st.x, stationY: st.y, tier: st.tier, clan: st.clan,
    areaRadius: 0, cargoQty: st.cargoOffer.qty, rewardRivets: st.cargoOffer.rewardRivets,
    totalTargets: 0, remainingTargets: 0, ambushTimer: 6.5, oobPromptOpen: false, oobGraceTimer: 0
  };
  sim.mining.lastToast = { text: t('mining.hud_transport', { qty: st.cargoOffer.qty, ore: t(`item.${MINING_TIERS[st.tier].oreId}.name`) }), color: MINING_TIERS[st.tier].color, ttl: 2.8 };
  sim.events.push({ type: 'skill_fx', fx: 'buff' });
  return true;
}

export function startSweepMission(sim: GameSimulation): boolean {
  const st = sim.mining.station;
  if (!st || st.sameClan || st.state !== 'idle' || sim.mining.mission) return false;
  sim.recall.active = false; sim.recall.timer = 0;
  sim.clearEnemies(); clearMiningMissionEntities(sim.enemyPool, sim.encounters);
  const def = MINING_TIERS[st.tier];
  const poiId = `mining_sweep:${st.id}`;
  const total = st.sweepOffer.targetCount;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * Math.PI * 2;
    const d = 460 + (i % 2) * 210;
    const ex = st.x + Math.cos(a) * d; const ey = st.y + Math.sin(a) * d;
    if (i < 2) {
      spawnRebelFighter(sim.encounters, sim.heroId, sim.worldTier, ex, ey, a + Math.PI, 'sweep');
    } else {
      sim.spawnMiningEnemy('mining_drone', ex, ey, poiId, { hp: def.hpMult, dmg: def.dmgMult });
    }
  }
  st.state = 'active_sweep';
  sim.mining.mission = {
    kind: 'sweep', stationId: st.id, stationX: st.x, stationY: st.y, tier: st.tier, clan: st.clan,
    areaRadius: MISSION_AREA_RADIUS, cargoQty: 0, rewardRivets: st.sweepOffer.rewardRivets,
    totalTargets: total, remainingTargets: total, ambushTimer: 0, oobPromptOpen: false, oobGraceTimer: 0
  };
  sim.events.push({ type: 'boss_roar' });
  return true;
}

export function startRaidMission(sim: GameSimulation): boolean {
  const st = sim.mining.station;
  if (!st || st.sameClan || st.state !== 'idle' || sim.mining.mission) return false;
  sim.recall.active = false; sim.recall.timer = 0;
  sim.clearEnemies(); clearMiningMissionEntities(sim.enemyPool, sim.encounters);
  adjustClanRipple(sim.relationships, sim.heroId, st.clan, [], -12);
  const total = spawnStationRaidForces(st, (k, x, y, pid, m) => sim.spawnMiningEnemy(k, x, y, pid, m));
  st.state = 'active_raid';
  sim.mining.mission = {
    kind: 'raid', stationId: st.id, stationX: st.x, stationY: st.y, tier: st.tier, clan: st.clan,
    areaRadius: MISSION_AREA_RADIUS, cargoQty: 0, rewardRivets: 0,
    totalTargets: total, remainingTargets: total, ambushTimer: 0, oobPromptOpen: false, oobGraceTimer: 0
  };
  sim.events.push({ type: 'boss_roar' }, { type: 'shake', mag: 7, dur: 0.35 });
  return true;
}

export function failActiveMiningMission(sim: GameSimulation, reasonKey: string): void {
  const m = sim.mining.mission;
  if (!m) return;
  clearMiningMissionEntities(sim.enemyPool, sim.encounters, m.stationId);
  const st = sim.mining.station;
  if (st && st.id === m.stationId && (st.state === 'active_raid' || st.state === 'active_sweep')) {
    st.state = 'idle';
    for (const f of st.parkedFighters) { f.takeoffT = 0; f.launched = false; }
  }
  sim.mining.mission = null;
  sim.mining.oobPromptNeeded = false;
  sim.mining.lastToast = { text: t(reasonKey), color: '#ff5e4d', ttl: 3.4 };
  sim.events.push({ type: 'hit_player', shield: false });
}

export function returnToMissionArea(sim: GameSimulation): void {
  const m = sim.mining.mission;
  if (!m) return;
  m.oobPromptOpen = false;
  m.oobGraceTimer = 6.0;
  sim.player.angle = Math.atan2(m.stationY - sim.player.y, m.stationX - sim.player.x);
  sim.mining.oobPromptNeeded = false;
}

function stepParkedFighters(dt: number, st: MiningStation, sim: GameSimulation, cb: SimCallbacks): void {
  for (let i = 0; i < st.parkedFighters.length; i++) {
    const f = st.parkedFighters[i];
    if (f.launched || f.takeoffT <= 0) continue;
    f.takeoffT += dt * 0.58;
    const rx = st.x + STATION_RUNWAY_X;
    const fy = st.y + 125 - Math.min(1, f.takeoffT) * 290;
    f.x = rx; f.y = fy;
    if (f.takeoffT >= 1) {
      f.launched = true;
      spawnRebelFighter(sim.encounters, sim.heroId, sim.worldTier, f.x, f.y - 24, -Math.PI * 0.5, 'raid', st.clan, f.heroId, f.build);
      cb.spawnFloat(f.x, f.y - 34, t('mining.fighter_launch'), '#ffaa48');
      cb.emitEvent({ type: 'dash_launch' });
    }
  }
}

export function updateMiningSystem(dt: number, sim: GameSimulation, cb: SimCallbacks): void {
  const ms = sim.mining;
  const p = sim.player;
  if (ms.lastToast) {
    ms.lastToast.ttl -= dt;
    if (ms.lastToast.ttl <= 0) ms.lastToast = null;
  }

  // 1. Natural station discovery during exploration (only when no Boss/Mega Boss is active)
  const z = getZoneAt(p.x, p.y, sim.worldTier);
  const bossBusy = hasActiveBossOrMega(sim.enemyPool, sim.ascension.active, ms.mission?.kind);
  if (!ms.station && !ms.mission && !z.isSafe && !sim.pois.activePoiId && !bossBusy && p.hp > 0) {
    ms.discoveryTimer -= dt;
    if (ms.discoveryTimer <= 0) {
      if (Math.random() < 0.34) spawnMiningStation(sim, { dist: 720 });
      else ms.discoveryTimer = 38;
    }
  }

  const st = ms.station;
  if (st) {
    st.drillAngle += dt * (st.state === 'looted' ? 0 : st.state === 'active_raid' ? 1.8 : 0.72);
    stepParkedFighters(dt, st, sim, cb);
    if (!ms.mission && Math.hypot(p.x - st.x, p.y - st.y) > 5400) ms.station = null;
  }

  const m = ms.mission;
  if (!m) return;
  if (p.hp <= 0) { failActiveMiningMission(sim, 'mining.failed_dead'); return; }

  if (m.kind === 'transport') {
    const distBase = Math.hypot(p.x, p.y);
    if (distBase < 380) {
      p.rivets += m.rewardRivets; sim.sortie.rivetsEarned += m.rewardRivets;
      adjustClanRipple(sim.relationships, sim.heroId, m.clan, [], 5);
      ms.lastToast = { text: t('mining.complete_transport', { rivets: m.rewardRivets }), color: '#64f5a8', ttl: 3.8 };
      ms.mission = null;
      cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ffd866', 0.55, 160);
      sim.events.push({ type: 'level_up' });
      return;
    }
    m.ambushTimer -= dt;
    if (m.ambushTimer <= 0 && distBase > 680) {
      m.ambushTimer = 11 + Math.random() * 5;
      const toBase = Math.atan2(-p.y, -p.x);
      const ax = p.x + Math.cos(toBase) * 480; const ay = p.y + Math.sin(toBase) * 480;
      // Natural zone monster (can be flown past)
      sim.spawnEnemyAt('kamikaze', ax + (Math.random() - 0.5) * 140, ay + (Math.random() - 0.5) * 140, '');
      // 1-2 chasing weak rebel scouts
      const rebels = Math.random() < 0.45 ? 2 : 1;
      for (let i = 0; i < rebels; i++) {
        spawnRebelFighter(sim.encounters, sim.heroId, sim.worldTier, p.x - Math.cos(toBase) * 420 + (i - 0.5) * 90, p.y - Math.sin(toBase) * 420, toBase, 'rebel');
      }
      ms.lastToast = { text: t('mining.ambush_rebels'), color: '#ffae42', ttl: 2.5 };
      if (Math.random() < 0.45) {
        const looter = spawnRivalLooter(sim.encounters, sim.heroId, sim.relationships, sim.worldTier, p.x + Math.cos(toBase + 1.2) * 440, p.y + Math.sin(toBase + 1.2) * 440, toBase + Math.PI);
        if (looter) ms.lastToast = { text: t('mining.ambush_rival', { name: t(getHeroDef(looter.heroId).nameKey) }), color: '#ff5c48', ttl: 3.0 };
      }
    }
    return;
  }

  // Sweep / Raid mission: track 100% remaining targets + OOB perimeter
  const poiKey = `${m.kind === 'raid' ? 'mining_raid' : 'mining_sweep'}:${m.stationId}`;
  let rem = 0;
  for (const e of sim.enemyPool.items) if (e.active && !e.defeated && e.poiId === poiKey) rem++;
  for (const n of sim.encounters.pilots) if (n.stance === 'hostile' && n.missionTag === m.kind) rem++;
  if (m.kind === 'raid' && st) {
    for (const f of st.parkedFighters) if (!f.launched) rem++;
  }
  m.remainingTargets = rem;

  if (rem <= 0) {
    if (m.kind === 'sweep') {
      p.rivets += m.rewardRivets; sim.sortie.rivetsEarned += m.rewardRivets;
      adjustClanRipple(sim.relationships, sim.heroId, m.clan, [], 5);
      if (st && st.id === m.stationId) st.state = 'idle';
      ms.lastToast = { text: t('mining.complete_sweep', { rivets: m.rewardRivets }), color: '#64f5a8', ttl: 3.8 };
    } else {
      const loot = rollMiningRaidLoot(m.tier);
      p.rivets += loot.rivets; sim.sortie.rivetsEarned += loot.rivets;
      const parts: string[] = [];
      for (const [k, v] of Object.entries(loot.items)) {
        const id = k as ItemId; const n = v ?? 0;
        if (n > 0) { sim.inventory.items[id] = (sim.inventory.items[id] ?? 0) + n; parts.push(`+${n} ${t(ITEMS[id].nameKey)}`); }
      }
      if (st && st.id === m.stationId) st.state = 'looted';
      ms.lastLootSummary = loot;
      ms.lastToast = { text: `${t('mining.complete_raid', { rivets: loot.rivets })} · ${parts.slice(0, 3).join(', ')}`, color: '#ffd866', ttl: 4.5 };
    }
    ms.mission = null;
    sim.events.push({ type: 'level_up' }, { type: 'shake', mag: 7, dur: 0.3 });
    return;
  }

  m.oobGraceTimer = Math.max(0, m.oobGraceTimer - dt);
  const distSt = Math.hypot(p.x - m.stationX, p.y - m.stationY);
  if (distSt > m.areaRadius + 650) {
    failActiveMiningMission(sim, 'mining.failed_left');
  } else if (distSt > m.areaRadius && m.oobGraceTimer <= 0 && !m.oobPromptOpen) {
    m.oobPromptOpen = true;
    ms.oobPromptNeeded = true;
  }
}

export type { HeroId, MiningTier };
