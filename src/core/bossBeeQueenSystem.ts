import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import type { EnemyKind } from '../data/enemies';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { SimCallbacks, spawnEnemyBullet, spawnSparks, updateGenericBossDeath } from './enemyHelpers';
import { BossHazardState, spawnToxicCloud } from './bossHazardPool';

export type SpawnMinionFn = (kind: EnemyKind, x: number, y: number, poiId: string) => PooledEnemy | null;

export function countWorkersFor(pool: ObjectPool<PooledEnemy>, parentId: number): number {
  let n = 0;
  for (const o of pool.items) {
    if (o.active && !o.defeated && o.kind === 'bee_worker' && o.parentId === parentId) n++;
  }
  return n;
}

/**
 * Giant Queen Bee ("Rainha do Enxame") — distinct honeybee boss:
 * - Royal orbit + rotating 3-ability kit:
 *   0: Acid Needle Barrage (staggered crisscrossing 6/8-orb fans)
 *   1: Corrosive Honey Globs (slowing amber-acid pools ahead of player)
 *   2: Royal Swarm Command & Pheromone Nova (spawns workers + radial orb ring)
 */
export function updateBeeQueenBoss(
  dt: number, e: PooledEnemy, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>, projPool: ObjectPool<PooledProjectile>,
  bossHazards: BossHazardState, cb: SimCallbacks, _hitboxR: number, spawnMinion: SpawnMinionFn
): void {
  if (updateGenericBossDeath(dt, e, enemyPool, cb)) return;

  e.phase += dt;
  e.hoverPhase += dt;
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (!e.poiId && !e.parentId && dist > 2600) { enemyPool.release(e); return; }
  const toPlayer = Math.atan2(dy, dx);

  if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true;
    cb.emitEvent({ type: 'boss_roar' });
    cb.emitEvent({ type: 'shake', mag: 8.5, dur: 0.36 });
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 26, '#ffd858', 0.48, 220);
    spawnSparks(cb, e.x, e.y, 18, '#ffe066', 90, 230);
    cb.spawnFloat(e.x, e.y - 50, t('boss.bee_queen_p2'), '#ffe066');
  }

  // Smooth royal figure-orbit around player
  const orbitR = 295 + Math.sin(e.phase * 1.9) * 35;
  const tx = player.x + Math.cos(e.phase * 0.95) * orbitR;
  const ty = player.y + Math.sin(e.phase * 0.95) * orbitR;
  const mAng = Math.atan2(ty - e.y, tx - e.x);
  e.angle += clamp(angleDiff(e.angle, mAng) * 4.5, -3.5 * dt, 3.5 * dt);
  const spd = Math.min(e.speed * (e.phase2 ? 1.18 : 1), Math.hypot(tx - e.x, ty - e.y) * 2.1);
  e.x += Math.cos(e.angle) * spd * dt;
  e.y += Math.sin(e.angle) * spd * dt;

  // Staggered second volley for Acid Needle Barrage
  if (e.state === 1) {
    e.timer -= dt;
    if (e.timer <= 0 && player.hp > 0) {
      e.state = 0;
      const n = e.phase2 ? 8 : 6;
      const dmg = Math.round(13 * e.dmgMult);
      for (let i = 0; i < n; i++) {
        const a = toPlayer + (i - (n - 1) * 0.5) * 0.17 + 0.085;
        spawnEnemyBullet(projPool, e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 34, a, e.phase2 ? 360 : 320, dmg, 6.5, 'orb');
      }
      cb.emitEvent({ type: 'shoot', weapon: 'gatling' });
    }
    return;
  }

  e.abilityTimer -= dt;
  if (e.abilityTimer > 0 || player.hp <= 0) return;

  const choice = e.nextAbility % 3;
  e.nextAbility = (e.nextAbility + 1) % 3;
  const dmg = Math.round(13 * e.dmgMult);

  if (choice === 0) {
    const n = e.phase2 ? 8 : 6;
    for (let i = 0; i < n; i++) {
      const a = toPlayer + (i - (n - 1) * 0.5) * 0.17;
      spawnEnemyBullet(projPool, e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 34, a, e.phase2 ? 360 : 320, dmg, 6.5, 'orb');
    }
    cb.emitEvent({ type: 'shoot', weapon: 'gatling' });
    e.state = 1; e.timer = 0.28; e.abilityTimer = e.phase2 ? 1.8 : 2.3;
  } else if (choice === 1) {
    const count = e.phase2 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const lead = 100 + i * 85;
      const hx = player.x + Math.cos(player.angle) * lead + (Math.random() - 0.5) * 110;
      const hy = player.y + Math.sin(player.angle) * lead + (Math.random() - 0.5) * 110;
      spawnToxicCloud(bossHazards, hx, hy, 56, 5.8, Math.round(6 * e.dmgMult), 'honey');
    }
    cb.emitEvent({ type: 'boss_mortar' });
    e.abilityTimer = e.phase2 ? 2.1 : 2.7;
  } else {
    const groupId = e.parentId || e.id;
    if (countWorkersFor(enemyPool, groupId) < 6 && enemyPool.activeCount < 24) {
      const n = e.phase2 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const ang = toPlayer + (i - (n - 1) * 0.5) * 0.9;
        const w = spawnMinion('bee_worker', e.x + Math.cos(ang) * 58, e.y + Math.sin(ang) * 58, e.poiId);
        if (w) w.parentId = groupId;
      }
      cb.emitEvent({ type: 'drone_launch' });
    }
    const ringN = e.phase2 ? 14 : 10;
    for (let i = 0; i < ringN; i++) {
      const a = e.phase + (i * Math.PI * 2) / ringN;
      spawnEnemyBullet(projPool, e.x + Math.cos(a) * 32, e.y + Math.sin(a) * 32, a, 240, dmg, 6.5, 'orb');
    }
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 18, '#ffcf48', 0.42, 160);
    cb.emitEvent({ type: 'cannon_boom' });
    e.abilityTimer = e.phase2 ? 2.2 : 2.8;
  }
}
