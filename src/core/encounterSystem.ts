import { angleDiff, clamp, lerp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import { isGroundEnemy } from '../data/enemies';
import { getHeroDef, type HeroId } from '../data/heroes';
import { getZoneAt } from '../data/worldZones';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { getEnemyClosestPoint, spawnSparks, type SimCallbacks } from './enemyHelpers';
import {
  createEncounterState,
  type EncounterState,
  type NpcPilot
} from './encounterTypes';
import {
  findNearestHostilePilot,
  getAlliedPilots,
  getInteractableEncounter,
  onPlayerReturnToBase,
  resetEncounters,
  spawnPilotEncounter
} from './encounterActions';
import {
  adjustClanRipple,
  adjustRelation,
  computeSquadRelationBuffs,
  REL_DELTA
} from './relationshipSystem';

export {
  computeSquadRelationBuffs,
  createEncounterState,
  findNearestHostilePilot,
  getAlliedPilots,
  getInteractableEncounter,
  onPlayerReturnToBase,
  resetEncounters,
  spawnPilotEncounter
};

import { stepAllyWingmanAi, stepPilotFlightAi, type AiNeighbor, type AiTarget } from './pilotAiBrain';
import { firePilotAiWeapons } from './pilotAiCombat';

/** Gently deepens relationship (+1) with every active wingman every 3 shared kills. */
export function recordAllyCombatKill(enc: EncounterState, rels: Record<string, number>, playerHeroId: HeroId): void {
  const allies = getAlliedPilots(enc);
  if (allies.length === 0) return;
  enc.allyKillProgress++;
  if (enc.allyKillProgress >= 3) {
    enc.allyKillProgress = 0;
    for (const a of allies) adjustRelation(rels, playerHeroId, a.heroId, REL_DELTA.allyKillMilestone);
  }
}

const FORMATION_OFFSETS: readonly [number, number][] = [
  [-92, -108],
  [-92,  108],
  [-168,   0]
];

function findAllyTarget(
  n: NpcPilot, enc: EncounterState, enemyPool: ObjectPool<PooledEnemy>, maxRange = 700
): AiTarget | null {
  let best: AiTarget | null = null;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < enemyPool.items.length; i++) {
    const e = enemyPool.items[i];
    if (!e.active || e.defeated || isGroundEnemy(e.kind) || e.hp <= 0) continue;
    const pt = getEnemyClosestPoint(e, n.x, n.y);
    const d2 = (pt.x - n.x) ** 2 + (pt.y - n.y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { x: pt.x, y: pt.y, vx: e.vx, vy: e.vy, radius: e.radius }; }
  }
  for (let i = 0; i < enc.pilots.length; i++) {
    const h = enc.pilots[i];
    if (h.stance !== 'hostile' || h.hp <= 0) continue;
    const d2 = (h.x - n.x) ** 2 + (h.y - n.y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = { x: h.x, y: h.y, vx: Math.cos(h.angle) * h.speed, vy: Math.sin(h.angle) * h.speed, radius: h.radius }; }
  }
  return best;
}

function findHostileTarget(
  n: NpcPilot, enc: EncounterState, player: PlayerState
): AiTarget | null {
  let best: AiTarget | null = player.hp > 0
    ? { x: player.x, y: player.y, vx: Math.cos(player.angle) * player.speed, vy: Math.sin(player.angle) * player.speed, radius: 22 }
    : null;
  let bestD2 = player.hp > 0 ? (player.x - n.x) ** 2 + (player.y - n.y) ** 2 : Infinity;
  for (let i = 0; i < enc.pilots.length; i++) {
    const a = enc.pilots[i];
    if (a.stance !== 'ally' || a.hp <= 0) continue;
    const d2 = (a.x - n.x) ** 2 + (a.y - n.y) ** 2;
    if (d2 < bestD2 * 0.85) { bestD2 = d2; best = { x: a.x, y: a.y, vx: Math.cos(a.angle) * a.speed, vy: Math.sin(a.angle) * a.speed, radius: a.radius }; }
  }
  return best;
}

export function updateEncounters(
  dt: number,
  enc: EncounterState,
  playerHeroId: HeroId,
  player: PlayerState,
  worldTier: number,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean) => void,
  rels: Record<string, number>
): void {
  const playerDist = Math.hypot(player.x, player.y);

  // 1. Natural encounter spawn timer outside Central Safe Base
  const hasActiveEnc = enc.pilots.some((n) => (n.stance === 'neutral' && !n.dismissed) || n.stance === 'hostile');
  if (player.hp > 0 && playerDist > 750 && !hasActiveEnc) {
    enc.spawnTimer -= dt;
    if (enc.spawnTimer <= 0) {
      enc.spawnTimer = 22 + Math.random() * 14;
      if (Math.random() < 0.55) {
        spawnPilotEncounter(enc, playerHeroId, player, worldTier, {}, cb, rels);
      }
    }
  }

  // 2. Squad base-return lifecycle & active wingman buffs
  for (let i = 0; i < enc.pilots.length; i++) {
    const n = enc.pilots[i];
    if (n.stance === 'ally' && playerDist >= 420) n.leftBase = true;
  }
  if (player.hp > 0 && playerDist < 360) {
    onPlayerReturnToBase(enc, cb, false, playerHeroId, rels);
  }
  const relBuff = computeSquadRelationBuffs(rels, playerHeroId, getAlliedPilots(enc));
  const zone = getZoneAt(player.x, player.y, worldTier);

  // Shared neighbor list for Boids anti-clumping separation
  const neighbors: AiNeighbor[] = [];
  if (player.hp > 0) neighbors.push({ id: -1, x: player.x, y: player.y, radius: 22 });
  for (let i = 0; i < enc.pilots.length; i++) {
    const p = enc.pilots[i];
    neighbors.push({ id: p.id, x: p.x, y: p.y, radius: p.radius });
  }

  // 3. Per-pilot flight & combat AI
  for (let i = enc.pilots.length - 1; i >= 0; i--) {
    const n = enc.pilots[i];
    n.flash = Math.max(0, n.flash - dt * 5);
    n.fireCd = Math.max(0, n.fireCd - dt);
    n.strafePhase += dt;
    const dist = Math.hypot(n.x - player.x, n.y - player.y);

    if (n.stance === 'neutral') {
      if (dist > 1950) { enc.pilots.splice(i, 1); continue; }
      let desired = n.patrolAngle;
      if (n.dismissed) desired = Math.atan2(n.y - player.y, n.x - player.x);
      else if (dist > 460) desired = Math.atan2(player.y - n.y, player.x - n.x) + Math.sin(n.strafePhase * 0.6) * 0.45;
      else desired = n.patrolAngle + Math.sin(n.strafePhase * 0.8) * 0.55;
      const turn = clamp(angleDiff(n.angle, desired) * 2.2, -1.8, 1.8);
      n.angle += turn * dt;
      n.bank = lerp(n.bank, clamp(turn / 1.8, -1, 1), Math.min(1, dt * 8));
      n.speed = lerp(n.speed, n.dismissed ? 235 : 152, Math.min(1, dt * 4));
      n.x += Math.cos(n.angle) * n.speed * dt;
      n.y += Math.sin(n.angle) * n.speed * dt;
      continue;
    }

    if (n.stance === 'ally') {
      const tgt = findAllyTarget(n, enc, enemyPool, 700);
      stepAllyWingmanAi(dt, n, player, tgt, neighbors, projPool, FORMATION_OFFSETS[n.formationSlot % FORMATION_OFFSETS.length], cb);
      const dmgBase = Math.round(14 * (1 + (worldTier - 1) * 0.22) * relBuff.dmgMult);
      firePilotAiWeapons(dt, n, n.build, player.hp > 0 ? tgt : null, projPool, {
        fromPlayer: true, allyShot: true, targetId: 0, baseDmg: dmgBase, friendlySpeedBoost: true, maxRange: 720, fireRateMult: relBuff.fireRateMult
      });
      if (!tgt && n.hp < n.maxHp) n.hp = Math.min(n.maxHp, n.hp + dt * 2.4);
      continue;
    }

    // Hostile rival / rebel / airship-hunter dogfight AI
    if (dist > (n.missionTag ? 3400 : 2500)) { enc.pilots.splice(i, 1); continue; }
    const airship = n.missionTag === 'airship_rival' ? enemyPool.items.find((o) => o.active && !o.defeated && o.kind === 'vault_airship') : undefined;
    const hitShip = !!(airship && Math.hypot(airship.x - n.x, airship.y - n.y) < 920);
    const tgt: AiTarget | null = hitShip && airship
      ? { x: airship.x, y: airship.y, vx: airship.vx, vy: airship.vy, radius: airship.radius }
      : findHostileTarget(n, enc, player);
    stepPilotFlightAi(dt, n, tgt, neighbors, projPool, (pr) => pr.fromPlayer, n.isRebel ? 228 : 220, cb);
    const dmgBase = Math.round((11 + zone.ring * 2.5) * (1 + (worldTier - 1) * 0.25) * (n.isRebel ? 0.72 : 1) * (hitShip ? 0.65 : 1));
    firePilotAiWeapons(dt, n, n.build, tgt, projPool, {
      fromPlayer: hitShip, allyShot: hitShip, targetId: 0, baseDmg: dmgBase, friendlySpeedBoost: hitShip, maxRange: 690
    });
  }

  // 4. Projectile collisions against NPC pilots
  const pItems = projPool.items;
  for (let i = 0; i < pItems.length; i++) {
    const pr = pItems[i];
    if (!pr.active || pr.kind === 'bomb' || pr.kind === 'flak') continue;
    for (let j = enc.pilots.length - 1; j >= 0; j--) {
      const n = enc.pilots[j];
      if (n.stance === 'neutral') continue;
      if (pr.fromPlayer && n.stance !== 'hostile') continue;
      if (!pr.fromPlayer && n.stance !== 'ally') continue;
      const hitR = n.radius + pr.radius;
      if ((pr.x - n.x) ** 2 + (pr.y - n.y) ** 2 > hitR * hitR) continue;

      const dmg = pr.fromPlayer ? pr.damage : Math.max(1, Math.round(pr.damage * 0.85));
      n.hp = Math.max(0, n.hp - dmg);
      n.flash = 0.9;
      if (pr.fromPlayer) {
        cb.recordDamageDealt?.(dmg);
        cb.emitEvent({ type: 'armor_hit' });
        if (Math.random() < 0.45) cb.spawnFloat(n.x, n.y - 18, `-${dmg}`, '#ffe8b0');
      }
      spawnSparks(cb, pr.x, pr.y, 4, pr.fromPlayer ? '#ffd27a' : '#ff8a70', 50, 150);
      projPool.release(pr);
      if (n.hp <= 0) {
        const name = t(getHeroDef(n.heroId).nameKey);
        cb.spawnExplosion(n.x, n.y, 1.2);
        if (n.stance === 'hostile') {
          if (n.isRebel) {
            cb.spawnFloat(n.x, n.y - 26, t('mining.rebel_down'), '#ffd866');
          } else {
            adjustRelation(rels, playerHeroId, n.heroId, REL_DELTA.rivalKilled);
            adjustClanRipple(rels, playerHeroId, n.species, [n.heroId], REL_DELTA.rivalKilledClanEcho);
            cb.spawnFloat(n.x, n.y - 26, t('enc.rival_down', { name }), '#ffd866');
          }
          onKill(n.x, n.y, n.xpValue, n.rivetValue, false);
        } else {
          adjustRelation(rels, playerHeroId, n.heroId, REL_DELTA.allyDowned);
          cb.spawnFloat(n.x, n.y - 26, t('enc.ally_down', { name }), '#ff7a64');
        }
        enc.pilots.splice(j, 1);
      }
      break;
    }
  }
}
