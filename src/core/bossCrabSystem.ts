import { angleDiff, clamp, lerp } from './math';
import { ObjectPool } from './pool';
import { COMBAT_BALANCE } from '../data/balance';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnEnemyBullet, spawnSparks } from './enemyHelpers';

// Crab state constants matching prototype:
// 0=IDLE, 1=CHARGE_DASH, 2=DASHING, 3=DASH_COOLDOWN,
// 4=HOOK_WINDUP, 5=HOOK_FLYING, 6=HOOK_REELING, 7=HOOK_RETRACT
export const CRAB_IDLE = 0;
export const CRAB_CHARGE_DASH = 1;
export const CRAB_DASHING = 2;
export const CRAB_DASH_CD = 3;
export const CRAB_HOOK_WINDUP = 4;
export const CRAB_HOOK_FLYING = 5;
export const CRAB_HOOK_REELING = 6;
export const CRAB_HOOK_RETRACT = 7;

const HOOK_MAX_RANGE = 470;
const HOOK_SPEED = 590;
const HOOK_RETRACT_SPEED = 640;
const HOOK_REEL_SPEED = 430;
const HOOK_RADIUS = 17;

export function updateCrabBoss(
  dt: number, e: PooledEnemy, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>, projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks, hitboxR: number
): void {
  e.hoverPhase += dt;
  e.recoil = Math.max(0, e.recoil - dt * 28);

  if (e.defeated) {
    e.deathTimer -= dt;
    e.deathStep -= dt;
    if (e.deathStep <= 0 && e.deathTimer > 0.15) {
      e.deathStep = 0.22;
      cb.spawnExplosion(e.x + (Math.random() - 0.5) * 92, e.y + (Math.random() - 0.5) * 92, 0.85 + Math.random() * 0.4);
      cb.emitEvent({ type: 'shake', mag: 9, dur: 0.25 });
    }
    if (e.deathTimer <= 0) {
      player.hooked = false;
      enemyPool.release(e);
    }
    return;
  }

  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toPlayer = Math.atan2(dy, dx);

  if (e.hp < e.maxHp * 0.42) {
    e.smokeTimer += dt;
    if (e.smokeTimer > 0.11) {
      e.smokeTimer = 0;
      cb.spawnParticle('smoke', e.x + (Math.random() - 0.5) * 56, e.y + (Math.random() - 0.5) * 56, (Math.random() - 0.5) * 28, -25 - Math.random() * 20, 10 + Math.random() * 6, '#383838', 0.78);
    }
  }

  // Supreme Sovereign Phase 2 Fury transition at 50% HP
  if (e.isSupreme && !e.phase2 && e.hp < e.maxHp * 0.5) {
    e.phase2 = true;
    cb.spawnExplosion(e.x, e.y, 1.5);
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 26, '#ffd258', 0.55, 280);
    cb.spawnFloat(e.x, e.y - 54, 'FASE 2 · FÚRIA!', '#ff6644');
    cb.emitEvent({ type: 'shake', mag: 12, dur: 0.4 });
  }

  // 1. Slow-rotating top artillery cannon + live guided laser trajectory
  const turretSpd = e.state === CRAB_DASHING ? 0.22 : (e.turretLockTimer > 0 ? 0.28 : (e.isSupreme && e.phase2 ? 0.85 : 0.62));
  const tDiff = angleDiff(e.turretAngle, toPlayer);
  e.turretAngle += clamp(tDiff, -turretSpd * dt, turretSpd * dt);

  if (e.state !== CRAB_HOOK_REELING && e.state !== CRAB_CHARGE_DASH && e.state !== CRAB_DASHING) {
    e.turretCooldown -= dt;
    if (e.turretCooldown <= 0.72 && e.turretCooldown > 0 && Math.abs(tDiff) < 0.48 && dist < 820) {
      e.turretLockTimer = e.turretCooldown;
      if (!e.turretLockBeeped) { e.turretLockBeeped = true; cb.emitEvent({ type: 'turret_lock' }); }
    } else if (e.turretCooldown > 0.72) {
      e.turretLockTimer = 0;
    }
    if (e.turretCooldown <= 0 && dist < 880 && player.hp > 0) {
      const mx = e.x + Math.cos(e.turretAngle) * 58;
      const my = e.y + Math.sin(e.turretAngle) * 58;
      e.recoil = 11;
      spawnEnemyBullet(projPool, mx, my, e.turretAngle, 420, Math.round(COMBAT_BALANCE.crabShellDamage * e.dmgMult), 9.5, 'shell');
      for (const off of [-0.34, -0.17, 0.17, 0.34]) {
        spawnEnemyBullet(projPool, mx, my, e.turretAngle + off, 285, Math.round(12 * e.dmgMult), 7.2, 'orb');
      }
      if (e.isSupreme) {
        const ringN = e.phase2 ? 14 : 10;
        const orbDmg = Math.round(12 * e.dmgMult);
        for (let i = 0; i < ringN; i++) {
          const ang = (i / ringN) * Math.PI * 2 + e.hoverPhase * 0.6;
          spawnEnemyBullet(projPool, e.x, e.y, ang, e.phase2 ? 270 : 235, orbDmg, 7.6, 'orb');
        }
      }
      spawnSparks(cb, mx, my, 8, '#ffd478', 80, 220);
      cb.spawnParticle('smoke', mx, my, Math.cos(e.turretAngle) * 35, Math.sin(e.turretAngle) * 35, 9, '#383838', 0.45);
      cb.emitEvent({ type: 'shake', mag: 4.2, dur: 0.16 });
      cb.emitEvent({ type: 'cannon_boom' });
      e.turretCooldown = e.isSupreme ? (e.phase2 ? 1.75 : 2.1) : 2.65;
      e.turretLockTimer = 0; e.turretLockBeeped = false;
    }
  } else {
    e.turretLockTimer = 0; e.turretLockBeeped = false;
  }

  // 2. Hull state machine: Idle hover, Rocket Dash, Mechanical Grappling Hook
  switch (e.state) {
    case CRAB_IDLE: {
      e.angle += clamp(angleDiff(e.angle, toPlayer), -0.75 * dt, 0.75 * dt);
      let moveSpd = 0;
      if (dist > 385) moveSpd = 108;
      else if (dist > 340) moveSpd = 68;
      else if (dist < 190) moveSpd = 32;
      if (dist > 620) moveSpd = 190;
      e.vx = lerp(e.vx, Math.cos(e.angle) * moveSpd, Math.min(1, dt * 3));
      e.vy = lerp(e.vy, Math.sin(e.angle) * moveSpd, Math.min(1, dt * 3));
      e.x += e.vx * dt; e.y += e.vy * dt;

      e.abilityTimer -= dt;
      if (e.abilityTimer <= 0 && dist < 760 && player.hp > 0) {
        if (e.nextAbility === 0) {
          e.state = CRAB_HOOK_WINDUP; e.timer = 0.58;
          const leadT = clamp(dist / HOOK_SPEED, 0.1, 0.42);
          const px = player.x + Math.cos(player.angle) * player.speed * leadT * 0.45;
          const py = player.y + Math.sin(player.angle) * player.speed * leadT * 0.45;
          e.hookAngle = Math.atan2(py - e.y, px - e.x);
          e.angle = e.hookAngle;
          e.nextAbility = 1;
          cb.emitEvent({ type: 'hook_windup' });
        } else {
          e.state = CRAB_CHARGE_DASH; e.timer = 1.18;
          e.dashDirX = dx / dist; e.dashDirY = dy / dist; e.dashHitPlayer = false;
          e.nextAbility = 0;
          cb.emitEvent({ type: 'dash_charge' });
        }
      }
      break;
    }
    case CRAB_CHARGE_DASH: {
      e.timer -= dt;
      if (e.timer > 0.42) {
        e.angle += clamp(angleDiff(e.angle, toPlayer), -3.2 * dt, 3.2 * dt);
        e.dashDirX = Math.cos(e.angle); e.dashDirY = Math.sin(e.angle);
      }
      e.vx = lerp(e.vx, -e.dashDirX * 26, Math.min(1, dt * 5));
      e.vy = lerp(e.vy, -e.dashDirY * 26, Math.min(1, dt * 5));
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (Math.random() < 0.65) spawnSparks(cb, e.x - e.dashDirX * 52 + (Math.random() - 0.5) * 44, e.y - e.dashDirY * 52 + (Math.random() - 0.5) * 44, 1, '#ff9c38', 30, 90);
      if (e.timer <= 0) {
        e.state = CRAB_DASHING; e.timer = 0.72;
        cb.emitEvent({ type: 'shake', mag: 5.5, dur: 0.28 });
        cb.emitEvent({ type: 'dash_launch' });
      }
      break;
    }
    case CRAB_DASHING: {
      e.timer -= dt;
      e.vx = e.dashDirX * 560; e.vy = e.dashDirY * 560;
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (Math.random() < 0.85) {
        cb.spawnParticle('smoke', e.x - e.dashDirX * 68 + (Math.random() - 0.5) * 24, e.y - e.dashDirY * 68 + (Math.random() - 0.5) * 24, -e.dashDirX * 60, -e.dashDirY * 60, 9 + Math.random() * 6, '#383838', 0.42);
      }
      if (!e.dashHitPlayer && player.hp > 0 && dist < e.radius + hitboxR + 10) {
        e.dashHitPlayer = true;
        const dmg = Math.round(26 * e.dmgMult);
        if (cb.damagePlayer(dmg)) {
          cb.spawnFloat(player.x, player.y - 24, `INVESTIDA! -${dmg}`, '#ff8c42');
          cb.applyKnockback(e.dashDirX * 420, e.dashDirY * 420);
          cb.emitEvent({ type: 'shake', mag: 11, dur: 0.35 });
        }
      }
      if (e.timer <= 0) { e.state = CRAB_DASH_CD; e.timer = 0.95; }
      break;
    }
    case CRAB_DASH_CD: {
      e.timer -= dt;
      const damp = Math.pow(0.08, dt); e.vx *= damp; e.vy *= damp;
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (Math.random() < 0.35) cb.spawnParticle('smoke', e.x + (Math.random() - 0.5) * 38, e.y + (Math.random() - 0.5) * 38, 0, -25, 7, '#383838', 0.5);
      if (e.timer <= 0) { e.state = CRAB_IDLE; e.abilityTimer = 2.6 + Math.random() * 0.8; }
      break;
    }
    case CRAB_HOOK_WINDUP: {
      e.timer -= dt; e.vx *= 0.86; e.vy *= 0.86; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.timer <= 0) {
        e.state = CRAB_HOOK_FLYING;
        e.hookX = e.x + Math.cos(e.hookAngle) * 58;
        e.hookY = e.y + Math.sin(e.hookAngle) * 58;
        e.hookVx = Math.cos(e.hookAngle) * HOOK_SPEED;
        e.hookVy = Math.sin(e.hookAngle) * HOOK_SPEED;
        e.hookCaught = false;
        cb.emitEvent({ type: 'hook_launch' });
      }
      break;
    }
    case CRAB_HOOK_FLYING: {
      e.hookX += e.hookVx * dt; e.hookY += e.hookVy * dt;
      const hDist = Math.hypot(e.hookX - e.x, e.hookY - e.y);
      const pDist = Math.hypot(player.x - e.hookX, player.y - e.hookY);
      if (player.hp > 0 && player.invuln <= 0 && !player.godMode && pDist < HOOK_RADIUS + hitboxR + 4) {
        e.hookCaught = true; player.hooked = true; e.state = CRAB_HOOK_REELING;
        spawnSparks(cb, player.x, player.y, 12, '#ffce5e', 80, 220);
        cb.spawnFloat(player.x, player.y - 26, 'FISGADO!', '#ff8c42');
        cb.emitEvent({ type: 'shake', mag: 6, dur: 0.2 });
        cb.emitEvent({ type: 'hook_latch' });
      } else if (hDist >= HOOK_MAX_RANGE) {
        e.state = CRAB_HOOK_RETRACT;
      }
      break;
    }
    case CRAB_HOOK_REELING: {
      const rx = e.x - player.x; const ry = e.y - player.y;
      const pDist = Math.hypot(rx, ry) || 1;
      const nx = rx / pDist; const ny = ry / pDist;
      player.x += nx * HOOK_REEL_SPEED * dt; player.y += ny * HOOK_REEL_SPEED * dt;
      e.hookX = player.x; e.hookY = player.y;
      e.hookAngle = Math.atan2(player.y - e.y, player.x - e.x);
      e.angle = e.hookAngle;
      if (Math.random() < 0.5) spawnSparks(cb, player.x, player.y, 1, '#ffd478', 40, 120);
      if (pDist <= e.radius + hitboxR + 14) {
        player.hooked = false; e.hookCaught = false;
        const dmg = Math.round(30 * e.dmgMult);
        cb.damagePlayer(dmg);
        cb.spawnFloat(player.x, player.y - 26, `ESMAGADO! -${dmg}`, '#ff6438');
        cb.applyKnockback(-nx * 460, -ny * 460);
        cb.spawnExplosion((e.x + player.x) * 0.5, (e.y + player.y) * 0.5, 0.9);
        cb.emitEvent({ type: 'shake', mag: 14, dur: 0.42 });
        cb.emitEvent({ type: 'crunch_impact' });
        e.state = CRAB_IDLE; e.abilityTimer = 2.8;
      }
      break;
    }
    case CRAB_HOOK_RETRACT: {
      const rx = e.x - e.hookX; const ry = e.y - e.hookY;
      const hDist = Math.hypot(rx, ry) || 1;
      if (hDist <= 62) { e.state = CRAB_IDLE; e.abilityTimer = 2.4 + Math.random() * 0.6; }
      else { e.hookX += (rx / hDist) * HOOK_RETRACT_SPEED * dt; e.hookY += (ry / hDist) * HOOK_RETRACT_SPEED * dt; }
      break;
    }
  }

  // Passive hull body bump
  if (player.hp > 0 && e.state !== CRAB_DASHING && e.state !== CRAB_HOOK_REELING) {
    const bdx = player.x - e.x; const bdy = player.y - e.y;
    const bDist = Math.hypot(bdx, bdy) || 1;
    const minSep = e.radius + hitboxR;
    if (bDist < minSep) {
      const nx = bdx / bDist; const ny = bdy / bDist;
      player.x = e.x + nx * minSep; player.y = e.y + ny * minSep;
      if (cb.damagePlayer(Math.round(16 * e.dmgMult))) cb.applyKnockback(nx * 290, ny * 290);
    }
  }
}
