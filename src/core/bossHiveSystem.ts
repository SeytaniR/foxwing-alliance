import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnEnemyBullet, spawnSparks, updateGenericBossDeath } from './enemyHelpers';
import { countWorkersFor, SpawnMinionFn, updateBeeQueenBoss } from './bossBeeQueenSystem';

export { updateBeeQueenBoss };

/** Put a worker bee into realistic real-bee spinning dying fall (loses stinger & wings). */
export function startBeeFall(w: PooledEnemy): void {
  if (!w.active || w.state === 4) return;
  w.state = 4;
  w.defeated = true;
  w.deathTimer = 1.15;
  w.vx = (Math.random() - 0.5) * 76;
  w.vy = (Math.random() - 0.5) * 76;
}

function hasAliveQueenFor(pool: ObjectPool<PooledEnemy>, hiveId: number): boolean {
  for (const o of pool.items) {
    if (o.active && !o.defeated && o.kind === 'bee_queen' && o.parentId === hiveId) return true;
  }
  return false;
}

function releaseChildWorkers(pool: ObjectPool<PooledEnemy>, hiveId: number): void {
  for (const o of pool.items) {
    if (o.active && !o.defeated && o.kind === 'bee_worker' && o.parentId === hiveId) {
      startBeeFall(o);
    }
  }
}

/**
 * Flying Bee Hive ("Colmeia Voadora") — Option B:
 * - State 0 (Phase 1): hovers with rocket thrusters, spawns worker bees.
 * - At 50% HP: clamps shut armored shield (shielded = true), unleashes Giant Queen Bee
 *   + 5 worker bees (State 1). Remains invulnerable until the Queen falls!
 * - State 2 (Phase 3): armor breaks, spawns reinforcement bees & honey orb bursts.
 */
export function updateHiveCarrierBoss(
  dt: number, e: PooledEnemy, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>, projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks, _hitboxR: number, spawnMinion: SpawnMinionFn
): void {
  if (e.defeated) {
    if (e.deathStep === 0 && e.deathTimer > 1.3) releaseChildWorkers(enemyPool, e.id);
    updateGenericBossDeath(dt, e, enemyPool, cb);
    return;
  }

  e.hoverPhase += dt;
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (!e.poiId && dist > 2800) { enemyPool.release(e); return; }
  const toPlayer = Math.atan2(dy, dx);

  // Rocket exhaust smoke + hot amber embers
  e.smokeTimer -= dt;
  if (e.smokeTimer <= 0) {
    e.smokeTimer = e.state === 2 ? 0.14 : 0.2;
    const ca = Math.cos(e.angle); const sa = Math.sin(e.angle);
    const bx = e.x - ca * 112; const by = e.y - sa * 112;
    cb.spawnParticle('smoke', bx + (Math.random() - 0.5) * 38, by + (Math.random() - 0.5) * 38, -ca * 28, -sa * 28, 11, e.state === 2 ? '#583c26' : '#4a4338', 0.85);
    const side = Math.random() < 0.5 ? -1 : 1;
    cb.spawnParticle('spark', bx - sa * side * 22, by + ca * side * 22, -ca * (115 + Math.random() * 65), -sa * (115 + Math.random() * 65), 3.6, '#ffae38', 0.26);
  }

  // Slow menacing hover-orbit keeping medium distance
  const wantAngle = dist > 420 ? toPlayer : (dist < 320 ? toPlayer + Math.PI * 0.72 : toPlayer + Math.PI * 0.45);
  e.angle += clamp(angleDiff(e.angle, wantAngle) * 1.4, -0.65 * dt, 0.65 * dt);
  const spd = e.state === 1 ? e.speed * 0.5 : e.speed * (e.state === 2 ? 1.15 : 1);
  e.x += Math.cos(e.angle) * spd * dt;
  e.y += Math.sin(e.angle) * spd * dt;

  // 50% HP Trigger -> Option B: Armor Up + Unleash Giant Queen Bee + 5 Workers
  if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
    e.hp = Math.ceil(e.maxHp * 0.5);
    e.phase2 = true;
    e.state = 1;
    e.shielded = true;
    cb.emitEvent({ type: 'boss_roar' });
    cb.emitEvent({ type: 'hive_shield_up' });
    cb.emitEvent({ type: 'shake', mag: 10, dur: 0.45 });
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 32, '#ffd858', 0.52, 260);
    spawnSparks(cb, e.x, e.y, 20, '#ffcf56', 90, 260);
    cb.spawnFloat(e.x, e.y - 56, t('boss.hive_armored'), '#ffe066');

    const q = spawnMinion('bee_queen', e.x + Math.cos(toPlayer) * 68, e.y + Math.sin(toPlayer) * 68, e.poiId);
    if (q) q.parentId = e.id;
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5 + toPlayer;
      const w = spawnMinion('bee_worker', e.x + Math.cos(ang) * 92, e.y + Math.sin(ang) * 92, e.poiId);
      if (w) w.parentId = e.id;
    }
    return;
  }

  // State 1: Armored waiting for Queen Bee to fall
  if (e.state === 1) {
    e.shielded = true;
    if (!hasAliveQueenFor(enemyPool, e.id)) {
      e.shielded = false;
      e.state = 2;
      e.timer = 1.8;
      e.abilityTimer = 2.6;
      cb.emitEvent({ type: 'hive_shield_break' });
      cb.emitEvent({ type: 'shake', mag: 10, dur: 0.42 });
      cb.spawnParticle('ring', e.x, e.y, 0, 0, 26, '#ff9836', 0.48, 230);
      spawnSparks(cb, e.x, e.y, 22, '#ffe068', 110, 280);
      cb.spawnFloat(e.x, e.y - 54, t('boss.hive_shield_broken'), '#ff9e42');
    }
    return;
  }

  // Spawn worker bee waves (State 0 cap 7, State 2 cap 6)
  e.timer -= dt;
  const maxW = e.state === 2 ? 6 : 7;
  if (e.timer <= 0 && player.hp > 0 && countWorkersFor(enemyPool, e.id) < maxW && enemyPool.activeCount < 24) {
    e.timer = e.state === 2 ? 3.8 : 3.4;
    const n = e.state === 2 ? 2 : (Math.random() < 0.5 ? 2 : 3);
    for (let i = 0; i < n; i++) {
      const ang = e.angle + (i % 2 === 0 ? 1 : -1) * (Math.PI * 0.5 + (Math.random() - 0.5) * 0.5);
      const w = spawnMinion('bee_worker', e.x + Math.cos(ang) * 76, e.y + Math.sin(ang) * 76, e.poiId);
      if (w) w.parentId = e.id;
    }
    cb.emitEvent({ type: 'drone_launch' });
  }

  // Phase 3 defensive honey-orb ring burst
  if (e.state === 2) {
    e.abilityTimer -= dt;
    if (e.abilityTimer <= 0 && player.hp > 0) {
      e.abilityTimer = 4.2;
      const dmg = Math.round(13 * e.dmgMult);
      for (let i = 0; i < 6; i++) {
        const a = toPlayer + (i * Math.PI * 2) / 6;
        spawnEnemyBullet(projPool, e.x + Math.cos(a) * 58, e.y + Math.sin(a) * 58, a, 210, dmg, 7, 'orb');
      }
      cb.emitEvent({ type: 'cannon_boom' });
    }
  }
}

/**
 * Worker Bee ("Abelha Operária"):
 * - Approach -> Telegraph (0.45s) -> Sting Lunge (470 px/s).
 * - Miss -> Brake & turnaround -> Retry stinging until destroyed or hit!
 * - Hit -> Injects corrosive acid DoT, loses stinger & falls spinning like a real bee.
 */
export function updateBeeWorker(
  dt: number, e: PooledEnemy, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>, cb: SimCallbacks, hitboxR: number
): void {
  // State 4: Realistic spinning dying fall after stinging (or Hive collapse)
  if (e.state === 4) {
    e.deathTimer -= dt;
    e.angle += dt * 11;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.vx *= Math.pow(0.28, dt);
    e.vy *= Math.pow(0.28, dt);
    e.smokeTimer -= dt;
    if (e.smokeTimer <= 0) {
      e.smokeTimer = 0.14;
      cb.spawnParticle('smoke', e.x, e.y, 0, -10, 4.5, '#72c852', 0.35);
    }
    if (e.deathTimer <= 0) {
      cb.spawnParticle('smoke', e.x, e.y, 0, 0, 8, '#383834', 0.35);
      enemyPool.release(e);
    }
    return;
  }

  e.phase += dt;
  e.hoverPhase += dt;
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (!e.poiId && dist > 2200) { enemyPool.release(e); return; }
  const toPlayer = Math.atan2(dy, dx);

  if (e.state === 0) {
    const weave = Math.sin(e.phase * 7.5 + e.id) * 0.42;
    e.angle += clamp(angleDiff(e.angle, toPlayer + weave) * 6, -5.5 * dt, 5.5 * dt);
    e.x += Math.cos(e.angle) * e.speed * dt;
    e.y += Math.sin(e.angle) * e.speed * dt;
    if (dist < 245 && player.hp > 0) {
      e.state = 1;
      e.timer = 0.45;
      e.dashDirX = dx / dist;
      e.dashDirY = dy / dist;
      e.lockX = player.x + e.dashDirX * 90;
      e.lockY = player.y + e.dashDirY * 90;
      cb.emitEvent({ type: 'drone_arm' });
    }
  } else if (e.state === 1) {
    e.timer -= dt;
    e.angle = Math.atan2(e.lockY - e.y, e.lockX - e.x);
    if (e.timer <= 0) {
      e.state = 2;
      e.timer = 0.62;
      cb.emitEvent({ type: 'drone_launch' });
    }
  } else if (e.state === 2) {
    e.x += e.dashDirX * 470 * dt;
    e.y += e.dashDirY * 470 * dt;
    e.timer -= dt;
    if (player.hp > 0 && dist < e.radius + hitboxR + 4) {
      cb.damagePlayer(Math.round(12 * e.dmgMult), Math.round(5 * e.dmgMult));
      cb.emitEvent({ type: 'bee_sting' });
      cb.emitEvent({ type: 'venom_splash' });
      spawnSparks(cb, e.x, e.y, 8, '#8dff48', 50, 160);
      cb.spawnFloat(player.x, player.y - 26, t('boss.acid_sting'), '#8aff58');
      startBeeFall(e);
      return;
    }
    if (e.timer <= 0) {
      e.state = 3;
      e.timer = 0.55;
      e.vx = e.dashDirX * 260;
      e.vy = e.dashDirY * 260;
    }
  } else {
    e.timer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.angle += clamp(angleDiff(e.angle, toPlayer) * 7, -6.5 * dt, 6.5 * dt);
    if (e.timer <= 0) e.state = 0;
  }
}
