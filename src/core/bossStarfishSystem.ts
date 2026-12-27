import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnEnemyBullet, spawnSparks, updateGenericBossDeath } from './enemyHelpers';

const ARM_COUNT = 5;
const ARM_STEP = (Math.PI * 2) / ARM_COUNT;

function spawnEnemyFlame(
  projPool: ObjectPool<PooledProjectile>, x: number, y: number, ang: number, dmg: number
): void {
  const p = projPool.acquire();
  if (!p) return;
  p.fromPlayer = false; p.kind = 'flamer';
  p.x = x; p.y = y; p.x0 = x; p.y0 = y; p.tx = x; p.ty = y;
  p.speed = 335; p.vx = Math.cos(ang) * p.speed; p.vy = Math.sin(ang) * p.speed;
  p.angle = ang; p.damage = dmg; p.radius = 9;
  p.life = 0; p.maxLife = 0.82; p.z = 1; p.vz = 0;
  p.targetId = 0; p.hitChecked = false; p.flybyDone = false;
}

/**
 * Iron Starfish ("Estrela-do-Mar de Ferro"):
 * - Spins continuously powered by 5 outer tip rockets, firing 5-arm spiral volleys.
 * - Periodically stops firing, winds up its spin (state 1), then rockets toward the
 *   player spinning furiously (state 2), dealing damage + heavy backward knockback.
 * - At 50% HP: all 5 brass arm cannons explode and convert into 5 rotating spiral
 *   flamethrowers (Phase 2).
 */
export function updateStarfishBoss(
  dt: number, e: PooledEnemy, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>, projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks, hitboxR: number
): void {
  if (updateGenericBossDeath(dt, e, enemyPool, cb)) return;

  e.hoverPhase += dt;
  e.recoil = Math.max(0, e.recoil - dt * 5.2);
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (!e.poiId && dist > 2600) { enemyPool.release(e); return; }
  const toPlayer = Math.atan2(dy, dx);

  // 50% HP Phase 2 Transformation: destroy all 5 arm cannons -> flamethrowers!
  if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true;
    cb.emitEvent({ type: 'boss_roar' });
    cb.emitEvent({ type: 'shake', mag: 11, dur: 0.45 });
    for (let k = 0; k < ARM_COUNT; k++) {
      const a = e.turretAngle - Math.PI * 0.5 + k * ARM_STEP;
      const cx = e.x + Math.cos(a) * 68;
      const cy = e.y + Math.sin(a) * 68;
      cb.spawnExplosion(cx, cy, 0.75);
      spawnSparks(cb, cx, cy, 7, '#ffae38', 70, 210);
    }
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 28, '#ff7828', 0.5, 210);
    cb.spawnFloat(e.x, e.y - 54, t('boss.starfish_p2'), '#ff9238');
  }

  // Ambient rocket sparks from spinning outer tips
  e.smokeTimer -= dt;
  if (e.smokeTimer <= 0) {
    e.smokeTimer = e.state === 2 ? 0.05 : 0.14;
    const tipAng = e.turretAngle - Math.PI * 0.5 + Math.floor(Math.random() * ARM_COUNT) * ARM_STEP;
    const tx = e.x + Math.cos(tipAng) * 90;
    const ty = e.y + Math.sin(tipAng) * 90;
    cb.spawnParticle('spark', tx, ty, Math.cos(tipAng) * 95, Math.sin(tipAng) * 95, e.state === 2 ? 4.2 : 3.0, e.phase2 ? '#ff6a28' : '#ffc858', 0.25);
  }

  // State 1: Stop firing, ramp up furious spin & lock charge trajectory
  if (e.state === 1) {
    e.timer -= dt;
    const p = clamp(1 - e.timer / 0.78, 0, 1);
    e.phase = 3 + p * 11;
    e.turretAngle += e.phase * dt;
    if (e.timer > 0.33 && player.hp > 0) {
      const curAng = Math.atan2(e.dashDirY, e.dashDirX);
      const nextAng = curAng + clamp(angleDiff(curAng, toPlayer), -3.5 * dt, 3.5 * dt);
      e.dashDirX = Math.cos(nextAng);
      e.dashDirY = Math.sin(nextAng);
      e.lockX = e.x + e.dashDirX * 540;
      e.lockY = e.y + e.dashDirY * 540;
    }
    if (e.timer <= 0) {
      e.state = 2;
      e.timer = 0.72;
      e.dashHitPlayer = false;
      cb.emitEvent({ type: 'dash_launch' });
      cb.emitEvent({ type: 'shake', mag: 6, dur: 0.2 });
    }
    return;
  }

  // State 2: High-speed spinning charge with heavy backward knockback
  if (e.state === 2) {
    e.phase = 18;
    e.turretAngle += e.phase * dt;
    const dashSpd = e.phase2 ? 600 : 540;
    e.x += e.dashDirX * dashSpd * dt;
    e.y += e.dashDirY * dashSpd * dt;
    e.timer -= dt;
    if (Math.random() < 0.45) {
      cb.spawnParticle('fire', e.x - e.dashDirX * 36, e.y - e.dashDirY * 36, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 12, '#ff8828', 0.28);
    }
    if (!e.dashHitPlayer && player.hp > 0 && dist < e.radius + hitboxR + 6) {
      e.dashHitPlayer = true;
      cb.damagePlayer(Math.round(24 * e.dmgMult));
      cb.applyKnockback(e.dashDirX * 540, e.dashDirY * 540);
      cb.emitEvent({ type: 'crunch_impact' });
      cb.emitEvent({ type: 'shake', mag: 11, dur: 0.32 });
      cb.spawnParticle('ring', player.x, player.y, 0, 0, 20, '#ffae42', 0.36, 120);
    }
    if (e.timer <= 0) {
      e.state = 3;
      e.timer = 0.55;
      e.vx = e.dashDirX * 320;
      e.vy = e.dashDirY * 320;
    }
    return;
  }

  // State 3: Deceleration recovery
  if (e.state === 3) {
    e.timer -= dt;
    e.phase = 6 * clamp(e.timer / 0.55, 0.28, 1);
    e.turretAngle += e.phase * dt;
    const damp = Math.pow(0.06, dt);
    e.vx *= damp; e.vy *= damp;
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.timer <= 0) {
      e.state = 0;
      e.abilityTimer = e.phase2 ? 3.8 : 4.6;
      e.timer = 0.35;
    }
    return;
  }

  // State 0: Smooth spinning orbit + 5-arm spiral cannon (P1) / flamethrowers (P2)
  const wantAngle = dist > 330 ? toPlayer : (dist < 245 ? toPlayer + Math.PI * 0.72 : toPlayer + Math.PI * 0.45);
  e.angle += clamp(angleDiff(e.angle, wantAngle) * 2.2, -1.6 * dt, 1.6 * dt);
  const spd = e.speed * (e.phase2 ? 1.15 : 1);
  e.x += Math.cos(e.angle) * spd * dt;
  e.y += Math.sin(e.angle) * spd * dt;

  e.phase = e.phase2 ? 2.15 : 1.65;
  e.turretAngle += e.phase * dt;

  // Body contact knockback if player flies directly into spinning hull
  if (player.hp > 0 && dist < e.radius + hitboxR - 4) {
    if (cb.damagePlayer(Math.round(15 * e.dmgMult))) {
      cb.applyKnockback((dx / dist) * 240, (dy / dist) * 240);
    }
  }

  // Phase 2 close-range direct flamethrower jet burn check
  if (e.phase2 && player.hp > 0 && dist > 44 && dist < 172) {
    for (let k = 0; k < ARM_COUNT; k++) {
      const a = e.turretAngle - Math.PI * 0.5 + k * ARM_STEP;
      if (Math.abs(angleDiff(toPlayer, a)) < 0.19) {
        cb.damagePlayer(Math.round(12 * e.dmgMult));
        break;
      }
    }
  }

  e.timer -= dt;
  if (e.timer <= 0 && player.hp > 0) {
    if (!e.phase2) {
      e.timer = 0.38;
      e.recoil = 1;
      const dmg = Math.round(13 * e.dmgMult);
      for (let k = 0; k < ARM_COUNT; k++) {
        const a = e.turretAngle - Math.PI * 0.5 + k * ARM_STEP;
        spawnEnemyBullet(projPool, e.x + Math.cos(a) * 76, e.y + Math.sin(a) * 76, a, 245, dmg, 6.5, 'orb');
      }
      cb.emitEvent({ type: 'shoot', weapon: 'cannon' });
    } else {
      e.timer = 0.11;
      const dmg = Math.round(11 * e.dmgMult);
      for (let k = 0; k < ARM_COUNT; k++) {
        const a = e.turretAngle - Math.PI * 0.5 + k * ARM_STEP;
        spawnEnemyFlame(projPool, e.x + Math.cos(a) * 76, e.y + Math.sin(a) * 76, a, dmg);
      }
    }
  }

  // Schedule next spinning charge
  e.abilityTimer -= dt;
  if (e.abilityTimer <= 0 && player.hp > 0) {
    e.state = 1;
    e.timer = 0.78;
    e.dashDirX = dx / dist;
    e.dashDirY = dy / dist;
    e.lockX = e.x + e.dashDirX * 540;
    e.lockY = e.y + e.dashDirY * 540;
    e.dashHitPlayer = false;
    cb.emitEvent({ type: 'dash_charge' });
  }
}
