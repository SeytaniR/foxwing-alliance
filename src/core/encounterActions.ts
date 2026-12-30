import { t } from '../i18n';
import { getHeroDef, HERO_SPECIES, HEROES, type HeroId, type HeroSpecies } from '../data/heroes';
import { getZoneAt } from '../data/worldZones';
import type { PlayerState } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';
import {
  buildNpcAircraftForHero,
  type EncounterState,
  INTERACT_RANGE,
  isSameClan,
  MAX_SQUAD_SIZE,
  type NpcPilot
} from './encounterTypes';
import {
  adjustClanRipple,
  adjustRelation,
  getAllianceAcceptChance,
  getRelationScore,
  getRelationTier,
  REL_DELTA
} from './relationshipSystem';
import {
  AI_TIER_CONFIGS,
  computePilotAiLevel,
  createPilotAiRuntime,
  type AiLevel
} from '../data/pilotAiProfiles';

export function getAlliedPilots(enc: EncounterState): NpcPilot[] {
  return enc.pilots.filter((n) => n.stance === 'ally');
}

export function getInteractableEncounter(
  enc: EncounterState, px: number, py: number
): { leader: NpcPilot; group: NpcPilot[] } | null {
  let leader: NpcPilot | null = null;
  let bestD2 = INTERACT_RANGE * INTERACT_RANGE;
  for (let i = 0; i < enc.pilots.length; i++) {
    const n = enc.pilots[i];
    if (n.stance !== 'neutral' || n.dismissed) continue;
    const d2 = (n.x - px) ** 2 + (n.y - py) ** 2;
    if (d2 <= bestD2) { bestD2 = d2; leader = n; }
  }
  if (!leader) return null;
  const group = enc.pilots.filter((n) => n.stance === 'neutral' && !n.dismissed && n.groupId === leader!.groupId);
  return { leader, group: group.length > 0 ? group : [leader] };
}

export function findNearestHostilePilot(
  enc: EncounterState, x: number, y: number, maxRange = 780
): { pilot: NpcPilot; px: number; py: number } | null {
  let best: NpcPilot | null = null;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < enc.pilots.length; i++) {
    const n = enc.pilots[i];
    if (n.stance !== 'hostile' || n.hp <= 0) continue;
    const d2 = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = n; }
  }
  return best ? { pilot: best, px: best.x, py: best.y } : null;
}

export function spawnPilotEncounter(
  enc: EncounterState,
  playerHeroId: HeroId,
  player: PlayerState,
  worldTier: number,
  opts: { forceClan?: 'same' | 'enemy'; count?: number; dist?: number; aiLevel?: AiLevel; forceHostile?: boolean } = {},
  cb?: SimCallbacks,
  rels?: Record<string, number>
): NpcPilot[] {
  const playerSp = getHeroDef(playerHeroId).species;
  const wantSame = opts.forceClan === 'same'
    ? true
    : opts.forceClan === 'enemy'
      ? false
      : Math.random() < 0.45;

  const activeIds = new Set(enc.pilots.map((n) => n.heroId));
  activeIds.add(playerHeroId);

  let targetSpecies: HeroSpecies = playerSp;
  let candidates = HEROES.filter((h) => h.species === playerSp && !activeIds.has(h.id));
  if (!wantSame || candidates.length === 0) {
    const enemySpecies = HERO_SPECIES.filter((sp) => sp !== playerSp);
    targetSpecies = enemySpecies[Math.floor(Math.random() * enemySpecies.length)];
    candidates = HEROES.filter((h) => h.species === targetSpecies && !activeIds.has(h.id));
  }
  if (candidates.length === 0) return [];

  const desired = opts.count ?? (wantSame ? (Math.random() < 0.4 ? 2 : 1) : (Math.random() < 0.25 ? 3 : Math.random() < 0.55 ? 2 : 1));
  const count = Math.max(1, Math.min(desired, candidates.length));
  const picked: typeof candidates = [];
  const pool = [...candidates];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }

  const dist = opts.dist ?? 560;
  const baseAng = player.angle + (opts.dist ? 0 : (Math.random() - 0.5) * 0.7);
  const cx = player.x + Math.cos(baseAng) * dist;
  const cy = player.y + Math.sin(baseAng) * dist;
  const patrolAng = Math.atan2(player.y - cy, player.x - cx) + (opts.dist ? 0.55 : (Math.random() < 0.5 ? 0.5 : -0.5));
  const perpX = -Math.sin(patrolAng);
  const perpY = Math.cos(patrolAng);
  const groupId = enc.nextGroupId++;
  const zone = getZoneAt(player.x, player.y, worldTier);
  const aiLevel = opts.aiLevel ?? computePilotAiLevel(zone.ring, worldTier, player.pilotLevel, false);
  const tierMult = AI_TIER_CONFIGS[aiLevel].hpMult;
  const maxHp = Math.round(Math.max(115, Math.round(Math.max(player.maxHp, 150) * (0.9 + zone.ring * 0.18))) * tierMult);
  const xpValue = Math.round((65 + zone.enemyLevel * 8 + (worldTier - 1) * 30) * (0.8 + aiLevel * 0.16));
  const rivetValue = 3 + zone.ring * 2 + (worldTier - 1) * 2 + Math.max(0, aiLevel - 2);
  const ambush = !!opts.forceHostile || picked.some((h) => getRelationScore(rels, playerHeroId, h.id) <= -45);
  const spawned: NpcPilot[] = [];

  for (let i = 0; i < picked.length; i++) {
    const h = picked[i];
    const sideOff = (i - (picked.length - 1) * 0.5) * 116;
    const backOff = Math.abs(i - (picked.length - 1) * 0.5) * 52;
    const id = enc.nextId++;
    const n: NpcPilot = {
      id,
      groupId,
      heroId: h.id,
      species: h.species,
      stance: ambush ? 'hostile' : 'neutral',
      dismissed: false,
      leftBase: Math.hypot(player.x, player.y) >= 420,
      build: buildNpcAircraftForHero(h.id),
      x: cx + perpX * sideOff - Math.cos(patrolAng) * backOff,
      y: cy + perpY * sideOff - Math.sin(patrolAng) * backOff,
      angle: patrolAng,
      speed: Math.max(145, Math.min(220, player.speed * 0.8)),
      bank: 0,
      hp: maxHp,
      maxHp,
      radius: 26,
      flash: 0,
      fireCd: 0.4 + Math.random() * 0.3,
      strafePhase: Math.random() * Math.PI * 2,
      patrolAngle: patrolAng,
      xpValue,
      rivetValue,
      formationSlot: 0,
      aiLevel,
      ai: createPilotAiRuntime(id, h.id, aiLevel, false)
    };
    enc.pilots.push(n);
    spawned.push(n);
  }

  if (cb && spawned.length > 0) {
    const leaderName = t(getHeroDef(spawned[0].heroId).nameKey);
    const same = isSameClan(playerSp, targetSpecies);
    if (ambush) {
      cb.spawnFloat(player.x, player.y - 46, t('enc.ambush_hostile', { name: leaderName }), '#ff5248');
      cb.emitEvent({ type: 'turret_lock' });
    } else {
      cb.spawnFloat(player.x, player.y - 46, t(same ? 'enc.spotted_same' : 'enc.spotted_rival', { name: leaderName }), same ? '#68ffd2' : '#ffbe55');
      cb.emitEvent({ type: 'skill_fx', fx: 'tactical' });
    }
  }
  return spawned;
}

export function resolveOfferTeam(
  enc: EncounterState, groupId: number, playerHeroId: HeroId, player: PlayerState,
  cb?: SimCallbacks, rels?: Record<string, number>
): { outcome: 'joined' | 'refused' | 'full'; joinedCount: number } {
  const group = enc.pilots.filter((n) => n.groupId === groupId && n.stance === 'neutral');
  if (group.length === 0) return { outcome: 'refused', joinedCount: 0 };

  const currentAllies = getAlliedPilots(enc);
  const slotsLeft = (MAX_SQUAD_SIZE - 1) - currentAllies.length;
  if (slotsLeft <= 0) return { outcome: 'full', joinedCount: 0 };

  const sameClan = isSameClan(getHeroDef(playerHeroId).species, group[0].species);
  const minScore = Math.min(...group.map((n) => getRelationScore(rels, playerHeroId, n.heroId)));
  const accepted = Math.random() < getAllianceAcceptChance(sameClan, minScore);

  if (!accepted) {
    for (const n of group) {
      n.stance = 'hostile'; n.dismissed = false;
      if (rels) adjustRelation(rels, playerHeroId, n.heroId, REL_DELTA.rivalRefused);
    }
    cb?.spawnFloat(group[0].x, group[0].y - 34, t('enc.rival_hostile'), '#ff584a');
    cb?.emitEvent({ type: 'turret_lock' });
    return { outcome: 'refused', joinedCount: 0 };
  }

  const usedSlots = new Set(currentAllies.map((a) => a.formationSlot));
  let joined = 0;
  for (let i = 0; i < group.length; i++) {
    const n = group[i];
    if (joined < slotsLeft) {
      let slot = 0;
      while (usedSlots.has(slot) && slot < 3) slot++;
      usedSlots.add(slot);
      n.stance = 'ally';
      n.dismissed = false;
      n.formationSlot = slot;
      n.leftBase = Math.hypot(player.x, player.y) >= 420;
      const tier = getRelationTier(getRelationScore(rels, playerHeroId, n.heroId));
      if (tier === 'trusted' || tier === 'bonded') {
        n.aiLevel = Math.min(5, n.aiLevel + 1) as AiLevel;
        n.ai.level = n.aiLevel;
      }
      if (rels) adjustRelation(rels, playerHeroId, n.heroId, sameClan ? REL_DELTA.joinSameClan : REL_DELTA.joinRival);
      cb?.spawnParticle('ring', n.x, n.y, 0, 0, 18, '#58ffd2', 0.45, 72);
      cb?.spawnFloat(n.x, n.y - 30, t('enc.ally_joined', { name: t(getHeroDef(n.heroId).nameKey) }), '#7affdf');
      joined++;
    } else {
      n.dismissed = true;
    }
  }
  cb?.emitEvent({ type: 'skill_fx', fx: 'heal' });
  return { outcome: 'joined', joinedCount: joined };
}

export function resolveThreaten(
  enc: EncounterState, groupId: number, _player: PlayerState,
  cb?: SimCallbacks, playerHeroId?: HeroId, rels?: Record<string, number>
): void {
  const group = enc.pilots.filter((n) => n.groupId === groupId && n.stance === 'neutral');
  for (const n of group) {
    n.stance = 'hostile'; n.dismissed = false;
    if (rels && playerHeroId) adjustRelation(rels, playerHeroId, n.heroId, REL_DELTA.threaten);
  }
  if (group.length > 0) {
    if (rels && playerHeroId) {
      adjustClanRipple(rels, playerHeroId, group[0].species, group.map((g) => g.heroId), REL_DELTA.threatenClanEcho);
    }
    cb?.spawnFloat(group[0].x, group[0].y - 34, t('enc.rival_hostile'), '#ff584a');
    cb?.emitEvent({ type: 'turret_lock' });
  }
}

export function resolveDismiss(
  enc: EncounterState, groupId: number, playerHeroId?: HeroId, rels?: Record<string, number>
): void {
  for (const n of enc.pilots) {
    if (n.groupId === groupId && n.stance === 'neutral') {
      n.dismissed = true;
      if (rels && playerHeroId) adjustRelation(rels, playerHeroId, n.heroId, REL_DELTA.dismissPeaceful);
    }
  }
}

export function onPlayerReturnToBase(
  enc: EncounterState, cb?: SimCallbacks, forceAll = false,
  playerHeroId?: HeroId, rels?: Record<string, number>
): void {
  let removed = 0;
  for (let i = enc.pilots.length - 1; i >= 0; i--) {
    const n = enc.pilots[i];
    if (n.stance === 'ally' && (forceAll || n.leftBase)) {
      if (rels && playerHeroId) adjustRelation(rels, playerHeroId, n.heroId, REL_DELTA.baseReturnBonus);
      cb?.spawnParticle('ring', n.x, n.y, 0, 0, 14, '#7af2ff', 0.42, 64);
      enc.pilots.splice(i, 1);
      removed++;
    }
  }
  if (removed > 0 && cb) {
    cb.spawnFloat(0, -52, t('enc.disband_base'), '#8ef4ff');
  }
}

export function resetEncounters(enc: EncounterState): void {
  enc.pilots.length = 0;
  enc.spawnTimer = 18;
  enc.allyKillProgress = 0;
}
