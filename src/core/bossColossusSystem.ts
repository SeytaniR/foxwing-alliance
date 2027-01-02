import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import { COMBAT_BALANCE } from '../data/balance';
import type { FiniteWorldMap } from './worldGen';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnSparks, updateGenericBossDeath } from './enemyHelpers';

/**
 * Applies a bomb hit to the ground AA Colossus fortress, reducing its
 * segmented block health by 1 pip and activating Phase 2 at <= 50% blocks.
 */
export function applyColossusBombHit(
  e: PooledEnemy,
  cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void
): void {
  if (!e.active || e.defeated) return;
  e.pips = Math.max(0, e.pips - 1);
  e.hp = e.pips;
  e.flash = 1;
  cb.recordDamageDealt?.(100);
  if (e.pips > 0 && e.pips <= Math.ceil(e.maxPips * 0.5) && !e.phase2) {
    e.phase2 = true;
    cb.emitEvent({ type: 'boss_roar' });
    cb.emitEvent({ type: 'shake', mag: 9, dur: 0.35 });
    cb.spawnFloat(e.x, e.y - 68, t('boss.colossus_p2'), '#ff6e52');
  }
  if (e.pips <= 0) {
    e.defeated = true;
    e.deathTimer = 1.4;
    e.deathStep = 0;
    cb.spawnFloat(e.x, e.y - 56, t('boss.colossus_down'), '#ffd866');
    onKill(e.x, e.y, e.xpValue, e.rivetValue, true, e.isSupreme, e.kind);
  } else {
    cb.spawnFloat(e.x, e.y - 52, `-1 (${e.pips}/${e.maxPips})`, '#ffe078');
  }
}

function fireFlakAt(projPool: ObjectPool<PooledProjectile>, e: PooledEnemy, tx: number, ty: number, angle: number): void {
  const p = projPool.acquire();
  if (!p) return;
  p.fromPlayer = false; p.kind = 'flak';
  p.x = e.x; p.y = e.y; p.x0 = e.x; p.y0 = e.y;
  p.tx = tx; p.ty = ty; p.vx = 0; p.vy = 0; p.angle = angle;
  p.speed = 0; p.damage = Math.round(COMBAT_BALANCE.aaFlakDamage * 1.15 * e.dmgMult);
  p.radius = 16; p.life = 0; p.maxLife = 3.0; p.z = 0; p.vz = 0.92;
  p.targetId = 0; p.hitChecked = false; p.flybyDone = false;
}

/**
 * AA Colossus ("Fortaleza Terrestre Gigante"):
 * - Colossal tracked land-dreadnought moving strictly on dry land below the clouds.
 * - Alternates between Flak Barrage (state 0, hatch closed) and Reactor Hatch Open
 *   (state 1, fly overhead to drop bombs!).
 * - Segmented 6-block health bar damaged ONLY by player bombs & ground-strike skills.
 * - Phase 2 (<= 50% blocks): crimson searchlights + triple cross 3D flak salvos.
 */
export function updateColossusBoss(
  dt: number,
  e: PooledEnemy,
  player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks,
  world?: FiniteWorldMap
): void {
  if (updateGenericBossDeath(dt, e, enemyPool, cb, true)) return;

  e.recoil = Math.max(0, e.recoil - dt * 3.8);
  e.bombCooldown = Math.max(0, e.bombCooldown - dt);
  e.hoverPhase += dt;

  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (!e.poiId && dist > 2600) { enemyPool.release(e); return; }
  const toPlayer = Math.atan2(dy, dx);

  // Slow dreadnought crawl toward player while staying strictly on dry land
  e.turretAngle += clamp(angleDiff(e.turretAngle, toPlayer) * 2.4, -1.6 * dt, 1.6 * dt);
  let crawling = dist > 165 && player.hp > 0;
  if (crawling) {
    const turn = clamp(angleDiff(e.angle, toPlayer) * 1.1, -0.55 * dt, 0.55 * dt);
    const nextAng = e.angle + turn;
    if (world) {
      const lookX = e.x + Math.cos(nextAng) * 78;
      const lookY = e.y + Math.sin(nextAng) * 78;
      if (world.sample(lookX, lookY).elevation >= 0.50) {
        e.angle = nextAng;
        e.x += Math.cos(e.angle) * e.speed * dt;
        e.y += Math.sin(e.angle) * e.speed * dt;
      } else {
        const leftOk = world.sample(e.x + Math.cos(e.angle - 0.72) * 78, e.y + Math.sin(e.angle - 0.72) * 78).elevation >= 0.505;
        const rightOk = world.sample(e.x + Math.cos(e.angle + 0.72) * 78, e.y + Math.sin(e.angle + 0.72) * 78).elevation >= 0.505;
        if (leftOk) e.angle -= 0.75 * dt;
        else if (rightOk) e.angle += 0.75 * dt;
        else crawling = false;
      }
    } else {
      e.angle = nextAng;
      e.x += Math.cos(e.angle) * e.speed * dt;
      e.y += Math.sin(e.angle) * e.speed * dt;
    }
  }
  e.phase += dt * (crawling ? 58 : 12);
  e.smokeTimer -= dt;
  if (e.smokeTimer <= 0) {
    e.smokeTimer = crawling ? 0.16 : 0.28;
    const ca = Math.cos(e.angle); const sa = Math.sin(e.angle);
    const rx = -sa * 84; const ry = ca * 84;
    const bx = e.x - ca * 119; const by = e.y - sa * 119;
    cb.spawnParticle('smoke', bx + rx, by + ry, -ca * 22, -sa * 22, crawling ? 12 : 8.5, '#4c493e', 0.65);
    cb.spawnParticle('smoke', bx - rx, by - ry, -ca * 22, -sa * 22, crawling ? 12 : 8.5, '#4c493e', 0.65);
    if (Math.random() < (e.phase2 ? 0.95 : 0.72)) {
      const side = Math.random() < 0.5 ? -1 : 1;
      cb.spawnParticle('spark', bx - sa * side * 30, by + ca * side * 30, -ca * (95 + Math.random() * 65), -sa * (95 + Math.random() * 65), 3.8, e.phase2 ? '#ff6a28' : '#ffae38', 0.28);
    }
  }

  // Allow bombing whenever reactor hatch is open (state === 1)
  if (e.state === 1 && player.hp > 0 && dist <= 150 && e.bombCooldown <= 0) {
    e.bombCooldown = 1.15;
    const b = projPool.acquire();
    if (b) {
      b.fromPlayer = true; b.kind = 'bomb';
      b.x = player.x; b.y = player.y; b.x0 = player.x; b.y0 = player.y;
      b.tx = e.x; b.ty = e.y; b.vx = 0; b.vy = 0; b.angle = player.angle;
      b.speed = 0; b.damage = 1; b.radius = 16; b.life = 0; b.maxLife = 0.56;
      b.z = 1; b.vz = 0; b.targetId = e.id; b.hitChecked = false; b.flybyDone = false;
    }
    cb.spawnFloat(player.x, player.y - 26, 'BOMBA!', '#ffe27a');
    cb.emitEvent({ type: 'bomb_drop' });
  }

  // Cycle between Flak Barrage (hatch closed) and Hatch Open
  e.abilityTimer -= dt;
  if (e.state === 0) {
    e.timer -= dt;
    if (e.timer <= 0 && dist < 860 && player.hp > 0) {
      e.timer = e.phase2 ? 0.95 : 1.25;
      const lx = player.x + Math.cos(player.angle) * player.speed * 0.32;
      const ly = player.y + Math.sin(player.angle) * player.speed * 0.32;
      if (e.phase2) {
        const px = -Math.sin(player.angle) * 95;
        const py = Math.cos(player.angle) * 95;
        fireFlakAt(projPool, e, lx, ly, e.turretAngle);
        fireFlakAt(projPool, e, lx + px, ly + py, e.turretAngle + 0.14);
        fireFlakAt(projPool, e, lx - px, ly - py, e.turretAngle - 0.14);
      } else {
        fireFlakAt(projPool, e, lx, ly, e.turretAngle);
      }
      e.recoil = 1;
      cb.emitEvent({ type: 'aa_fire' });
      spawnSparks(cb, e.x, e.y, 6, '#ffd278', 45, 120);
    }
    if (e.abilityTimer <= 0) {
      e.state = 1;
      e.abilityTimer = 4.6;
      cb.spawnFloat(e.x, e.y - 46, t('boss.hatch_open'), '#ffda66');
      cb.spawnParticle('ring', e.x, e.y, 0, 0, 22, '#ffae42', 0.4, 96);
    }
  } else if (e.abilityTimer <= 0) {
    e.state = 0;
    e.abilityTimer = e.phase2 ? 3.4 : 4.0;
    e.timer = 0.4;
  }
}
