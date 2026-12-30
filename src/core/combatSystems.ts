import { angleDiff, clamp } from './math';
import { ObjectPool } from './pool';
import { AircraftBuild, ComputedStats, HULL_SOCKETS } from '../data/modules';
import { ENEMY_ARCHETYPES, isGroundEnemy } from '../data/enemies';
import { t } from '../i18n';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { getEnemyClosestPoint, SimCallbacks, spawnSparks, triggerEnemyDeath } from './enemyHelpers';
import { isBlockedByWaspShield } from './bossWaspSystem';
import { applyColossusBombHit } from './bossColossusSystem';
import { consumeFrontAmmo, wearModuleSlot } from './inventorySystem';
import { AMMO_DAMAGE_MULT, type InventoryState } from '../data/items';

function findNearestAirEnemy(x: number, y: number, pool: ObjectPool<PooledEnemy>, maxRange = 760): { enemy: PooledEnemy; px: number; py: number } | null {
  let best: PooledEnemy | null = null;
  let bx = x; let by = y;
  let bestD2 = maxRange * maxRange;
  for (let i = 0; i < pool.items.length; i++) {
    const e = pool.items[i];
    if (!e.active || e.defeated || isGroundEnemy(e.kind) || e.hp <= 0) continue;
    const pt = getEnemyClosestPoint(e, x, y);
    const d2 = (pt.x - x) ** 2 + (pt.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = e; bx = pt.x; by = pt.y; }
  }
  return best ? { enemy: best, px: bx, py: by } : null;
}

export function firePlayerWeapons(
  dt: number, player: PlayerState, build: AircraftBuild, stats: ComputedStats,
  enemyPool: ObjectPool<PooledEnemy>, projPool: ObjectPool<PooledProjectile>, cb: SimCallbacks,
  extraTarget?: { px: number; py: number } | null, inv?: InventoryState, freeAmmo = false
): void {
  if (player.hp <= 0) return;

  const rawAir = findNearestAirEnemy(player.x, player.y, enemyPool, 780);
  const found = !rawAir ? (extraTarget ?? null) : (!extraTarget ? rawAir : ((extraTarget.px - player.x) ** 2 + (extraTarget.py - player.y) ** 2 < (rawAir.px - player.x) ** 2 + (rawAir.py - player.y) ** 2 ? extraTarget : rawAir));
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
  if (found && player.fireCd <= 0) {
    const toT = Math.atan2(found.py - player.y, found.px - player.x);
    const diff = angleDiff(player.angle, toT);
    const aim = Math.abs(diff) < 0.72 ? player.angle + clamp(diff, -0.4, 0.4) : player.angle;
    const f = build.slots.front;
    const ammo = freeAmmo ? { ok: true, dmgMult: inv ? (AMMO_DAMAGE_MULT[inv.equippedAmmo] ?? 1) : 1 } : (inv ? consumeFrontAmmo(inv) : { ok: true, dmgMult: 1 });
    if (ammo.ok) {
      const fDmg = dmgM * ammo.dmgMult;
      if (f === 'cannon') {
        spawn('heavy', player.x + cosA * 34, player.y + sinA * 34, aim, 610 * spdM, 46 * fDmg, 8, 1.25);
        player.fireCd = 0.42 / stats.fireRateMult; cb.emitEvent({ type: 'shoot', weapon: 'cannon' });
      } else if (f === 'gatling') {
        spawn('tracer', player.x + cosA * 36, player.y + sinA * 36, aim + (Math.random() - 0.5) * 0.14, 780 * spdM, 8 * fDmg, 4, 1.0);
        player.fireCd = 0.075 / stats.fireRateMult; cb.emitEvent({ type: 'shoot', weapon: 'gatling' });
      } else {
        for (const side of [-10, 10]) spawn('tracer', player.x + cosA * 22 + perpX * side, player.y + sinA * 22 + perpY * side, aim, 740 * spdM, 12 * fDmg, 4.5, 1.05);
        player.fireCd = 0.14 / stats.fireRateMult; cb.emitEvent({ type: 'shoot', weapon: 'mg' });
      }
      if (!freeAmmo) wearModuleSlot(build, 'front', f === 'gatling' ? 0.04 : (f === 'cannon' ? 0.22 : 0.12));
    } else {
      player.fireCd = 0.35;
    }
    if (build.slots.side === 'wing_guns') {
      for (const side of [-1, 1]) spawn('tracer', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), aim + side * 0.14, 720 * spdM, 10 * dmgM, 4, 1.0);
    }
  }

  player.sideCd = Math.max(0, player.sideCd - dt);
  if (found && player.sideCd <= 0) {
    if (build.slots.side === 'missiles') {
      for (const side of [-1, 1]) spawn('missile', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), player.angle + side * 0.28, 450 * spdM, 34 * dmgM, 6, 2.3);
      player.sideCd = 1.65 / stats.fireRateMult; cb.emitEvent({ type: 'shoot', weapon: 'missile' });
    } else if (build.slots.side === 'tesla') {
      const tDiff = angleDiff(player.angle, Math.atan2(found.py - player.y, found.px - player.x));
      const tAim = Math.abs(tDiff) < 0.85 ? player.angle + clamp(tDiff, -0.5, 0.5) : player.angle;
      for (const side of [-1, 1]) spawn('lightning', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), tAim + side * 0.08, 670 * spdM, 17 * dmgM, 7, 1.05);
      player.sideCd = 0.52 / stats.fireRateMult; cb.emitEvent({ type: 'shoot', weapon: 'tesla' });
    }
  }

  player.flamerCd = Math.max(0, player.flamerCd - dt);
  if (found && build.slots.side === 'flamer' && player.flamerCd <= 0) {
    const fd = Math.hypot(found.px - player.x, found.py - player.y);
    const fDiff = angleDiff(player.angle, Math.atan2(found.py - player.y, found.px - player.x));
    if (fd < 540 && (Math.abs(fDiff) < 1.08 || fd < 210)) {
      const fAim = player.angle + clamp(fDiff, -0.52, 0.52); const fSpd = Math.max(660, player.speed + 680 * spdM);
      for (const side of [-1, 1]) spawn('flamer', player.x - cosA * sk.wingY * sScale + perpX * (side * sk.sideX * sScale), player.y - sinA * sk.wingY * sScale + perpY * (side * sk.sideX * sScale), fAim + (Math.random() - 0.5) * 0.26, fSpd, 10 * dmgM, 11, 0.82);
      player.flamerCd = 0.085 / stats.fireRateMult; cb.emitEvent({ type: 'shoot', weapon: 'flamer' });
    }
  }

  player.rearCd = Math.max(0, player.rearCd - dt);
  if (build.slots.rear === 'turret') {
    if (found) {
      const want = Math.atan2(found.py - player.y, found.px - player.x);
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

  player.mineCd = Math.max(0, player.mineCd - dt);
  if (found && build.slots.rear === 'mines' && player.mineCd <= 0) {
    spawn('mine', player.x - cosA * 32, player.y - sinA * 32, player.angle + Math.PI, 80, 75 * dmgM, 10, 8.5);
    player.mineCd = 2.2;
    cb.emitEvent({ type: 'shoot', weapon: 'mine' });
  }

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

function applyEnemyHit(
  e: PooledEnemy, isHead: boolean, hitX: number, hitY: number, p: PooledProjectile,
  player: PlayerState, enemyPool: ObjectPool<PooledEnemy>, cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void, radarTargetId = 0
): void {
  if (e.shielded) {
    cb.emitEvent({ type: 'boss_shield' }); spawnSparks(cb, hitX, hitY, 3, '#ffe478', 60, 150);
    if (e.flash <= 0.1) cb.spawnFloat(hitX, hitY - 18, t('boss.armored_block'), '#ffe066');
    e.flash = 0.4; return;
  }
  const amp = radarTargetId > 0 && e.id === radarTargetId ? 1.45 : 1;
  const dmg = Math.round((isHead ? p.damage * 1.25 : p.damage) * amp);
  e.hp = Math.max(0, e.hp - dmg);
  cb.recordDamageDealt?.(dmg);
  if (e.kind === 'hive_carrier' && !e.phase2 && e.hp < Math.ceil(e.maxHp * 0.5)) e.hp = Math.ceil(e.maxHp * 0.5);
  e.flash = 0.85;
  cb.emitEvent({ type: 'armor_hit' });
  spawnSparks(cb, hitX, hitY, isHead ? 5 : 3, e.kind === 'centipede' ? '#a6ff62' : '#ffd27a', 55, 165);
  if (isHead || amp > 1 || Math.random() < 0.45) {
    cb.spawnFloat(hitX, hitY - 14, isHead || amp > 1 ? `-${dmg}!` : `-${dmg}`, p.kind === 'lightning' ? '#82f6ff' : (amp > 1 ? '#68f2ff' : (isHead ? '#d2ff68' : '#ffe8b0')));
  }
  if (p.kind === 'heavy' || p.kind === 'missile' || p.kind === 'mine') cb.spawnExplosion(hitX, hitY, p.kind === 'mine' ? 0.95 : 0.5);
  if (p.kind === 'lightning') {
    cb.spawnParticle('arc', hitX, hitY, 0, 0, 2, '#78f4ff', 0.2, 0, e.x, e.y);
    for (const o of enemyPool.items) {
      if (!o.active || o.defeated || o.shielded || o === e || isGroundEnemy(o.kind) || o.hp <= 0) continue;
      const opt = getEnemyClosestPoint(o, hitX, hitY);
      if (Math.hypot(opt.x - hitX, opt.y - hitY) < 220) {
        const arcDmg = Math.round(dmg * 0.6); o.hp = Math.max(0, o.hp - arcDmg); cb.recordDamageDealt?.(arcDmg);
        if (o.kind === 'hive_carrier' && !o.phase2 && o.hp < Math.ceil(o.maxHp * 0.5)) o.hp = Math.ceil(o.maxHp * 0.5);
        o.flash = 0.8;
        cb.spawnParticle('arc', hitX, hitY, 0, 0, 2, '#78f4ff', 0.2, 0, opt.x, opt.y);
        if (o.hp <= 0) { onKill(opt.x, opt.y, o.xpValue, o.rivetValue, ENEMY_ARCHETYPES[o.kind].isBoss, o.isSupreme, o.kind); triggerEnemyDeath(o, player, enemyPool, cb, onKill); }
        break;
      }
    }
  }
  if (e.hp <= 0) { onKill(hitX, hitY, e.xpValue, e.rivetValue, ENEMY_ARCHETYPES[e.kind].isBoss, e.isSupreme, e.kind); triggerEnemyDeath(e, player, enemyPool, cb, onKill); }
}

export function updateProjectiles(
  dt: number, player: PlayerState, hitboxR: number,
  enemyPool: ObjectPool<PooledEnemy>, projPool: ObjectPool<PooledProjectile>,
  cb: SimCallbacks, onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void, radarTargetId = 0
): void {
  const items = projPool.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p.active) continue;
    p.life += dt;

    if (p.kind === 'bomb') {
      const u = clamp(p.life / p.maxLife, 0, 1); p.z = 1 - u * u;
      p.x = p.x0 + (p.tx - p.x0) * u; p.y = p.y0 + (p.ty - p.y0) * u;
      if (u >= 1) {
        cb.spawnExplosion(p.tx, p.ty, 1.08, true);
        cb.emitEvent({ type: 'shake', mag: 6.2, dur: 0.25 });
        for (const e of enemyPool.items) {
          if (!e.active || e.defeated || !isGroundEnemy(e.kind)) continue;
          const hitR = e.kind === 'colossus' ? 92 : 58;
          if (e.id === p.targetId || Math.hypot(e.x - p.tx, e.y - p.ty) < hitR) {
            if (e.kind === 'colossus') { applyColossusBombHit(e, cb, onKill); break; }
            e.pips -= 1; e.hp = e.pips; e.flash = 1; cb.recordDamageDealt?.(100);
            if (e.pips <= 0) {
              cb.spawnRuin(e.x, e.y, e.seaPlatform); cb.spawnExplosion(e.x, e.y, 1.5, true);
              cb.spawnFloat(e.x, e.y - 30, 'TORRE DESTRUÍDA!', '#ffbe55');
              onKill(e.x, e.y, e.xpValue, e.rivetValue, false, false, e.kind); enemyPool.release(e);
            } else cb.spawnFloat(e.x, e.y - 26, `-1 (${e.pips}/${e.maxPips})`, '#ffd86b');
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
        if (Math.hypot(p.x - player.x, p.y - player.y) <= hitboxR + 15) {
          p.hitChecked = true; cb.damagePlayer(p.damage); cb.spawnExplosion(p.x, p.y, 0.72);
          projPool.release(p); continue;
        }
      }
      if (p.z >= 1.0 && p.targetId === 0) {
        p.targetId = 1; cb.spawnParticle('ring', p.tx, p.ty, 0, 0, 10, '#ffb862', 0.28, 34);
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + Math.random() * 0.6;
          cb.spawnParticle('smoke', p.tx, p.ty, Math.cos(a) * 28, Math.sin(a) * 28, 8, '#26282e', 0.48);
        }
      }
      if (p.z >= 1.42 && !p.flybyDone) {
        p.flybyDone = true; cb.addLensFlash(0.28);
        cb.emitEvent({ type: 'aa_flyby' }); cb.emitEvent({ type: 'shake', mag: 2.4, dur: 0.12 });
      }
      if (p.z >= 2.55) projPool.release(p);
      continue;
    }

    if (p.life >= p.maxLife) { projPool.release(p); continue; }
    if (p.kind === 'missile') {
      const f = findNearestAirEnemy(p.x, p.y, enemyPool, 720);
      if (f) {
        p.angle += clamp(angleDiff(p.angle, Math.atan2(f.py - p.y, f.px - p.x)), -4.5 * dt, 4.5 * dt);
        p.vx = Math.cos(p.angle) * p.speed; p.vy = Math.sin(p.angle) * p.speed;
      }
    } else if (p.kind === 'curved') {
      p.angle += p.vz * dt; p.vx = Math.cos(p.angle) * p.speed; p.vy = Math.sin(p.angle) * p.speed;
    } else if (p.kind === 'mine') {
      const d = Math.pow(0.06, dt); p.vx *= d; p.vy *= d; p.angle += dt * 1.5;
    } else if (p.kind === 'flamer' && p.fromPlayer) {
      const d = Math.pow(0.5, dt); p.vx *= d; p.vy *= d; p.radius += dt * 30;
    } else if (p.kind === 'flame' || p.kind === 'flamer' || p.kind === 'arc_pulse') {
      const d = Math.pow(0.24, dt); p.vx *= d; p.vy *= d; p.radius += dt * 18;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;

    if (p.fromPlayer) {
      for (const e of enemyPool.items) {
        if (!e.active || e.defeated || isGroundEnemy(e.kind) || e.hp <= 0) continue;
        if (e.kind === 'centipede') {
          let hit = false;
          for (let sIdx = 0; sIdx < e.segments.length; sIdx++) {
            const seg = e.segments[sIdx];
            const hr = seg.radius + p.radius + (p.kind === 'mine' ? 32 : 0);
            if ((seg.x - p.x) ** 2 + (seg.y - p.y) ** 2 <= hr * hr) {
              seg.flash = 0.85; applyEnemyHit(e, sIdx === 0, p.x, p.y, p, player, enemyPool, cb, onKill, radarTargetId);
              hit = true; break;
            }
          }
          if (hit) { projPool.release(p); break; }
        } else {
          const hitR = e.radius + p.radius + (p.kind === 'mine' ? 32 : 0);
          if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= hitR * hitR) {
            if (e.kind === 'wasp_queen' && isBlockedByWaspShield(e, p.x, p.y)) {
              spawnSparks(cb, p.x, p.y, 4, '#ffe688', 70, 170);
              cb.emitEvent({ type: 'boss_shield' }); projPool.release(p); break;
            }
            applyEnemyHit(e, false, p.x, p.y, p, player, enemyPool, cb, onKill, radarTargetId);
            projPool.release(p); break;
          }
        }
      }
    } else if (player.hp > 0 && p.targetId < 200) {
      if ((p.x - player.x) ** 2 + (p.y - player.y) ** 2 <= (hitboxR + p.radius * 0.8) ** 2) {
        cb.damagePlayer(p.damage); cb.spawnExplosion(p.x, p.y, 0.45); projPool.release(p);
      }
    }
  }
}
