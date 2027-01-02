import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { COMBAT_BALANCE } from '../data/balance';
import type { EnemyKind } from '../data/enemies';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { detonateKamikaze, SimCallbacks, spawnSparks } from './enemyHelpers';
import type { BossHazardState } from './bossHazardPool';
import { updateCrabBoss } from './bossCrabSystem';
import { updateCentipedeBoss } from './bossCentipedeSystem';
import { updateLeviathanBoss } from './bossLeviathanSystem';
import { updateWaspQueenBoss } from './bossWaspSystem';
import { updateColossusBoss } from './bossColossusSystem';
import { updateBeeQueenBoss, updateBeeWorker, updateHiveCarrierBoss } from './bossHiveSystem';
import { updateStarfishBoss } from './bossStarfishSystem';
import { updateMiningCrane, updateMiningDrone, updateMiningMothership } from './miningCombat';
import type { FiniteWorldMap } from './worldGen';

export { createEmptyEnemy, getEnemyClosestPoint, resetEnemy, spawnEnemyFromPool } from './enemyHelpers';
export { findDryLandSpawn, isDryLand } from './landPlacement';
export type { SimCallbacks } from './enemyHelpers';

function buildKamikazeCurve(e: PooledEnemy, player: PlayerState): void {
  const sx = e.x; const sy = e.y;
  const dx = player.x - sx; const dy = player.y - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist; const uy = dy / dist;
  const px = -uy; const py = ux;
  const endDist = clamp(dist + 145 + Math.random() * 55, 360, 560);
  const sign = Math.random() < 0.5 ? -1 : 1;
  const arc = (135 + Math.random() * 70) * sign;
  const ex = sx + ux * endDist - px * arc * 0.36;
  const ey = sy + uy * endDist - py * arc * 0.36;
  const mx = (sx + sx + ux * endDist) * 0.5;
  const my = (sy + sy + uy * endDist) * 0.5;
  e.sx = sx; e.sy = sy;
  e.cx = mx + px * arc; e.cy = my + py * arc;
  e.lockX = ex; e.lockY = ey;
}

export function updateEnemies(
  dt: number, player: PlayerState, enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>, bossHazards: BossHazardState, cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void, hitboxR: number,
  spawnMinion: (kind: EnemyKind, x: number, y: number, poiId: string) => PooledEnemy | null,
  world?: FiniteWorldMap
): void {
  const alive = player.hp > 0;
  const items = enemyPool.items;

  for (let i = 0; i < items.length; i++) {
    const e = items[i];
    if (!e.active) continue;
    e.flash = Math.max(0, e.flash - dt * 5);

    if (e.kind === 'crab') { updateCrabBoss(dt, e, player, enemyPool, projPool, cb, hitboxR); continue; }
    if (e.kind === 'centipede') { updateCentipedeBoss(dt, e, player, enemyPool, cb, hitboxR); continue; }
    if (e.kind === 'leviathan') { updateLeviathanBoss(dt, e, player, enemyPool, projPool, bossHazards, cb, hitboxR, spawnMinion); continue; }
    if (e.kind === 'wasp_queen') { updateWaspQueenBoss(dt, e, player, enemyPool, projPool, bossHazards, cb, hitboxR); continue; }
    if (e.kind === 'colossus') { updateColossusBoss(dt, e, player, enemyPool, projPool, cb, world); continue; }
    if (e.kind === 'hive_carrier') { updateHiveCarrierBoss(dt, e, player, enemyPool, projPool, cb, hitboxR, spawnMinion); continue; }
    if (e.kind === 'bee_queen') { updateBeeQueenBoss(dt, e, player, enemyPool, projPool, bossHazards, cb, hitboxR, spawnMinion); continue; }
    if (e.kind === 'bee_worker') { updateBeeWorker(dt, e, player, enemyPool, cb, hitboxR); continue; }
    if (e.kind === 'starfish') { updateStarfishBoss(dt, e, player, enemyPool, projPool, cb, hitboxR); continue; }
    if (e.kind === 'mining_drone') { updateMiningDrone(dt, e, player, projPool, cb); continue; }
    if (e.kind === 'mining_crane') { updateMiningCrane(dt, e, player, cb, hitboxR); continue; }
    if (e.kind === 'mining_mothership') { updateMiningMothership(dt, e, player, enemyPool, projPool, cb, spawnMinion); continue; }

    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);

    if (!e.poiId && dist > 1900) { enemyPool.release(e); continue; }

    if (e.kind === 'aa_turret') {
      e.recoil = Math.max(0, e.recoil - dt * 4.5);
      e.bombCooldown = Math.max(0, e.bombCooldown - dt);
      if (e.pips < e.maxPips) {
        e.smokeTimer -= dt;
        if (e.smokeTimer <= 0) {
          e.smokeTimer = 0.16;
          cb.spawnParticle('smoke', e.x + (Math.random() - 0.5) * 16, e.y + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, -18, 6.5, '#383838', 0.72);
          if (Math.random() < 0.45) spawnSparks(cb, e.x + (Math.random() - 0.5) * 12, e.y + (Math.random() - 0.5) * 12, 1, '#ff9a38', 25, 65);
        }
      }
      if (!alive) continue;

      const targetA = Math.atan2(dy, dx);
      e.turretAngle += clamp(angleDiff(e.turretAngle, targetA) * 3.2, -2.1 * dt, 2.1 * dt);

      if (dist <= 76 && e.bombCooldown <= 0) {
        e.bombCooldown = 1.35;
        const b = projPool.acquire();
        if (b) {
          b.fromPlayer = true; b.kind = 'bomb';
          b.x = player.x; b.y = player.y; b.x0 = player.x; b.y0 = player.y;
          b.tx = e.x; b.ty = e.y; b.vx = 0; b.vy = 0; b.angle = player.angle;
          b.speed = 0; b.damage = 1; b.radius = 12; b.life = 0; b.maxLife = 0.56;
          b.z = 1; b.vz = 0; b.targetId = e.id; b.hitChecked = false; b.flybyDone = false;
        }
        cb.spawnFloat(player.x, player.y - 24, 'BOMBA!', '#ffe27a');
        cb.emitEvent({ type: 'bomb_drop' });
      }

      if (dist < 640) {
        if (e.aimTimer > 0) {
          e.aimTimer -= dt;
          if (e.aimTimer <= 0) {
            const p = projPool.acquire();
            if (p) {
              const mx = e.x + Math.cos(e.turretAngle) * 20;
              const my = e.y + Math.sin(e.turretAngle) * 20;
              p.fromPlayer = false; p.kind = 'flak';
              p.x = mx; p.y = my; p.x0 = mx; p.y0 = my;
              p.tx = e.lockX; p.ty = e.lockY; p.vx = 0; p.vy = 0; p.angle = e.turretAngle;
              p.speed = 0; p.damage = Math.round(COMBAT_BALANCE.aaFlakDamage * e.dmgMult); p.radius = 14;
              p.life = 0; p.maxLife = 3.0; p.z = 0; p.vz = 0.96;
              p.targetId = 0; p.hitChecked = false; p.flybyDone = false;
            }
            e.recoil = 1;
            e.timer = 2.4 + Math.random() * 1.1;
            spawnSparks(cb, e.x + Math.cos(e.turretAngle) * 20, e.y + Math.sin(e.turretAngle) * 20, 6, '#ffd278', 45, 130);
            cb.spawnParticle('smoke', e.x + Math.cos(e.turretAngle) * 20, e.y + Math.sin(e.turretAngle) * 20, Math.cos(e.turretAngle) * 18, Math.sin(e.turretAngle) * 18, 7, '#383838', 0.45);
            cb.emitEvent({ type: 'aa_fire' });
          }
        } else {
          e.timer -= dt;
          if (e.timer <= 0) {
            e.aimTimer = 0.72;
            e.lockX = player.x + Math.cos(player.angle) * player.speed * 0.34;
            e.lockY = player.y + Math.sin(player.angle) * player.speed * 0.34;
          }
        }
      } else {
        e.aimTimer = 0;
      }
    } else if (e.kind === 'kamikaze') {
      e.timer += dt;
      if (e.state === 0) {
        const ax = e.cx - e.x; const ay = e.cy - e.y;
        const aDist = Math.hypot(ax, ay);
        if (aDist < 28 || e.timer > 1.15) {
          e.state = 1; e.timer = 0;
          buildKamikazeCurve(e, player);
          cb.emitEvent({ type: 'drone_arm' });
        } else {
          e.x += (ax / aDist) * 290 * dt;
          e.y += (ay / aDist) * 290 * dt;
          e.angle = Math.atan2(ay, ax);
        }
      } else if (e.state === 1) {
        const tx = 2 * (1 - 0.02) * (e.cx - e.sx) + 2 * 0.02 * (e.lockX - e.cx);
        const ty = 2 * (1 - 0.02) * (e.cy - e.sy) + 2 * 0.02 * (e.lockY - e.cy);
        e.angle = Math.atan2(ty, tx);
        if (e.timer >= 0.92) {
          e.state = 2; e.timer = 0;
          cb.emitEvent({ type: 'drone_launch' });
        }
      } else {
        const rawT = e.timer / 0.92;
        const t = clamp(rawT * rawT * 0.45 + rawT * 0.55, 0, 1);
        const u = 1 - t;
        e.x = u * u * e.sx + 2 * u * t * e.cx + t * t * e.lockX;
        e.y = u * u * e.sy + 2 * u * t * e.cy + t * t * e.lockY;
        const tx = 2 * u * (e.cx - e.sx) + 2 * t * (e.lockX - e.cx);
        const ty = 2 * u * (e.cy - e.sy) + 2 * t * (e.lockY - e.cy);
        e.angle = Math.atan2(ty, tx);

        if (Math.random() < 0.8) {
          cb.spawnParticle('smoke', e.x - Math.cos(e.angle) * 24, e.y - Math.sin(e.angle) * 24, -Math.cos(e.angle) * 40, -Math.sin(e.angle) * 40, 6 + Math.random() * 4, '#383838', 0.32);
        }
        if (alive && Math.hypot(player.x - e.x, player.y - e.y) < e.radius + hitboxR + 4) {
          detonateKamikaze(e, player, enemyPool, cb, onKill, true);
          continue;
        }
        if (rawT >= 1) {
          detonateKamikaze(e, player, enemyPool, cb, onKill, false);
        }
      }
    }
  }
}
