import { clamp } from './math';
import { ObjectPool } from './pool';
import { FiniteWorldMap } from './worldGen';
import { ENEMY_ARCHETYPES, EnemyKind, isGroundEnemy } from '../data/enemies';
import { COMBAT_BALANCE } from '../data/balance';
import type { EnemyScaleOpts } from '../data/worldZones';
import type { GroundRuin, PlayerState, PooledEnemy, PooledParticle, PooledProjectile, PooledSegment, SimEvent } from './simTypes';

export const CENTIPEDE_SEG_COUNT = 12;
export const CENTIPEDE_SEG_SPACING = 44;
export const KAMIKAZE_BLAST_RADIUS = 142;
export const KAMIKAZE_CORE_RADIUS = 42;

export interface SimCallbacks {
  emitEvent(e: SimEvent): void;
  spawnParticle(kind: PooledParticle['kind'], x: number, y: number, vx: number, vy: number, size: number, color: string, maxLife: number, r1?: number, x2?: number, y2?: number): void;
  spawnExplosion(x: number, y: number, scale: number, ground?: boolean): void;
  spawnFloat(x: number, y: number, text: string, color: string): void;
  damagePlayer(dmg: number, poisonDps?: number): boolean;
  applyKnockback(vx: number, vy: number): void;
  spawnRuin(x: number, y: number, seaPlatform: boolean): void;
  addLensFlash(alpha: number): void;
  recordDamageDealt?(amt: number): void;
}

export function spawnSparks(cb: SimCallbacks, x: number, y: number, count: number, color: string, minSpd: number, maxSpd: number): void {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = minSpd + Math.random() * (maxSpd - minSpd);
    cb.spawnParticle('spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp, 2 + Math.random() * 2, color, 0.25 + Math.random() * 0.2);
  }
}

export function createEmptyEnemy(): PooledEnemy {
  const segments: PooledSegment[] = [];
  for (let i = 0; i < CENTIPEDE_SEG_COUNT; i++) {
    segments.push({ x: 0, y: 0, angle: Math.PI * 0.5, radius: i === 0 ? 27 : (i === CENTIPEDE_SEG_COUNT - 1 ? 15 : 21), flash: 0 });
  }
  return {
    active: false, id: 0, kind: 'kamikaze', x: 0, y: 0, vx: 0, vy: 0, angle: 0, turretAngle: 0, speed: 0,
    hp: 1, maxHp: 1, pips: 0, maxPips: 0, radius: 16, flash: 0, defeated: false, deathTimer: 0, deathStep: 0, deathIdx: 0,
    timer: 0, aimTimer: 0, bombCooldown: 0, recoil: 0, state: 0, lockX: 0, lockY: 0, seaPlatform: false,
    hoverPhase: 0, smokeTimer: 0, dripTimer: 0,
    abilityTimer: 0, nextAbility: 0, turretCooldown: 0, turretLockTimer: 0, turretLockBeeped: false,
    dashDirX: 0, dashDirY: 0, dashHitPlayer: false,
    hookX: 0, hookY: 0, hookVx: 0, hookVy: 0, hookAngle: 0, hookCaught: false,
    phase: 0, swoopBaseAngle: 0, zigDir: 1, coilTurnDir: 1,
    sx: 0, sy: 0, cx: 0, cy: 0, segments,
    level: 1, dmgMult: 1, xpValue: 25, rivetValue: 1, poiId: '', isSupreme: false, phase2: false,
    beamTimer: 0, beamAngle: 0, parentId: 0, shielded: false, cornerAngles: [0, 0, 0, 0]
  };
}

export function resetEnemy(e: PooledEnemy): void {
  e.hp = 1; e.flash = 0; e.aimTimer = 0; e.defeated = false; e.deathTimer = 0; e.deathStep = 0; e.deathIdx = 0;
  e.hookCaught = false; e.turretLockTimer = 0; e.turretLockBeeped = false; e.state = 0; e.hoverPhase = 0;
  e.smokeTimer = 0; e.dripTimer = 0; e.recoil = 0; e.bombCooldown = 0; e.vx = 0; e.vy = 0;
  e.level = 1; e.dmgMult = 1; e.xpValue = 25; e.rivetValue = 1; e.poiId = ''; e.isSupreme = false; e.phase2 = false;
  e.beamTimer = 0; e.beamAngle = 0; e.parentId = 0; e.shielded = false; e.cornerAngles[0] = 0; e.cornerAngles[1] = 0; e.cornerAngles[2] = 0; e.cornerAngles[3] = 0;
  for (let i = 0; i < e.segments.length; i++) e.segments[i].flash = 0;
}

export function spawnEnemyFromPool(
  pool: ObjectPool<PooledEnemy>, id: number, kind: EnemyKind, x: number, y: number, angle: number,
  seaPlatform = false, ambushX = x, ambushY = y, scale?: EnemyScaleOpts
): PooledEnemy | null {
  const e = pool.acquire();
  if (!e) return null;
  const arch = ENEMY_ARCHETYPES[kind];
  const hpM = scale?.hpMult ?? 1; const spdM = scale?.speedMult ?? 1;
  const isG = isGroundEnemy(kind);
  const pips = kind === 'colossus'
    ? Math.min(8, (arch.maxPips ?? 6) + Math.floor((scale?.level ?? 1) / 35))
    : isG ? (scale?.aaPips ?? arch.maxPips ?? 2) : 0;
  const scaledHp = isG ? pips : Math.max(1, Math.round(arch.maxHp * hpM));
  e.id = id; e.kind = kind; e.x = x; e.y = y; e.angle = angle; e.turretAngle = angle; e.speed = arch.speed * spdM;
  e.hp = scaledHp; e.maxHp = scaledHp; e.pips = pips; e.maxPips = pips; e.radius = arch.radius;
  e.level = scale?.level ?? 1; e.dmgMult = scale?.dmgMult ?? 1;
  e.xpValue = Math.max(1, Math.round(arch.xp * (scale?.xpMult ?? 1)));
  e.rivetValue = Math.max(1, Math.round((arch.isBoss ? (kind === 'crab' || kind === 'centipede' ? 6 : 10) : 1) * (scale?.rivetBase ?? 1)));
  e.poiId = scale?.poiId ?? ''; e.isSupreme = !!scale?.isSupreme; e.phase2 = false; e.beamTimer = 0; e.beamAngle = 0;
  e.parentId = 0; e.shielded = false;
  if (e.isSupreme) {
    e.radius = Math.round(arch.radius * 1.28); e.maxHp = Math.round(e.maxHp * 2.2); e.hp = e.maxHp;
    e.xpValue = Math.round(e.xpValue * 2.5); e.rivetValue = Math.round(e.rivetValue * 3.5);
  }
  e.seaPlatform = seaPlatform; e.lockX = x; e.lockY = y; e.sx = x; e.sy = y; e.cx = ambushX; e.cy = ambushY;

  if (kind === 'aa_turret') { e.timer = 1.4 + Math.random() * 1.4; }
  else if (kind === 'colossus') { e.state = 0; e.timer = 1.2; e.abilityTimer = 3.8; e.aimTimer = 0; e.bombCooldown = 0; }
  else if (kind === 'crab') { e.abilityTimer = 3.4; e.nextAbility = 0; e.turretCooldown = 2.0; e.timer = 1.6; e.hookX = x; e.hookY = y; }
  else if (kind === 'leviathan') { e.abilityTimer = 2.0; e.timer = 1.5; e.nextAbility = 0; e.state = 0; }
  else if (kind === 'wasp_queen') { e.abilityTimer = 2.2; e.timer = 0.9; e.phase = 0; e.turretAngle = 0; e.state = 0; e.nextAbility = 0; }
  else if (kind === 'hive_carrier') { e.state = 0; e.timer = 0.8; e.abilityTimer = 3.0; e.shielded = false; }
  else if (kind === 'bee_queen') { e.state = 0; e.timer = 0.5; e.abilityTimer = 1.6; e.nextAbility = 0; e.phase = 0; }
  else if (kind === 'bee_worker') { e.state = 0; e.timer = 0; e.phase = Math.random() * 6.28; }
  else if (kind === 'starfish') { e.state = 0; e.timer = 0.55; e.abilityTimer = 4.6; e.turretAngle = angle; e.phase = 1.65; e.recoil = 0; }
  else if (kind === 'mining_drone') { e.state = 0; e.timer = 0.8 + Math.random() * 0.7; e.phase = Math.random() * 6.28; }
  else if (kind === 'mining_crane') { e.state = 0; e.timer = 2.8; e.abilityTimer = 4.2; e.angle = 0; e.hookX = x + 195; e.hookY = y; e.hookAngle = 0; e.phase = 195; }
  else if (kind === 'mining_mothership') { e.state = 0; e.timer = 1.4; e.abilityTimer = 3.4; e.nextAbility = 0; e.beamTimer = 0; }
  else if (kind === 'centipede') {
    e.timer = 2.8; e.swoopBaseAngle = angle; e.coilTurnDir = Math.random() < 0.5 ? 1 : -1; e.zigDir = 1; e.speed = 215 * spdM;
    const backX = -Math.cos(angle); const backY = -Math.sin(angle);
    for (let i = 0; i < CENTIPEDE_SEG_COUNT; i++) {
      const s = e.segments[i];
      s.x = x + backX * i * CENTIPEDE_SEG_SPACING; s.y = y + backY * i * CENTIPEDE_SEG_SPACING;
      s.angle = angle; s.radius = i === 0 ? 27 : (i === CENTIPEDE_SEG_COUNT - 1 ? 15 : 21); s.flash = 0;
    }
  } else { e.timer = 0; e.phase = 0.92; }
  return e;
}

export function findLandSpawn(
  world: FiniteWorldMap, ax: number, ay: number, heading: number,
  enemyPool: ObjectPool<PooledEnemy>, ruins: GroundRuin[], startR = 300
): { x: number; y: number; sea: boolean } {
  const tooClose = (wx: number, wy: number, minD: number): boolean => {
    const m2 = minD * minD;
    for (let i = 0; i < enemyPool.items.length; i++) {
      const o = enemyPool.items[i];
      if (!o.active || !isGroundEnemy(o.kind)) continue;
      if ((o.x - wx) ** 2 + (o.y - wy) ** 2 < m2) return true;
    }
    for (let i = 0; i < ruins.length; i++) {
      if ((ruins[i].x - wx) ** 2 + (ruins[i].y - wy) ** 2 < m2 * 0.65) return true;
    }
    return false;
  };
  const rings = [startR, startR + 100, startR + 220, startR + 360, startR + 500];
  for (const rad of rings) {
    for (let s = 0; s < 16; s++) {
      const off = (s % 2 === 0 ? 1 : -1) * Math.ceil(s / 2) * (Math.PI / 8);
      const ang = heading + off + (Math.random() - 0.5) * 0.16;
      const wx = ax + Math.cos(ang) * rad;
      const wy = ay + Math.sin(ang) * rad;
      if (tooClose(wx, wy, 230)) continue;
      if (world.sample(wx, wy).elevation > 0.505) return { x: wx, y: wy, sea: false };
    }
  }
  const ang = heading + (Math.random() - 0.5) * 1.4;
  let sx = ax + Math.cos(ang) * startR;
  let sy = ay + Math.sin(ang) * startR;
  if (tooClose(sx, sy, 200)) { sx += Math.cos(ang + 1.1) * 230; sy += Math.sin(ang + 1.1) * 230; }
  return { x: sx, y: sy, sea: true };
}

export function getEnemyClosestPoint(e: PooledEnemy, px: number, py: number): { x: number; y: number } {
  if (e.kind !== 'centipede') return { x: e.x, y: e.y };
  let best = e.segments[0];
  let bestD2 = Infinity;
  for (let i = 0; i < e.segments.length; i++) {
    const s = e.segments[i];
    const d2 = (s.x - px) ** 2 + (s.y - py) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = s; }
  }
  return best;
}

export function beginCrabDeath(e: PooledEnemy, cb: SimCallbacks): void {
  if (e.defeated) return;
  e.defeated = true; e.state = 0; e.hookCaught = false; e.deathTimer = 1.6; e.deathStep = 0;
  cb.emitEvent({ type: 'shake', mag: 14, dur: 0.7 });
  cb.spawnExplosion(e.x, e.y, 1.55);
}

export function beginCentipedeDeath(e: PooledEnemy, cb: SimCallbacks): void {
  if (e.defeated) return;
  e.defeated = true; e.deathIdx = 0; e.deathStep = 0; e.deathTimer = 1.9;
  cb.emitEvent({ type: 'shake', mag: 14, dur: 0.8 });
  cb.spawnExplosion(e.segments[0].x, e.segments[0].y, 1.3);
  spawnSparks(cb, e.segments[0].x, e.segments[0].y, 16, '#8eff4e', 90, 260);
}

export function beginGenericBossDeath(e: PooledEnemy, cb: SimCallbacks): void {
  if (e.defeated) return;
  e.defeated = true; e.state = 0; e.deathTimer = 1.25; e.deathStep = 0; e.beamTimer = 0;
  cb.emitEvent({ type: 'shake', mag: 12, dur: 0.65 });
  cb.spawnExplosion(e.x, e.y, 1.45);
}

export function updateGenericBossDeath(
  dt: number, e: PooledEnemy, enemyPool: ObjectPool<PooledEnemy>, cb: SimCallbacks, groundRuin = false
): boolean {
  if (!e.defeated) return false;
  e.deathTimer -= dt;
  e.deathStep += dt;
  if (e.deathStep >= 0.22) {
    e.deathStep = 0;
    const ox = e.x + (Math.random() - 0.5) * e.radius * 1.4;
    const oy = e.y + (Math.random() - 0.5) * e.radius * 1.4;
    cb.spawnExplosion(ox, oy, 1.1 + Math.random() * 0.45, groundRuin);
  }
  if (e.deathTimer <= 0) {
    cb.spawnExplosion(e.x, e.y, 1.85, groundRuin);
    if (groundRuin) cb.spawnRuin(e.x, e.y, e.seaPlatform);
    enemyPool.release(e);
  }
  return true;
}

export function triggerEnemyDeath(
  e: PooledEnemy, player: PlayerState, enemyPool: ObjectPool<PooledEnemy>,
  cb: SimCallbacks, onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void
): void {
  if (e.kind === 'crab') beginCrabDeath(e, cb);
  else if (e.kind === 'centipede') beginCentipedeDeath(e, cb);
  else if (e.kind === 'leviathan' || e.kind === 'wasp_queen' || e.kind === 'hive_carrier' || e.kind === 'bee_queen' || e.kind === 'starfish' || e.kind === 'vault_airship') beginGenericBossDeath(e, cb);
  else if (e.kind === 'airship_missile') e.defeated = true;
  else if (e.kind === 'bee_worker') { cb.spawnExplosion(e.x, e.y, 0.58); spawnSparks(cb, e.x, e.y, 6, '#a6ff58', 50, 145); enemyPool.release(e); }
  else detonateKamikaze(e, player, enemyPool, cb, onKill, false);
}

export function detonateKamikaze(
  drone: PooledEnemy, player: PlayerState, enemyPool: ObjectPool<PooledEnemy>,
  cb: SimCallbacks, onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void, direct = false
): void {
  if (!drone.active || drone.defeated) return;
  drone.defeated = true;
  const ex = drone.x; const ey = drone.y; const dmgScale = drone.dmgMult || 1;
  enemyPool.release(drone);

  const falloff = (d: number): number => {
    if (d > KAMIKAZE_BLAST_RADIUS) return 0;
    if (d <= KAMIKAZE_CORE_RADIUS) return 1.0;
    return clamp(1.0 - ((d - KAMIKAZE_CORE_RADIUS) / (KAMIKAZE_BLAST_RADIUS - KAMIKAZE_CORE_RADIUS)) * 0.76, 0.24, 1.0);
  };
  cb.spawnExplosion(ex, ey, 1.15);
  cb.spawnParticle('ring', ex, ey, 0, 0, 14, '#ff8a36', 0.48, KAMIKAZE_BLAST_RADIUS);
  cb.spawnParticle('ring', ex, ey, 0, 0, 8, '#fff2b0', 0.28, KAMIKAZE_CORE_RADIUS * 1.45);
  cb.emitEvent({ type: 'kamikaze_boom' }); cb.emitEvent({ type: 'shake', mag: 9.5, dur: 0.3 });

  if (player.hp > 0) {
    const pdx = player.x - ex; const pdy = player.y - ey; const pDist = Math.hypot(pdx, pdy);
    const f = falloff(Math.max(0, pDist - 6));
    if (f > 0) {
      const dmg = Math.max(6, Math.round(COMBAT_BALANCE.droneBlastDamage * dmgScale * f));
      if (cb.damagePlayer(dmg)) {
        cb.spawnFloat(player.x, player.y - 24, direct || f >= 0.85 ? `-${dmg}` : `ÁREA -${dmg}`, '#ff9452');
        const nd = pDist || 1; cb.applyKnockback((pdx / nd) * (200 + 220 * f), (pdy / nd) * (200 + 220 * f));
      }
    }
  }
  const chain: PooledEnemy[] = [];
  for (let i = 0; i < enemyPool.items.length; i++) {
    const o = enemyPool.items[i];
    if (!o.active || o.defeated || o.shielded || o === drone || isGroundEnemy(o.kind)) continue;
    const pt = getEnemyClosestPoint(o, ex, ey); const bDist = Math.hypot(pt.x - ex, pt.y - ey);
    if (o.kind !== 'kamikaze') {
      const f = falloff(Math.max(0, bDist - o.radius * 0.8));
      if (f > 0) {
        const dmg = Math.round(135 * f); o.hp = Math.max(0, o.hp - dmg);
        if (o.kind === 'hive_carrier' && !o.phase2 && o.hp < Math.ceil(o.maxHp * 0.5)) o.hp = Math.ceil(o.maxHp * 0.5);
        o.flash = 0.85;
        if (o.kind === 'centipede') for (const seg of o.segments) if (Math.hypot(seg.x - ex, seg.y - ey) <= KAMIKAZE_BLAST_RADIUS + seg.radius) seg.flash = 0.9;
        cb.spawnFloat(pt.x, pt.y - 24, `-${dmg}`, '#ffd966');
        if (o.hp <= 0) { onKill(pt.x, pt.y, o.xpValue, o.rivetValue, ENEMY_ARCHETYPES[o.kind].isBoss, o.isSupreme, o.kind); triggerEnemyDeath(o, player, enemyPool, cb, onKill); }
      }
    } else {
      const f = falloff(bDist);
      if (f > 0) { o.hp -= Math.round(68 * f); o.flash = 0.9; if (o.hp <= 0) chain.push(o); }
    }
  }
  for (let i = 0; i < chain.length; i++) {
    if (chain[i].active && !chain[i].defeated) {
      onKill(chain[i].x, chain[i].y, chain[i].xpValue, chain[i].rivetValue, ENEMY_ARCHETYPES[chain[i].kind].isBoss, chain[i].isSupreme, chain[i].kind);
      detonateKamikaze(chain[i], player, enemyPool, cb, onKill, false);
    }
  }
}

export function spawnEnemyBullet(
  projPool: ObjectPool<PooledProjectile>, x: number, y: number, ang: number,
  speed: number, dmg: number, radius: number, kind: 'shell' | 'orb'
): void {
  const s = projPool.acquire();
  if (!s) return;
  s.fromPlayer = false; s.kind = kind;
  s.x = x; s.y = y; s.x0 = x; s.y0 = y; s.tx = x; s.ty = y;
  s.vx = Math.cos(ang) * speed; s.vy = Math.sin(ang) * speed;
  s.angle = ang; s.speed = speed; s.damage = dmg; s.radius = radius;
  s.life = 0; s.maxLife = 3.0; s.z = 1; s.vz = 0;
  s.targetId = 0; s.hitChecked = false; s.flybyDone = false;
}

/** True when any Boss or Mega Boss encounter is currently active (limits screen to 1 Boss/Mega Boss). */
export function hasActiveBossOrMega(
  enemyPool: ObjectPool<PooledEnemy>,
  ascensionActive: boolean,
  miningMissionKind?: string | null
): boolean {
  if (ascensionActive || miningMissionKind === 'raid') return true;
  for (let i = 0; i < enemyPool.items.length; i++) {
    const e = enemyPool.items[i];
    if (e.active && !e.defeated && ENEMY_ARCHETYPES[e.kind].isBoss) return true;
  }
  return false;
}
