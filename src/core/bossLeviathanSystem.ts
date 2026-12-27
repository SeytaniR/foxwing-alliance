import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import type { EnemyKind } from '../data/enemies';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnEnemyBullet, spawnSparks, updateGenericBossDeath } from './enemyHelpers';
import { BossHazardState, spawnMortarZone } from './bossHazardPool';

/**
 * Iron Leviathan ("Zepelim Couraçado"):
 * - Slow armored aerial dreadnought orbiting the player at medium range.
 * - Ability 0: Dual-helix spiral orb fire.
 * - Ability 1: Incendiary mortar telegraph zones ahead of the player.
 * - Ability 2: Releases kamikaze swarm drones from its stern bay.
 * - Phase 2 (< 50% HP — "Caldeira em Sobrecarga"): steam shockwave push +
 *   Ability 3: sweeping thermal plasma cannon beam across the player's arc.
 */
export function updateLeviathanBoss(
  dt: number,
  e: PooledEnemy,
  player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  bossHazards: BossHazardState,
  cb: SimCallbacks,
  hitboxR: number,
  spawnMinion: (kind: EnemyKind, x: number, y: number, poiId: string) => void
): void {
  if (updateGenericBossDeath(dt, e, enemyPool, cb)) return;

  e.hoverPhase += dt;
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (!e.poiId && dist > 2800) { enemyPool.release(e); return; }
  const toPlayer = Math.atan2(dy, dx);

  // Phase 2 transition at 50% HP
  if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true;
    cb.emitEvent({ type: 'boss_roar' });
    cb.emitEvent({ type: 'shake', mag: 10, dur: 0.42 });
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 32, '#ff9836', 0.5, 260);
    spawnSparks(cb, e.x, e.y, 18, '#ffd468', 90, 250);
    cb.spawnFloat(e.x, e.y - 54, t('boss.leviathan_p2'), '#ffae42');
    if (dist < 240 && player.hp > 0) {
      cb.applyKnockback((dx / dist) * 320, (dy / dist) * 320);
    }
  }

  // Turbine & twin stern rocket exhaust puffs + hot embers
  e.smokeTimer -= dt;
  if (e.smokeTimer <= 0) {
    e.smokeTimer = e.phase2 ? 0.14 : 0.2;
    const ca = Math.cos(e.angle); const sa = Math.sin(e.angle);
    const bx = e.x - ca * 112; const by = e.y - sa * 112;
    cb.spawnParticle('smoke', bx + (Math.random() - 0.5) * 32, by + (Math.random() - 0.5) * 32, -ca * 32, -sa * 32, 10, e.phase2 ? '#5c3c28' : '#3d4248', 0.85);
    const side = Math.random() < 0.5 ? -1 : 1;
    cb.spawnParticle('spark', bx - sa * side * 15, by + ca * side * 15, -ca * (120 + Math.random() * 80), -sa * (120 + Math.random() * 80), e.phase2 ? 4.2 : 3.2, e.phase2 ? '#ff7c28' : '#ffc24a', 0.28);
    if (Math.random() < (e.phase2 ? 0.75 : 0.45)) {
      const px = e.x - ca * 68 - sa * side * 56;
      const py = e.y - sa * 68 + ca * side * 56;
      cb.spawnParticle('spark', px, py, -ca * 95, -sa * 95, 2.8, '#ffae38', 0.22);
    }
  }

  // State 2: Sweeping Thermal Beam (Phase 2)
  if (e.state === 2) {
    e.beamTimer += dt;
    const warnDur = 0.95;
    const fireDur = 1.65;
    const total = warnDur + fireDur;
    if (e.beamTimer >= warnDur) {
      const sweepProg = (e.beamTimer - warnDur) / fireDur;
      e.beamAngle = e.lockX + sweepProg * 1.15;
      if (Math.random() < 0.35) {
        cb.spawnParticle('spark', e.x + Math.cos(e.beamAngle) * 100, e.y + Math.sin(e.beamAngle) * 100, Math.cos(e.beamAngle) * 220, Math.sin(e.beamAngle) * 220, 3.6, '#ffe484', 0.22);
      }
      if (player.hp > 0) {
        const ca = Math.cos(e.beamAngle);
        const sa = Math.sin(e.beamAngle);
        const proj = dx * ca + dy * sa;
        const perp = Math.abs(dx * -sa + dy * ca);
        if (proj > 40 && proj < 760 && perp <= 22 + hitboxR) {
          cb.damagePlayer(Math.round(18 * e.dmgMult));
        }
      }
    }
    if (e.beamTimer >= total) {
      e.state = 0;
      e.beamTimer = 0;
      e.abilityTimer = e.phase2 ? 1.7 : 2.3;
    }
    return;
  }

  // Slow majestic orbit navigation
  const moveSpd = e.state === 1 ? e.speed * 0.45 : e.speed * (e.phase2 ? 1.18 : 1);
  const wantAngle = dist > 390 ? toPlayer : (dist < 280 ? toPlayer + Math.PI * 0.72 : toPlayer + Math.PI * 0.42);
  e.angle += clamp(angleDiff(e.angle, wantAngle) * 1.8, -0.85 * dt, 0.85 * dt);
  e.x += Math.cos(e.angle) * moveSpd * dt;
  e.y += Math.sin(e.angle) * moveSpd * dt;

  // Body ram damage
  if (player.hp > 0 && dist < e.radius + hitboxR - 8) {
    if (cb.damagePlayer(Math.round(16 * e.dmgMult))) {
      cb.applyKnockback((dx / dist) * 240, (dy / dist) * 240);
    }
  }

  // State 1: Dual-helix spiral fire burst
  if (e.state === 1) {
    e.timer -= dt;
    e.turretAngle += dt * (e.phase2 ? 3.2 : 2.4);
    if (e.timer <= 0) {
      e.timer = e.phase2 ? 0.16 : 0.21;
      e.phase += 1;
      const spd = e.phase2 ? 255 : 220;
      const dmg = Math.round(14 * e.dmgMult);
      for (const arm of [0, Math.PI, ...(e.phase2 ? [Math.PI * 0.5, Math.PI * 1.5] : [])]) {
        const a = e.turretAngle + arm;
        spawnEnemyBullet(projPool, e.x + Math.cos(a) * 44, e.y + Math.sin(a) * 44, a, spd, dmg, 7, 'orb');
      }
      if (e.phase >= (e.phase2 ? 10 : 8)) {
        e.state = 0;
        e.abilityTimer = e.phase2 ? 1.55 : 2.1;
      }
    }
    return;
  }

  // Rotate between boss abilities
  e.abilityTimer -= dt;
  if (e.abilityTimer > 0 || player.hp <= 0) return;

  const cap = e.phase2 ? 4 : 3;
  const choice = e.nextAbility % cap;
  e.nextAbility = (e.nextAbility + 1) % cap;

  if (choice === 0) {
    e.state = 1;
    e.phase = 0;
    e.timer = 0.1;
    e.turretAngle = toPlayer;
    cb.emitEvent({ type: 'cannon_boom' });
  } else if (choice === 1) {
    const count = e.phase2 ? 4 : 3;
    const dmg = Math.round(24 * e.dmgMult);
    for (let i = 0; i < count; i++) {
      const lead = 120 + i * 95;
      const jitX = (Math.random() - 0.5) * 140;
      const jitY = (Math.random() - 0.5) * 140;
      const mx = player.x + Math.cos(player.angle) * lead + jitX;
      const my = player.y + Math.sin(player.angle) * lead + jitY;
      spawnMortarZone(bossHazards, mx, my, 66, 1.4, dmg);
    }
    cb.emitEvent({ type: 'boss_mortar' });
    e.abilityTimer = e.phase2 ? 2.0 : 2.6;
  } else if (choice === 2) {
    if (enemyPool.activeCount < 20) {
      const n = e.phase2 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const ang = e.angle + Math.PI + (i - (n - 1) * 0.5) * 0.55;
        spawnMinion('kamikaze', e.x + Math.cos(ang) * 95, e.y + Math.sin(ang) * 95, e.poiId);
      }
      cb.emitEvent({ type: 'drone_launch' });
    }
    e.abilityTimer = e.phase2 ? 2.1 : 2.6;
  } else {
    e.state = 2;
    e.beamTimer = 0;
    e.lockX = toPlayer - 0.58;
    e.beamAngle = e.lockX;
    cb.emitEvent({ type: 'boss_beam' });
  }
}
