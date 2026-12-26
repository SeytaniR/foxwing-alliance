import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { FiniteWorldMap } from './worldGen';
import { ENEMY_ARCHETYPES, EnemyKind } from '../data/enemies';
import { COMBAT_BALANCE } from '../data/balance';
import type { PlayerState, PooledEnemy, PooledParticle, PooledProjectile, SimEvent } from './simTypes';

export interface SimCallbacks {
  emitEvent(e: SimEvent): void;
  spawnParticle(kind: PooledParticle['kind'], x: number, y: number, vx: number, vy: number, size: number, color: string, maxLife: number, r1?: number, x2?: number, y2?: number): void;
  spawnExplosion(x: number, y: number, scale: number, ground?: boolean): void;
  spawnFloat(x: number, y: number, text: string, color: string): void;
  damagePlayer(dmg: number, poisonDps?: number): void;
}

export function spawnEnemyFromPool(
  pool: ObjectPool<PooledEnemy>,
  id: number,
  kind: EnemyKind,
  x: number,
  y: number,
  angle: number,
  seaPlatform = false
): PooledEnemy | null {
  const e = pool.acquire();
  if (!e) return null;
  const arch = ENEMY_ARCHETYPES[kind];
  e.id = id;
  e.kind = kind;
  e.x = x;
  e.y = y;
  e.vx = 0;
  e.vy = 0;
  e.angle = angle;
  e.turretAngle = angle;
  e.hp = arch.maxHp;
  e.maxHp = arch.maxHp;
  e.pips = arch.maxPips ?? 0;
  e.maxPips = arch.maxPips ?? 0;
  e.radius = arch.radius;
  e.flash = 0;
  e.timer = kind === 'aa_turret' ? 1.5 + Math.random() * 1.4 : kind === 'crab' ? 2.1 : 1.0;
  e.aimTimer = 0;
  e.bombCooldown = 0;
  e.recoil = 0;
  e.state = 0;
  e.lockX = x;
  e.lockY = y;
  e.seaPlatform = seaPlatform;
  e.phase = Math.random() * Math.PI * 2;
  e.sx = x;
  e.sy = y;
  e.cx = x;
  e.cy = y;
  return e;
}

export function findLandSpawn(world: FiniteWorldMap, ax: number, ay: number, heading: number, startR = 300): { x: number; y: number; sea: boolean } {
  const radii = [startR, startR + 120, startR + 260, startR + 420];
  for (const rad of radii) {
    for (let s = 0; s < 14; s++) {
      const off = (s % 2 === 0 ? 1 : -1) * Math.ceil(s / 2) * (Math.PI / 7);
      const ang = heading + off;
      const wx = ax + Math.cos(ang) * rad;
      const wy = ay + Math.sin(ang) * rad;
      if (world.sample(wx, wy).elevation > 0.505) return { x: wx, y: wy, sea: false };
    }
  }
  const ang = heading + (Math.random() - 0.5) * 1.1;
  return { x: ax + Math.cos(ang) * startR, y: ay + Math.sin(ang) * startR, sea: true };
}

export function updateEnemies(
  dt: number,
  player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number) => void
): void {
  const alive = player.hp > 0;
  const items = enemyPool.items;

  for (let i = 0; i < items.length; i++) {
    const e = items[i];
    if (!e.active) continue;
    e.flash = Math.max(0, e.flash - dt * 5);
    e.recoil = Math.max(0, e.recoil - dt * 4.5);
    e.bombCooldown = Math.max(0, e.bombCooldown - dt);

    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 1900 && e.kind !== 'crab' && e.kind !== 'centipede') {
      enemyPool.release(e);
      continue;
    }

    if (e.kind === 'aa_turret') {
      const targetA = Math.atan2(dy, dx);
      e.turretAngle += clamp(angleDiff(e.turretAngle, targetA) * 3.0, -2.1 * dt, 2.1 * dt);
      if (!alive) continue;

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
        cb.emitEvent({ type: 'bomb_drop' });
      }

      if (dist < 650) {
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
              p.speed = 0; p.damage = COMBAT_BALANCE.aaFlakDamage; p.radius = 14;
              p.life = 0; p.maxLife = 3.0; p.z = 0; p.vz = 1.24;
              p.targetId = 0; p.hitChecked = false; p.flybyDone = false;
            }
            e.recoil = 1;
            e.timer = 2.6 + Math.random() * 1.1;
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
      if (e.state === 0) {
        // Approach hover point
        const tx = player.x + Math.cos(e.phase) * 250;
        const ty = player.y + Math.sin(e.phase) * 250;
        const ang = Math.atan2(ty - e.y, tx - e.x);
        e.angle = ang;
        e.x += Math.cos(ang) * 165 * dt;
        e.y += Math.sin(ang) * 165 * dt;
        e.timer -= dt;
        if (e.timer <= 0 && dist < 440) {
          e.state = 1; e.timer = 0.85;
          e.sx = e.x; e.sy = e.y;
          const uX = dx / (dist || 1); const uY = dy / (dist || 1);
          const endD = clamp(dist + 160, 320, 520);
          e.lockX = e.x + uX * endD;
          e.lockY = e.y + uY * endD;
          const arc = (Math.random() < 0.5 ? -1 : 1) * 145;
          e.cx = (e.sx + e.lockX) * 0.5 - uY * arc;
          e.cy = (e.sy + e.lockY) * 0.5 + uX * arc;
        }
      } else if (e.state === 1) {
        e.timer -= dt;
        e.angle = Math.atan2(dy, dx);
        if (e.timer <= 0) { e.state = 2; e.timer = 0; }
      } else {
        e.timer += dt / 0.92;
        const t = clamp(e.timer, 0, 1);
        const u = 1 - t;
        const nx = u * u * e.sx + 2 * u * t * e.cx + t * t * e.lockX;
        const ny = u * u * e.sy + 2 * u * t * e.cy + t * t * e.lockY;
        e.angle = Math.atan2(ny - e.y, nx - e.x);
        e.x = nx; e.y = ny;
        if (alive && dist < 28) {
          cb.damagePlayer(COMBAT_BALANCE.droneBlastDamage);
          cb.spawnExplosion(e.x, e.y, 1.15);
          enemyPool.release(e);
          continue;
        }
        if (t >= 1) {
          if (alive && dist < 130) {
            const f = clamp(1 - dist / 130, 0.25, 1);
            cb.damagePlayer(Math.round(COMBAT_BALANCE.droneBlastDamage * f));
          }
          cb.spawnExplosion(e.x, e.y, 1.1);
          enemyPool.release(e);
        }
      }
    } else if (e.kind === 'crab') {
      const targetA = Math.atan2(dy, dx);
      e.angle += clamp(angleDiff(e.angle, targetA), -0.9 * dt, 0.9 * dt);
      e.turretAngle += clamp(angleDiff(e.turretAngle, targetA), -1.35 * dt, 1.35 * dt);
      if (dist > 260) {
        e.x += Math.cos(e.angle) * 76 * dt;
        e.y += Math.sin(e.angle) * 76 * dt;
      }
      e.timer -= dt;
      if (alive && e.timer <= 0 && dist < 680) {
        e.timer = 1.65;
        for (const off of [-0.14, 0, 0.14]) {
          const s = projPool.acquire();
          if (s) {
            const sa = e.turretAngle + off;
            s.fromPlayer = false; s.kind = off === 0 ? 'shell' : 'orb';
            s.x = e.x + Math.cos(sa) * 42; s.y = e.y + Math.sin(sa) * 42;
            s.vx = Math.cos(sa) * 260; s.vy = Math.sin(sa) * 260;
            s.angle = sa; s.speed = 260; s.damage = COMBAT_BALANCE.crabShellDamage;
            s.radius = off === 0 ? 10 : 7; s.life = 0; s.maxLife = 3.0;
            s.z = 1; s.vz = 0; s.hitChecked = false; s.flybyDone = false;
          }
        }
      }
      if (e.hp <= 0) {
        cb.spawnExplosion(e.x, e.y, 1.8);
        onKill(e.x, e.y, ENEMY_ARCHETYPES.crab.xp);
        enemyPool.release(e);
      }
    } else if (e.kind === 'centipede') {
      e.phase += dt * 4.2;
      const toP = Math.atan2(dy, dx);
      const zig = Math.sin(e.phase) * 0.62;
      e.angle += clamp(angleDiff(e.angle, toP + zig) * 3.8, -3.5 * dt, 3.5 * dt);
      e.x += Math.cos(e.angle) * 185 * dt;
      e.y += Math.sin(e.angle) * 185 * dt;
      if (alive && dist < e.radius + 14) {
        cb.damagePlayer(14, COMBAT_BALANCE.centipedePoisonDps);
      }
      if (e.hp <= 0) {
        cb.spawnExplosion(e.x, e.y, 1.6);
        onKill(e.x, e.y, ENEMY_ARCHETYPES.centipede.xp);
        enemyPool.release(e);
      }
    }
  }
}
