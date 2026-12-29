import { ObjectPool } from './pool';
import type { HeroId } from '../data/heroes';
import type { ComputedStats } from '../data/modules';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import type { SkillRuntimeState } from './skillTypes';
import { ENEMY_ARCHETYPES, isGroundEnemy } from '../data/enemies';
import { t } from '../i18n';
import { getEnemyClosestPoint, SimCallbacks, spawnSparks, triggerEnemyDeath } from './enemyHelpers';
import { applyColossusBombHit } from './bossColossusSystem';

export interface SkillContext {
  heroId: HeroId;
  player: PlayerState;
  stats: ComputedStats;
  skills: SkillRuntimeState;
  enemyPool: ObjectPool<PooledEnemy>;
  projPool: ObjectPool<PooledProjectile>;
  cb: SimCallbacks;
  onKill(x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']): void;
}

export function spawnSkillProj(
  ctx: SkillContext, kind: PooledProjectile['kind'], x: number, y: number,
  ang: number, speed: number, dmg: number, radius: number, maxLife: number
): void {
  const p = ctx.projPool.acquire();
  if (!p) return;
  p.fromPlayer = true; p.kind = kind;
  p.x = x; p.y = y; p.x0 = x; p.y0 = y; p.tx = x; p.ty = y;
  p.angle = ang; p.speed = speed;
  p.vx = Math.cos(ang) * speed; p.vy = Math.sin(ang) * speed;
  p.damage = Math.max(1, Math.round(dmg)); p.radius = radius;
  p.life = 0; p.maxLife = maxLife; p.z = 1; p.vz = 0;
  p.targetId = 0; p.hitChecked = false; p.flybyDone = false;
}

export function findNearestSkillTarget(
  x: number, y: number, pool: ObjectPool<PooledEnemy>, maxRange: number, includeGround = false
): { enemy: PooledEnemy; px: number; py: number } | null {
  let best: PooledEnemy | null = null;
  let bx = x; let by = y;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < pool.items.length; i++) {
    const e = pool.items[i];
    if (!e.active || e.defeated || (!includeGround && isGroundEnemy(e.kind)) || e.hp <= 0) continue;
    const pt = getEnemyClosestPoint(e, x, y);
    const d2 = (pt.x - x) ** 2 + (pt.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = e; bx = pt.x; by = pt.y; }
  }
  return best ? { enemy: best, px: bx, py: by } : null;
}

export function dealSkillDamage(
  e: PooledEnemy, rawDmg: number, hitX: number, hitY: number, ctx: SkillContext, color = '#ffe89c'
): void {
  if (!e.active || e.defeated) return;
  if (e.shielded) {
    ctx.cb.emitEvent({ type: 'boss_shield' }); spawnSparks(ctx.cb, hitX, hitY, 3, '#ffe478', 60, 150);
    if (e.flash <= 0.1) ctx.cb.spawnFloat(hitX, hitY - 18, t('boss.armored_block'), '#ffe066');
    e.flash = 0.4; return;
  }
  if (e.kind === 'colossus') {
    applyColossusBombHit(e, ctx.cb, ctx.onKill);
    return;
  }
  if (e.kind === 'aa_turret') {
    e.pips -= 1; e.hp = e.pips; e.flash = 1;
    ctx.cb.recordDamageDealt?.(100);
    if (e.pips <= 0) {
      ctx.cb.spawnRuin(e.x, e.y, e.seaPlatform);
      ctx.cb.spawnExplosion(e.x, e.y, 1.35, true);
      ctx.cb.spawnFloat(e.x, e.y - 26, 'TORRE DESTRUÍDA!', '#ffbe55');
      ctx.onKill(e.x, e.y, e.xpValue, e.rivetValue, false, false, e.kind);
      ctx.enemyPool.release(e);
    } else {
      ctx.cb.spawnFloat(e.x, e.y - 22, `-1 (${e.pips}/${e.maxPips})`, '#ffd86b');
    }
    return;
  }
  const amp = ctx.skills.radarTargetId === e.id && ctx.skills.radarTimer > 0 ? 1.45 : 1;
  const dmg = Math.max(1, Math.round(rawDmg * amp));
  e.hp = Math.max(0, e.hp - dmg);
  ctx.cb.recordDamageDealt?.(dmg);
  if (e.kind === 'hive_carrier' && !e.phase2 && e.hp < Math.ceil(e.maxHp * 0.5)) e.hp = Math.ceil(e.maxHp * 0.5);
  e.flash = 1;
  spawnSparks(ctx.cb, hitX, hitY, 4, color, 50, 150);
  ctx.cb.spawnFloat(hitX, hitY - 14, amp > 1 ? `-${dmg}!` : `-${dmg}`, color);
  if (e.hp <= 0) {
    ctx.onKill(hitX, hitY, e.xpValue, e.rivetValue, ENEMY_ARCHETYPES[e.kind].isBoss, e.isSupreme, e.kind);
    triggerEnemyDeath(e, ctx.player, ctx.enemyPool, ctx.cb, ctx.onKill);
  }
}

export function clearEnemyBulletsInRadius(ctx: SkillContext, x: number, y: number, radius: number): number {
  let cleared = 0;
  const r2 = radius * radius;
  for (const pr of ctx.projPool.items) {
    if (!pr.active || pr.fromPlayer) continue;
    if ((pr.x - x) ** 2 + (pr.y - y) ** 2 <= r2) {
      ctx.cb.spawnParticle('spark', pr.x, pr.y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 4, '#92f4ff', 0.22);
      ctx.projPool.release(pr);
      cleared++;
    }
  }
  return cleared;
}

export function dropBombAt(ctx: SkillContext, tx: number, ty: number, targetId = 0): void {
  const pr = ctx.projPool.acquire();
  if (!pr) return;
  pr.fromPlayer = true; pr.kind = 'bomb';
  pr.x = ctx.player.x; pr.y = ctx.player.y; pr.x0 = ctx.player.x; pr.y0 = ctx.player.y;
  pr.tx = tx; pr.ty = ty; pr.angle = ctx.player.angle;
  pr.speed = 0; pr.vx = 0; pr.vy = 0; pr.damage = 1; pr.radius = 12;
  pr.life = 0; pr.maxLife = 0.65; pr.z = 1; pr.vz = 0;
  pr.targetId = targetId; pr.hitChecked = false; pr.flybyDone = false;
}

export function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1; const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  const t0 = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + dx * t0), py - (y1 + dy * t0));
}
