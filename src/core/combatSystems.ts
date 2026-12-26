import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { AircraftBuild, ComputedStats, HULL_SOCKETS } from '../data/modules';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import type { SimCallbacks } from './enemySystems';

function findNearestAirEnemy(x: number, y: number, pool: ObjectPool<PooledEnemy>, maxRange = 760): PooledEnemy | null {
  let best: PooledEnemy | null = null;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < pool.items.length; i++) {
    const e = pool.items[i];
    if (!e.active || e.kind === 'aa_turret' || e.hp <= 0) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = e; }
  }
  return best;
}

export function firePlayerWeapons(
  dt: number,
  player: PlayerState,
  build: AircraftBuild,
  stats: ComputedStats,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks
): void {
  if (player.hp <= 0) return;

  const target = findNearestAirEnemy(player.x, player.y, enemyPool, 780);
  const cosA = Math.cos(player.angle);
  const sinA = Math.sin(player.angle);
  const perpX = -sinA;
  const perpY = cosA;
  const sk = HULL_SOCKETS[build.slots.hull] ?? HULL_SOCKETS.crimson;
  const sScale = 104 / 192;
  const dmgM = stats.dmgMult;
  const spdM = stats.projSpeedMult;

  const spawn = (kind: PooledProjectile['kind'], x: number, y: number, ang: number, speed: number, dmg: number, r: number, life: number) => {
    const p = projPool.acquire();
    if (!p) return;
    p.fromPlayer = true; p.kind = kind;
    p.x = x; p.y = y; p.x0 = x; p.y0 = y; p.tx = x; p.ty = y;
    p.angle = ang; p.speed = speed;
    p.vx = Math.cos(ang) * speed; p.vy = Math.sin(ang) * speed;
    p.damage = Math.max(1, Math.round(dmg)); p.radius = r;
    p.life = 0; p.maxLife = life; p.z = 1; p.vz = 0;
    p.targetId = 0; p.hitChecked = false; p.flybyDone = false;
  };

  player.fireCd = Math.max(0, player.fireCd - dt);
  if (target && player.fireCd <= 0) {
    const toT = Math.atan2(target.y - player.y, target.x - player.x);
    const diff = angleDiff(player.angle, toT);
    const aim = Math.abs(diff) < 0.72 ? player.angle + clamp(diff, -0.4, 0.4) : player.angle;
    const f = build.slots.front;

    if (f === 'cannon') {
      spawn('heavy', player.x + cosA * 34, player.y + sinA * 34, aim, 610 * spdM, 46 * dmgM, 8, 1.25);
      player.fireCd = 0.42 / stats.fireRateMult;
      cb.emitEvent({ type: 'shoot', weapon: 'cannon' });
    } else if (f === 'gatling') {
      spawn('tracer', player.x + cosA * 36, player.y + sinA * 36, aim + (Math.random() - 0.5) * 0.14, 780 * spdM, 8 * dmgM, 4, 1.0);
      player.fireCd = 0.075 / stats.fireRateMult;
      cb.emitEvent({ type: 'shoot', weapon: 'gatling' });
    } else if (f === 'tesla') {
      spawn('lightning', player.x + cosA * 34, player.y + sinA * 34, aim, 670 * spdM, 26 * dmgM, 7, 1.05);
      player.fireCd = 0.36 / stats.fireRateMult;
      cb.emitEvent({ type: 'shoot', weapon: 'tesla' });
    } else {
      for (const side of [-10, 10]) {
        spawn('tracer', player.x + cosA * 22 + perpX * side, player.y + sinA * 22 + perpY * side, aim, 740 * spdM, 12 * dmgM, 4.5, 1.05);
      }
      player.fireCd = 0.14 / stats.fireRateMult;
      cb.emitEvent({ type: 'shoot', weapon: 'mg' });
    }
    if (build.slots.side === 'wing_guns') {
      for (const side of [-1, 1]) {
        spawn('tracer', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), aim + side * 0.14, 720 * spdM, 10 * dmgM, 4, 1.0);
      }
    }
  }

  // Side homing missiles
  player.sideCd = Math.max(0, player.sideCd - dt);
  if (target && build.slots.side === 'missiles' && player.sideCd <= 0) {
    for (const side of [-1, 1]) {
      spawn('missile', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), player.angle + side * 0.28, 450 * spdM, 34 * dmgM, 6, 2.3);
    }
    player.sideCd = 1.65 / stats.fireRateMult;
    cb.emitEvent({ type: 'shoot', weapon: 'missile' });
  }

  // Side flamer
  player.flamerCd = Math.max(0, player.flamerCd - dt);
  if (target && build.slots.side === 'flamer' && Math.hypot(target.x - player.x, target.y - player.y) < 340 && player.flamerCd <= 0) {
    for (const side of [-1, 1]) {
      spawn('flamer', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), player.angle + (Math.random() - 0.5) * 0.22, 340, 10 * dmgM, 9, 0.46);
    }
    player.flamerCd = 0.09 / stats.fireRateMult;
    cb.emitEvent({ type: 'shoot', weapon: 'flamer' });
  }

  // Rear auto 360° turret
  player.rearCd = Math.max(0, player.rearCd - dt);
  if (build.slots.rear === 'turret') {
    if (target) {
      const want = Math.atan2(target.y - player.y, target.x - player.x);
      const d = angleDiff(player.turretAngle, want);
      player.turretAngle += clamp(d * 10, -8 * dt, 8 * dt);
      if (player.rearCd <= 0 && Math.abs(d) < 0.45) {
        const tx = player.x - cosA * sk.rearY * sScale;
        const ty = player.y - sinA * sk.rearY * sScale;
        spawn('tracer', tx + Math.cos(player.turretAngle) * 14, ty + Math.sin(player.turretAngle) * 14, player.turretAngle, 720 * spdM, 11 * dmgM, 4, 1.0);
        player.rearCd = 0.28;
        cb.emitEvent({ type: 'shoot', weapon: 'turret' });
      }
    } else {
      player.turretAngle += clamp(angleDiff(player.turretAngle, player.angle + Math.PI) * 3, -3 * dt, 3 * dt);
    }
    player.turretLocalAngle = player.turretAngle - player.angle;
  }

  // Rear mines
  player.mineCd = Math.max(0, player.mineCd - dt);
  if (target && build.slots.rear === 'mines' && player.mineCd <= 0) {
    spawn('mine', player.x - cosA * 32, player.y - sinA * 32, player.angle + Math.PI, 80, 75 * dmgM, 10, 8.5);
    player.mineCd = 2.2;
    cb.emitEvent({ type: 'shoot', weapon: 'mine' });
  }

  // Booster trails (rockets / pulse-arc)
  player.trailCd = Math.max(0, player.trailCd - dt);
  if (player.boosting && player.trailCd <= 0) {
    if (build.slots.prop === 'rockets') {
      spawn('flame', player.x - cosA * 32, player.y - sinA * 32, player.angle + Math.PI, 105, 8 * dmgM, 11, 0.32);
      player.trailCd = 0.065;
    } else if (build.slots.prop === 'pulse') {
      spawn('arc_pulse', player.x - cosA * 32, player.y - sinA * 32, player.angle + Math.PI, 95, 10 * dmgM, 12, 0.34);
      player.trailCd = 0.075;
    }
  }
}

export function updateProjectiles(
  dt: number,
  player: PlayerState,
  hitboxR: number,
  enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number) => void
): void {
  const items = projPool.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p.active) continue;
    p.life += dt;

    if (p.kind === 'bomb') {
      const u = clamp(p.life / p.maxLife, 0, 1);
      p.z = 1 - u * u;
      p.x = p.x0 + (p.tx - p.x0) * u;
      p.y = p.y0 + (p.ty - p.y0) * u;
      if (u >= 1) {
        cb.spawnExplosion(p.tx, p.ty, 1.08, true);
        for (const e of enemyPool.items) {
          if (e.active && e.kind === 'aa_turret' && (e.id === p.targetId || Math.hypot(e.x - p.tx, e.y - p.ty) < 58)) {
            e.pips -= 1; e.hp = e.pips; e.flash = 1;
            if (e.pips <= 0) {
              cb.spawnExplosion(e.x, e.y, 1.45, true);
              onKill(e.x, e.y, ENEMY_ARCHETYPES.aa_turret.xp);
              enemyPool.release(e);
            } else {
              cb.spawnFloat(e.x, e.y - 26, `${e.pips}/${e.maxPips}`, '#ffd86b');
            }
            break;
          }
        }
        projPool.release(p);
      }
      continue;
    }

    if (p.kind === 'flak') {
      p.z += p.vz * dt;
      if (p.z > 1) p.vz += dt * 1.65;
      p.x = p.x0 + (p.tx - p.x0) * p.z;
      p.y = p.y0 + (p.ty - p.y0) * p.z;
      if (!p.hitChecked && p.z >= 0.9 && p.z <= 1.08 && player.hp > 0) {
        if (Math.hypot(p.x - player.x, p.y - player.y) <= hitboxR + 14) {
          p.hitChecked = true;
          cb.damagePlayer(p.damage);
          cb.spawnExplosion(p.x, p.y, 0.72);
          projPool.release(p);
          continue;
        }
      }
      if (p.z >= 1.42 && !p.flybyDone) {
        p.flybyDone = true;
        cb.emitEvent({ type: 'aa_flyby' });
        cb.emitEvent({ type: 'shake', mag: 2.2, dur: 0.12 });
      }
      if (p.z >= 2.55) projPool.release(p);
      continue;
    }

    if (p.life >= p.maxLife) { projPool.release(p); continue; }

    if (p.kind === 'missile') {
      const t = findNearestAirEnemy(p.x, p.y, enemyPool, 720);
      if (t) {
        p.angle += clamp(angleDiff(p.angle, Math.atan2(t.y - p.y, t.x - p.x)), -4.5 * dt, 4.5 * dt);
        p.vx = Math.cos(p.angle) * p.speed;
        p.vy = Math.sin(p.angle) * p.speed;
      }
    } else if (p.kind === 'mine') {
      const d = Math.pow(0.06, dt); p.vx *= d; p.vy *= d; p.angle += dt * 1.5;
    } else if (p.kind === 'flame' || p.kind === 'flamer' || p.kind === 'arc_pulse') {
      const d = Math.pow(0.24, dt); p.vx *= d; p.vy *= d; p.radius += dt * 18;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.fromPlayer) {
      for (const e of enemyPool.items) {
        if (!e.active || e.kind === 'aa_turret' || e.hp <= 0) continue;
        const hitR = e.radius + p.radius + (p.kind === 'mine' ? 32 : 0);
        if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= hitR * hitR) {
          e.hp -= p.damage; e.flash = 0.9;
          cb.spawnFloat(e.x, e.y - 16, `-${p.damage}`, p.kind === 'lightning' ? '#82f6ff' : '#ffe8b0');
          if (p.kind === 'heavy' || p.kind === 'missile' || p.kind === 'mine') cb.spawnExplosion(p.x, p.y, p.kind === 'mine' ? 0.95 : 0.5);
          if (p.kind === 'lightning') {
            cb.spawnParticle('arc', p.x, p.y, 0, 0, 2, '#78f4ff', 0.2, 0, e.x, e.y);
            for (const o of enemyPool.items) {
              if (!o.active || o === e || o.kind === 'aa_turret' || o.hp <= 0) continue;
              if (Math.hypot(o.x - e.x, o.y - e.y) < 220) {
                o.hp -= Math.round(p.damage * 0.6); o.flash = 0.8;
                cb.spawnParticle('arc', e.x, e.y, 0, 0, 2, '#78f4ff', 0.2, 0, o.x, o.y);
                break;
              }
            }
          }
          if (e.hp <= 0) {
            cb.spawnExplosion(e.x, e.y, e.kind === 'crab' ? 1.6 : 0.95);
            onKill(e.x, e.y, ENEMY_ARCHETYPES[e.kind].xp);
            enemyPool.release(e);
          }
          projPool.release(p);
          break;
        }
      }
    } else if (player.hp > 0) {
      if ((p.x - player.x) ** 2 + (p.y - player.y) ** 2 <= (hitboxR + p.radius * 0.8) ** 2) {
        cb.damagePlayer(p.damage);
        cb.spawnExplosion(p.x, p.y, 0.45);
        projPool.release(p);
      }
    }
  }
}
