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
  [-82, -88],
  [-82,  88],
  [-146,  0]
];

function spawnNpcShot(
  projPool: ObjectPool<PooledProjectile>,
  fromPlayer: boolean,
  kind: PooledProjectile['kind'],
  x: number, y: number, ang: number, speed: number, dmg: number, radius: number, maxLife: number
): void {
  const pr = projPool.acquire();
  if (!pr) return;
  pr.fromPlayer = fromPlayer; pr.kind = kind;
  pr.x = x; pr.y = y; pr.x0 = x; pr.y0 = y; pr.tx = x; pr.ty = y;
  pr.angle = ang; pr.speed = speed;
  pr.vx = Math.cos(ang) * speed; pr.vy = Math.sin(ang) * speed;
  pr.damage = Math.max(1, Math.round(dmg)); pr.radius = radius;
  pr.life = 0; pr.maxLife = maxLife; pr.z = 1; pr.vz = 0;
  pr.targetId = 0; pr.hitChecked = false; pr.flybyDone = false;
}

function findAllyTarget(
  n: NpcPilot, enc: EncounterState, enemyPool: ObjectPool<PooledEnemy>, maxRange = 680
): { x: number; y: number } | null {
  let bx = 0; let by = 0; let bestD2 = maxRange * maxRange; let found = false;
  for (let i = 0; i < enemyPool.items.length; i++) {
    const e = enemyPool.items[i];
    if (!e.active || e.defeated || isGroundEnemy(e.kind) || e.hp <= 0) continue;
    const pt = getEnemyClosestPoint(e, n.x, n.y);
    const d2 = (pt.x - n.x) ** 2 + (pt.y - n.y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; bx = pt.x; by = pt.y; found = true; }
  }
  for (let i = 0; i < enc.pilots.length; i++) {
    const h = enc.pilots[i];
    if (h.stance !== 'hostile' || h.hp <= 0) continue;
    const d2 = (h.x - n.x) ** 2 + (h.y - n.y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; bx = h.x; by = h.y; found = true; }
  }
  return found ? { x: bx, y: by } : null;
}

function findHostileTarget(
  n: NpcPilot, enc: EncounterState, player: PlayerState
): { x: number; y: number } | null {
  let bx = player.x; let by = player.y; let bestD2 = player.hp > 0 ? (player.x - n.x) ** 2 + (player.y - n.y) ** 2 : Infinity;
  let found = player.hp > 0;
  for (let i = 0; i < enc.pilots.length; i++) {
    const a = enc.pilots[i];
    if (a.stance !== 'ally' || a.hp <= 0) continue;
    const d2 = (a.x - n.x) ** 2 + (a.y - n.y) ** 2;
    if (d2 < bestD2 * 0.85) { bestD2 = d2; bx = a.x; by = a.y; found = true; }
  }
  return found ? { x: bx, y: by } : null;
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

  const pCos = Math.cos(player.angle);
  const pSin = Math.sin(player.angle);
  const zone = getZoneAt(player.x, player.y, worldTier);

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
      if (n.dismissed) {
        desired = Math.atan2(n.y - player.y, n.x - player.x);
      } else if (dist > 460) {
        desired = Math.atan2(player.y - n.y, player.x - n.x) + Math.sin(n.strafePhase * 0.6) * 0.45;
      } else {
        desired = n.patrolAngle + Math.sin(n.strafePhase * 0.8) * 0.55;
      }
      const turn = clamp(angleDiff(n.angle, desired) * 2.2, -1.8, 1.8);
      n.angle += turn * dt;
      n.bank = lerp(n.bank, clamp(turn / 1.8, -1, 1), Math.min(1, dt * 8));
      const spd = n.dismissed ? 235 : 152;
      n.speed = lerp(n.speed, spd, Math.min(1, dt * 4));
      n.x += Math.cos(n.angle) * n.speed * dt;
      n.y += Math.sin(n.angle) * n.speed * dt;
      continue;
    }

    if (n.stance === 'ally') {
      const [ox, oy] = FORMATION_OFFSETS[n.formationSlot % FORMATION_OFFSETS.length];
      const sway = Math.sin(n.strafePhase * 1.4 + n.formationSlot * 2) * 14;
      const fx = player.x + pCos * ox - pSin * (oy + sway);
      const fy = player.y + pSin * ox + pCos * (oy + sway);
      const fd = Math.hypot(fx - n.x, fy - n.y);
      const desired = fd > 48 ? Math.atan2(fy - n.y, fx - n.x) : player.angle;
      const turn = clamp(angleDiff(n.angle, desired) * 4.8, -3.6, 3.6);
      n.angle += turn * dt;
      n.bank = lerp(n.bank, clamp(turn / 3.6, -1, 1), Math.min(1, dt * 9));
      const targetSpd = fd > 180 ? Math.max(280, player.speed * 1.45) : (fd > 56 ? Math.max(185, player.speed * 1.08) : Math.max(135, player.speed));
      n.speed = lerp(n.speed, targetSpd, Math.min(1, dt * 7));
      n.x += Math.cos(n.angle) * n.speed * dt;
      n.y += Math.sin(n.angle) * n.speed * dt;
      if (fd > 1200) { n.x = fx; n.y = fy; }

      const tgt = findAllyTarget(n, enc, enemyPool, 680);
      if (tgt && n.fireCd <= 0 && player.hp > 0) {
        const aim = Math.atan2(tgt.y - n.y, tgt.x - n.x);
        const f = n.build.slots.front;
        const dmgBase = Math.round(14 * (1 + (worldTier - 1) * 0.22) * relBuff.dmgMult);
        if (f === 'cannon') {
          spawnNpcShot(projPool, true, 'heavy', n.x + Math.cos(aim) * 26, n.y + Math.sin(aim) * 26, aim, 580, dmgBase * 1.8, 6.5, 1.2);
          n.fireCd = 0.56 / relBuff.fireRateMult;
        } else if (n.build.slots.side === 'tesla') {
          spawnNpcShot(projPool, true, 'lightning', n.x + Math.cos(aim) * 24, n.y + Math.sin(aim) * 24, aim, 630, dmgBase * 1.35, 6, 1.0);
          n.fireCd = 0.46 / relBuff.fireRateMult;
        } else {
          spawnNpcShot(projPool, true, 'tracer', n.x + Math.cos(aim) * 22, n.y + Math.sin(aim) * 22, aim + (Math.random() - 0.5) * 0.08, 700, dmgBase, 4, 1.0);
          n.fireCd = 0.28 / relBuff.fireRateMult;
        }
      } else if (!tgt && n.hp < n.maxHp) {
        n.hp = Math.min(n.maxHp, n.hp + dt * 2.4);
      }
      continue;
    }

    // hostile rival dogfight AI (airship_rival hunters also attack active Vault Airship!)
    if (dist > (n.missionTag ? 3400 : 2500)) { enc.pilots.splice(i, 1); continue; }
    const airship = n.missionTag === 'airship_rival' ? enemyPool.items.find((o) => o.active && !o.defeated && o.kind === 'vault_airship') : undefined;
    const tgt = airship && Math.hypot(airship.x - n.x, airship.y - n.y) < 920 ? { x: airship.x, y: airship.y, isAirship: true } : findHostileTarget(n, enc, player);
    if (tgt) {
      const td = Math.hypot(tgt.x - n.x, tgt.y - n.y);
      const toTgt = Math.atan2(tgt.y - n.y, tgt.x - n.x);
      const orbitOffset = td < 200 ? 1.55 : (td > 380 ? 0.22 : 0.92);
      const dirSign = (n.id % 2 === 0 ? 1 : -1);
      const desired = toTgt + dirSign * orbitOffset + Math.sin(n.strafePhase * 1.2) * 0.25;
      const turn = clamp(angleDiff(n.angle, desired) * 3.8, -2.9, 2.9);
      n.angle += turn * dt;
      n.bank = lerp(n.bank, clamp(turn / 2.9, -1, 1), Math.min(1, dt * 8));
      n.speed = lerp(n.speed, td > 420 ? (n.isRebel ? 265 : 245) : (n.isRebel ? 210 : 195), Math.min(1, dt * 5));
      n.x += Math.cos(n.angle) * n.speed * dt;
      n.y += Math.sin(n.angle) * n.speed * dt;

      if (n.fireCd <= 0 && td < 640 && Math.abs(angleDiff(n.angle, toTgt)) < 1.15) {
        const dmg = Math.round((11 + zone.ring * 2.5) * (1 + (worldTier - 1) * 0.25) * (n.isRebel ? 0.72 : 1));
        const kind: PooledProjectile['kind'] = n.build.slots.front === 'cannon' ? 'shell' : 'orb';
        const hitShip = 'isAirship' in tgt && tgt.isAirship && airship;
        spawnNpcShot(projPool, !!hitShip, hitShip ? 'heavy' : kind, n.x + Math.cos(toTgt) * 24, n.y + Math.sin(toTgt) * 24, toTgt + (Math.random() - 0.5) * 0.14, hitShip ? 480 : 340, hitShip ? Math.round(dmg * 0.65) : dmg, kind === 'shell' ? 6.5 : 5.5, 2.2);
        n.fireCd = kind === 'shell' ? (n.isRebel ? 1.25 : 1.05) : (n.isRebel ? 0.95 : 0.78);
      }
    }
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
