import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnEnemyBullet, spawnSparks, updateGenericBossDeath } from './enemyHelpers';
import { BossHazardState, spawnToxicCloud } from './bossHazardPool';

/**
 * Checks whether an incoming projectile at (hitX, hitY) strikes one of the
 * Hive Empress's 3 rotating hexagonal shield plates.
 */
export function isBlockedByWaspShield(e: PooledEnemy, hitX: number, hitY: number): boolean {
  if (e.defeated) return false;
  const hitAng = Math.atan2(hitY - e.y, hitX - e.x);
  for (let k = 0; k < 3; k++) {
    const plateAng = e.turretAngle + k * ((Math.PI * 2) / 3);
    if (Math.abs(angleDiff(hitAng, plateAng)) <= 0.32) return true;
  }
  return false;
}

/**
 * Hive Empress ("Vespa-Rainha Mecânica"):
 * - Agile duelist weaving in a figure-8 while spinning 3 hexagonal shield plates.
 * - Fires 5-stinger fan volleys of fast emerald plasma needles.
 * - Locks onto the player and performs a high-speed royal dash.
 * - Phase 2 (< 50% HP): toxic aerial trail clouds + triple chained dashes.
 */
export function updateWaspQueenBoss(
  dt: number,
  e: PooledEnemy,
  player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  bossHazards: BossHazardState,
  cb: SimCallbacks,
  hitboxR: number
): void {
  if (updateGenericBossDeath(dt, e, enemyPool, cb)) return;

  e.phase += dt;
  e.hoverPhase += dt;
  e.turretAngle += dt * (e.phase2 ? 1.85 : 1.25); // 3 rotating hex shield plates

  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toPlayer = Math.atan2(dy, dx);

  // Phase 2 transition at 50% HP
  if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true;
    cb.emitEvent({ type: 'boss_roar' });
    cb.emitEvent({ type: 'shake', mag: 8, dur: 0.35 });
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 22, '#78ff5a', 0.45, 190);
    spawnSparks(cb, e.x, e.y, 16, '#9eff6e', 80, 220);
    cb.spawnFloat(e.x, e.y - 46, t('boss.wasp_p2'), '#8aff66');
  }

  // State 1: Dash telegraph lock-on
  if (e.state === 1) {
    e.timer -= dt;
    e.angle = Math.atan2(e.lockY - e.y, e.lockX - e.x);
    if (e.timer <= 0) {
      e.state = 2;
      e.timer = 0.52;
      e.dashHitPlayer = false;
      cb.emitEvent({ type: 'drone_launch' });
    }
    return;
  }

  // State 2: High-speed Royal Dash
  if (e.state === 2) {
    const dashSpd = e.phase2 ? 545 : 495;
    e.x += e.dashDirX * dashSpd * dt;
    e.y += e.dashDirY * dashSpd * dt;
    e.timer -= dt;
    if (e.phase2 && Math.random() < 0.16) {
      spawnToxicCloud(bossHazards, e.x, e.y, 50, 5.0, Math.round(7 * e.dmgMult));
    }
    if (!e.dashHitPlayer && player.hp > 0 && dist < e.radius + hitboxR) {
      e.dashHitPlayer = true;
      if (cb.damagePlayer(Math.round(18 * e.dmgMult), Math.round(4 * e.dmgMult))) {
        cb.applyKnockback(e.dashDirX * 260, e.dashDirY * 260);
      }
    }
    if (e.timer <= 0) {
      if (e.phase2 && e.nextAbility > 0 && player.hp > 0) {
        // Chain next dash in Phase 2 trio
        e.nextAbility -= 1;
        e.state = 1;
        e.timer = 0.36;
        const nd = Math.hypot(player.x - e.x, player.y - e.y) || 1;
        e.dashDirX = (player.x - e.x) / nd;
        e.dashDirY = (player.y - e.y) / nd;
        e.lockX = player.x + e.dashDirX * 140;
        e.lockY = player.y + e.dashDirY * 140;
        cb.emitEvent({ type: 'drone_arm' });
      } else {
        e.state = 0;
        e.abilityTimer = e.phase2 ? 2.6 : 3.2;
      }
    }
    return;
  }

  // State 0: Fast Figure-8 strafe around player + Stinger Fan volleys
  const targetOrbit = 285 + Math.sin(e.phase * 2.1) * 55;
  const orbitAngle = e.phase * 1.15;
  const tx = player.x + Math.cos(orbitAngle) * targetOrbit;
  const ty = player.y + Math.sin(orbitAngle * 2) * 145;
  const mdx = tx - e.x;
  const mdy = ty - e.y;
  const mAng = Math.atan2(mdy, mdx);
  e.angle += clamp(angleDiff(e.angle, mAng) * 6, -4.2 * dt, 4.2 * dt);
  const spd = Math.min(e.speed * (e.phase2 ? 1.16 : 1), Math.hypot(mdx, mdy) * 2.2);
  e.x += Math.cos(e.angle) * spd * dt;
  e.y += Math.sin(e.angle) * spd * dt;

  // Phase 2 toxic trail while weaving
  if (e.phase2) {
    e.dripTimer -= dt;
    if (e.dripTimer <= 0) {
      e.dripTimer = 0.72;
      spawnToxicCloud(bossHazards, e.x, e.y, 48, 5.2, Math.round(6 * e.dmgMult));
    }
  }

  // Stinger fan volley
  e.timer -= dt;
  if (e.timer <= 0 && player.hp > 0) {
    e.timer = e.phase2 ? 1.25 : 1.65;
    const count = e.phase2 ? 7 : 5;
    const spread = 0.16;
    const dmg = Math.round(13 * e.dmgMult);
    for (let i = 0; i < count; i++) {
      const a = toPlayer + (i - (count - 1) * 0.5) * spread;
      spawnEnemyBullet(projPool, e.x + Math.cos(a) * 26, e.y + Math.sin(a) * 26, a, e.phase2 ? 400 : 365, dmg, 6, 'orb');
    }
    cb.emitEvent({ type: 'shoot', weapon: 'gatling' });
  }

  // Schedule Royal Dash
  e.abilityTimer -= dt;
  if (e.abilityTimer <= 0 && player.hp > 0) {
    e.state = 1;
    e.timer = 0.55;
    e.nextAbility = e.phase2 ? 2 : 0; // 3 dashes in Phase 2, 1 in Phase 1
    e.dashDirX = dx / dist;
    e.dashDirY = dy / dist;
    e.lockX = player.x + e.dashDirX * 150;
    e.lockY = player.y + e.dashDirY * 150;
    cb.emitEvent({ type: 'drone_arm' });
  }
}
