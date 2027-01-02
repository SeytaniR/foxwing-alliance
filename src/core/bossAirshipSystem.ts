import { angleDiff, clamp } from './math';
import { t } from '../i18n';
import { HERO_SPECIES, HEROES, getHeroDef } from '../data/heroes';
import { ENEMY_ARCHETYPES, isGroundEnemy } from '../data/enemies';
import { ITEMS, type InventoryState, type ItemId } from '../data/items';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { type SimCallbacks, spawnSparks, triggerEnemyDeath, updateGenericBossDeath } from './enemyHelpers';
import { spawnRebelFighter } from './miningCombat';
import type { EncounterState } from './encounterTypes';
import type { GameSimulation } from './simulation';

export const AIRSHIP_FIELD_RADIUS = 390;
export const AIRSHIP_MISSILE_BLAST_R = 135;

// Exact Phase 2 corner turret offsets in ship-local coords (forward = +X, right = +Y)
// Measured from airship_p2.png (aspect w/h=0.4414, drawH=320 => drawW=141.25)
export const AIRSHIP_CORNERS: ReadonlyArray<{ fwd: number; side: number; outLocalAng: number }> = [
  { fwd: 100,  side: -49.6, outLocalAng: -0.72 }, // Front-Left
  { fwd: 100,  side:  49.6, outLocalAng:  0.72 }, // Front-Right
  { fwd: -80.6, side: -46.7, outLocalAng: -2.42 }, // Rear-Left
  { fwd: -80.6, side:  46.7, outLocalAng:  2.42 }  // Rear-Right
];

function fireAirshipProj(
  projPool: GameSimulation['projPool'], kind: PooledProjectile['kind'],
  x: number, y: number, ang: number, speed: number, dmg: number, radius: number, life: number, omega = 0
): void {
  const pr = projPool.acquire(); if (!pr) return;
  pr.fromPlayer = false; pr.kind = kind; pr.x = x; pr.y = y; pr.x0 = x; pr.y0 = y; pr.tx = x; pr.ty = y;
  pr.angle = ang; pr.speed = speed; pr.vx = Math.cos(ang) * speed; pr.vy = Math.sin(ang) * speed;
  pr.damage = Math.max(1, Math.round(dmg)); pr.radius = radius; pr.life = 0; pr.maxLife = life;
  pr.z = 1; pr.vz = omega; pr.targetId = 0; pr.hitChecked = false; pr.flybyDone = false;
}

/** Spawns the Iron Vault Airship Mega Boss with Rebel escorts and Rival hunters. */
export function spawnVaultAirship(sim: GameSimulation, x?: number, y?: number, forceRivals = false): PooledEnemy | null {
  for (const o of sim.enemyPool.items) if (o.active && ENEMY_ARCHETYPES[o.kind].isBoss) sim.enemyPool.release(o);
  const a = sim.player.angle;
  const sx = x ?? sim.player.x + Math.cos(a) * 560;
  const sy = y ?? sim.player.y + Math.sin(a) * 560;
  const ship = sim.spawnEnemyAt('vault_airship', sx, sy, '');
  if (!ship) return null;
  ship.sx = sx; ship.sy = sy; ship.abilityTimer = 5.5; ship.turretCooldown = 2.6;
  ship.timer = 0.85; ship.nextAbility = 0; ship.dripTimer = 0; ship.cornerAngles = [0, 0, 0, 0];
  ship.turretAngle = Math.atan2(sim.player.y - sy, sim.player.x - sx);

  // Spawn 5-6 rebel raiders guarding the treasure airship
  const pSp = getHeroDef(sim.heroId).species;
  const rebelCount = 5 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < rebelCount; i++) {
    const ra = (i / rebelCount) * Math.PI * 2;
    const npc = spawnRebelFighter(sim.encounters, sim.heroId, sim.worldTier, sx + Math.cos(ra) * 260, sy + Math.sin(ra) * 260, ra + Math.PI * 0.5, 'rebel');
    npc.missionTag = 'airship_rebel';
    npc.customLabel = t('boss.airship_rebel_tag');
  }
  // 65% chance (or forced on GM QA) of rival clan pilots actively attacking the airship
  if (forceRivals || Math.random() < 0.65) {
    const enemyClans = HERO_SPECIES.filter((sp) => sp !== pSp);
    const clan = enemyClans[Math.floor(Math.random() * enemyClans.length)];
    const rCount = 1 + (Math.random() < 0.6 ? 1 : 0);
    const pool = HEROES.filter((h) => h.species === clan);
    for (let i = 0; i < rCount; i++) {
      const hero = pool[i % pool.length];
      const ra = a + Math.PI + (i === 0 ? -0.75 : 0.75);
      const npc = spawnRebelFighter(sim.encounters, sim.heroId, sim.worldTier, sx + Math.cos(ra) * 340, sy + Math.sin(ra) * 340, Math.atan2(sy - (sy + Math.sin(ra) * 340), sx - (sx + Math.cos(ra) * 340)), 'rebel', clan, hero.id);
      npc.missionTag = 'airship_rival'; npc.isRebel = false; npc.customLabel = t('boss.airship_rival_tag');
    }
  }
  sim.events.push({ type: 'boss_roar' }, { type: 'shake', mag: 8, dur: 0.35 });
  sim.floats.push({ x: sx, y: sy - 90, vy: -24, text: t('boss.airship_alert'), color: '#ffd966', life: 0, maxLife: 1.5 });
  return ship;
}

/** AoE detonation for airship homing missiles (on hit, expiry, or shot down mid-flight). */
export function detonateAirshipMissile(
  m: PooledEnemy, player: PlayerState, enemyPool: GameSimulation['enemyPool'],
  enc: EncounterState, cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void
): void {
  if (!m.active) return;
  const ex = m.x; const ey = m.y; const dmgBase = 34 * (m.dmgMult || 1); const pid = m.parentId;
  enemyPool.release(m);
  cb.spawnExplosion(ex, ey, 1.35);
  cb.spawnParticle('ring', ex, ey, 0, 0, 12, '#ff7828', 0.44, AIRSHIP_MISSILE_BLAST_R);
  cb.emitEvent({ type: 'kamikaze_boom' }); cb.emitEvent({ type: 'shake', mag: 8, dur: 0.25 });

  const falloff = (d: number) => d > AIRSHIP_MISSILE_BLAST_R ? 0 : Math.max(0.28, 1 - (d / AIRSHIP_MISSILE_BLAST_R) * 0.72);
  if (player.hp > 0) {
    const f = falloff(Math.hypot(player.x - ex, player.y - ey));
    if (f > 0 && cb.damagePlayer(Math.max(5, Math.round(dmgBase * f)))) {
      const nd = Math.hypot(player.x - ex, player.y - ey) || 1;
      cb.applyKnockback(((player.x - ex) / nd) * 260 * f, ((player.y - ey) / nd) * 260 * f);
    }
  }
  for (let j = enc.pilots.length - 1; j >= 0; j--) {
    const n = enc.pilots[j]; const f = falloff(Math.hypot(n.x - ex, n.y - ey));
    if (f <= 0) continue;
    n.hp -= Math.round(dmgBase * 2.2 * f); n.flash = 0.9;
    if (n.hp <= 0) { cb.spawnExplosion(n.x, n.y, 1.0); enc.pilots.splice(j, 1); }
  }
  for (const o of enemyPool.items) {
    if (!o.active || o.defeated || o.id === pid || isGroundEnemy(o.kind) || o.kind === 'airship_missile') continue;
    const f = falloff(Math.hypot(o.x - ex, o.y - ey) - o.radius * 0.5);
    if (f <= 0) continue;
    o.hp = Math.max(0, o.hp - Math.round(120 * f)); o.flash = 0.85;
    if (o.hp <= 0) { onKill(o.x, o.y, o.xpValue, o.rivetValue, ENEMY_ARCHETYPES[o.kind].isBoss, o.isSupreme, o.kind); triggerEnemyDeath(o, player, enemyPool, cb, onKill); }
  }
}

function findNearestAircraft(x: number, y: number, player: PlayerState, enc: EncounterState, maxR: number): { x: number; y: number } | null {
  let best = maxR * maxR; let out: { x: number; y: number } | null = null;
  if (player.hp > 0) { const d2 = (player.x - x) ** 2 + (player.y - y) ** 2; if (d2 < best) { best = d2; out = { x: player.x, y: player.y }; } }
  for (const n of enc.pilots) {
    const d2 = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d2 < best) { best = d2; out = { x: n.x, y: n.y }; }
  }
  return out;
}

function emitShrapnelWave(projPool: GameSimulation['projPool'], e: PooledEnemy, count: number, offsetAng: number): void {
  const dmg = Math.round(15 * e.dmgMult);
  for (let i = 0; i < count; i++) {
    const a = offsetAng + (i / count) * Math.PI * 2;
    fireAirshipProj(projPool, 'shrapnel', e.x + Math.cos(a) * 62, e.y + Math.sin(a) * 62, a, 245, dmg, 6.2, 3.0);
  }
}

function updateOneAirship(
  dt: number, e: PooledEnemy, sim: GameSimulation, cb: SimCallbacks
): void {
  if (updateGenericBossDeath(dt, e, sim.enemyPool, cb)) return;
  const p = sim.player; const enc = sim.encounters;
  e.hoverPhase += dt; e.recoil = Math.max(0, e.recoil - dt * 4.5);

  // Phase 2 trigger at 50% HP: shed armor, reveal cargo, slim hitbox, speed up, 4 outward corner cannons
  if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true; e.radius = 74; e.speed = 78; e.state = 0; e.abilityTimer = 4.2; e.timer = 1.0;
    cb.emitEvent({ type: 'boss_roar' }); cb.emitEvent({ type: 'shake', mag: 12, dur: 0.45 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cb.spawnExplosion(e.x + Math.cos(a) * 58, e.y + Math.sin(a) * 58, 0.9);
      spawnSparks(cb, e.x + Math.cos(a) * 54, e.y + Math.sin(a) * 54, 6, '#ffc858', 80, 210);
    }
    cb.spawnParticle('ring', e.x, e.y, 0, 0, 24, '#ff9838', 0.55, 240);
    cb.spawnFloat(e.x, e.y - 68, t('boss.airship_p2'), '#ffaa44');
  }

  // Cruise toward/around player slowly (faster in Phase 2)
  const dx = p.x - e.x; const dy = p.y - e.y; const dist = Math.hypot(dx, dy) || 1;
  const toP = Math.atan2(dy, dx);
  const want = dist > 420 ? toP : toP + Math.PI * 0.45;
  e.angle += clamp(angleDiff(e.angle, want) * 1.4, -0.72 * dt, 0.72 * dt);
  e.x += Math.cos(e.angle) * e.speed * dt; e.y += Math.sin(e.angle) * e.speed * dt;

  // Magnetic force-field cycle: 0 idle -> 1 charge -> 2 pull & fuse -> 3 shrapnel burst
  if (e.state === 0) {
    e.abilityTimer -= dt;
    if (e.abilityTimer <= 0 && p.hp > 0) {
      e.state = 1; e.timer = 1.35; e.dripTimer = 0; e.nextAbility = 0;
      cb.emitEvent({ type: 'hive_shield_up' });
      cb.spawnFloat(e.x, e.y - 72, t('boss.airship_magnet'), '#6ce8ff');
    }
  } else if (e.state === 1) {
    e.timer -= dt;
    if (e.timer <= 0) { e.state = 2; e.timer = 2.35; cb.emitEvent({ type: 'boss_beam' }); }
  } else if (e.state === 2) {
    e.timer -= dt;
    const maxHeal = e.maxHp * 0.12; // fair cap per cycle
    if (p.hp > 0 && dist < AIRSHIP_FIELD_RADIUS) {
      const pull = (180 + (1 - dist / AIRSHIP_FIELD_RADIUS) * 105) * dt;
      p.x -= (dx / dist) * pull; p.y -= (dy / dist) * pull;
      if (dist < e.radius + sim.stats.hitboxRadius + 4) {
        cb.damagePlayer(Math.round(22 * e.dmgMult));
        cb.applyKnockback((dx / dist) * 360, (dy / dist) * 360);
        if (e.dripTimer < maxHeal) { const h = Math.min(maxHeal - e.dripTimer, Math.round(e.maxHp * 0.035)); e.hp = Math.min(e.maxHp, e.hp + h); e.dripTimer += h; }
        cb.spawnParticle('arc', p.x, p.y, 0, 0, 2.5, '#6ce8ff', 0.25, 0, e.x, e.y);
      }
    }
    for (let j = enc.pilots.length - 1; j >= 0; j--) {
      const n = enc.pilots[j]; const nx = e.x - n.x; const ny = e.y - n.y; const nd = Math.hypot(nx, ny) || 1;
      if (nd >= AIRSHIP_FIELD_RADIUS) continue;
      n.x += (nx / nd) * 285 * dt; n.y += (ny / nd) * 285 * dt;
      if (nd < e.radius + n.radius) {
        cb.spawnParticle('arc', n.x, n.y, 0, 0, 3, '#6ce8ff', 0.35, 0, e.x, e.y);
        cb.spawnExplosion(n.x, n.y, 0.9);
        enc.pilots.splice(j, 1); e.nextAbility++;
        if (e.dripTimer < maxHeal) {
          const heal = Math.min(maxHeal - e.dripTimer, Math.round(e.maxHp * 0.035));
          e.hp = Math.min(e.maxHp, e.hp + heal); e.dripTimer += heal;
          cb.spawnFloat(e.x, e.y - 54, t('boss.airship_fuse', { hp: Math.round(heal) }), '#6ff2b2');
        }
      }
    }
    if (e.timer <= 0) { e.state = 3; e.timer = 0.75; e.deathStep = 0; cb.spawnFloat(e.x, e.y - 68, t('boss.airship_shrapnel'), '#ff9842'); }
  } else if (e.state === 3) {
    e.timer -= dt;
    if (e.timer <= 0 && e.deathStep === 0) {
      e.deathStep = 1; e.timer = 0.48;
      emitShrapnelWave(sim.projPool, e, 18 + Math.min(4, e.nextAbility), e.hoverPhase);
      cb.emitEvent({ type: 'cannon_boom' }); cb.emitEvent({ type: 'shake', mag: 7, dur: 0.25 });
    } else if (e.timer <= 0 && e.deathStep === 1) {
      emitShrapnelWave(sim.projPool, e, 18, e.hoverPhase + Math.PI / 18);
      cb.emitEvent({ type: 'cannon_boom' });
      e.state = 0; e.abilityTimer = e.phase2 ? 6.4 : 7.8; e.deathStep = 0;
    }
  }

  // Weapons: P1 central 360° turret homing missiles; P2 four outward-only corner cannons curved shots
  if (!e.phase2) {
    const tgt = findNearestAircraft(e.x, e.y, p, enc, 980);
    if (tgt) e.turretAngle += clamp(angleDiff(e.turretAngle, Math.atan2(tgt.y - e.y, tgt.x - e.x)), -1.25 * dt, 1.25 * dt);
    e.turretCooldown -= dt;
    if (e.turretCooldown <= 0 && tgt) {
      let actM = 0; for (const o of sim.enemyPool.items) if (o.active && o.kind === 'airship_missile' && o.parentId === e.id) actM++;
      e.turretCooldown = 4.4;
      if (actM < 3) {
        const mx = e.x + Math.cos(e.turretAngle) * 70; const my = e.y + Math.sin(e.turretAngle) * 70;
        const m = sim.spawnEnemyAt('airship_missile', mx, my, '');
        if (m) { m.parentId = e.id; m.angle = e.turretAngle; m.timer = 7.5; m.dmgMult = e.dmgMult; }
        e.recoil = 1; cb.emitEvent({ type: 'shoot', weapon: 'missile' });
      }
    }
  } else {
    e.timer = e.state === 0 ? e.timer - dt : e.timer;
    const fireNow = e.state === 0 && e.timer <= 0;
    if (fireNow) e.timer = 1.65;
    const cosH = Math.cos(e.angle); const sinH = Math.sin(e.angle);
    for (let i = 0; i < AIRSHIP_CORNERS.length; i++) {
      const c = AIRSHIP_CORNERS[i];
      const wx = e.x + (cosH * c.fwd - sinH * c.side) * 1.35;
      const wy = e.y + (sinH * c.fwd + cosH * c.side) * 1.35;
      const outWorld = e.angle + c.outLocalAng;
      const tgt = findNearestAircraft(wx, wy, p, enc, 820);
      const wantA = tgt ? outWorld + clamp(angleDiff(outWorld, Math.atan2(tgt.y - wy, tgt.x - wx)), -1.36, 1.36) : outWorld;
      e.cornerAngles[i] += clamp(angleDiff(e.cornerAngles[i], wantA), -2.4 * dt, 2.4 * dt);
      e.cornerAngles[i] = outWorld + clamp(angleDiff(outWorld, e.cornerAngles[i]), -1.36, 1.36);
      if (fireNow && tgt && Math.abs(angleDiff(outWorld, Math.atan2(tgt.y - wy, tgt.x - wx))) < 1.55) {
        const omega = (i % 2 === 0 ? 0.88 : -0.88);
        fireAirshipProj(sim.projPool, 'curved', wx + Math.cos(e.cornerAngles[i]) * 27, wy + Math.sin(e.cornerAngles[i]) * 27, e.cornerAngles[i], 245, 16 * e.dmgMult, 7, 2.8, omega);
      }
    }
    if (fireNow) cb.emitEvent({ type: 'shoot', weapon: 'cannon' });
  }
}

export function updateAirshipSystems(
  dt: number, sim: GameSimulation, cb: SimCallbacks,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: PooledEnemy['kind']) => void
): void {
  for (const e of sim.enemyPool.items) {
    if (!e.active) continue;
    if (e.kind === 'vault_airship') updateOneAirship(dt, e, sim, cb);
    else if (e.kind === 'airship_missile') {
      if (e.defeated) { detonateAirshipMissile(e, sim.player, sim.enemyPool, sim.encounters, cb, onKill); continue; }
      e.timer -= dt;
      const tgt = findNearestAircraft(e.x, e.y, sim.player, sim.encounters, 1100);
      if (tgt) e.angle += clamp(angleDiff(e.angle, Math.atan2(tgt.y - e.y, tgt.x - e.x)), -1.85 * dt, 1.85 * dt);
      e.x += Math.cos(e.angle) * e.speed * dt; e.y += Math.sin(e.angle) * e.speed * dt;
      e.smokeTimer -= dt;
      if (e.smokeTimer <= 0) { e.smokeTimer = 0.08; cb.spawnParticle('smoke', e.x - Math.cos(e.angle) * 24, e.y - Math.sin(e.angle) * 24, 0, 0, 6, '#383838', 0.45); }
      const hitP = sim.player.hp > 0 && Math.hypot(sim.player.x - e.x, sim.player.y - e.y) < e.radius + sim.stats.hitboxRadius + 8;
      const hitN = sim.encounters.pilots.some((n) => Math.hypot(n.x - e.x, n.y - e.y) < e.radius + n.radius);
      if (e.timer <= 0 || hitP || hitN) detonateAirshipMissile(e, sim.player, sim.enemyPool, sim.encounters, cb, onKill);
    }
  }
}

/** Fair treasure-vault payout when the Iron Vault Airship is destroyed. */
export function grantAirshipVaultLoot(
  inv: InventoryState, player: PlayerState, ring: number, worldTier: number, x: number, y: number, cb: SimCallbacks
): void {
  const rivets = 90 + ring * 25 + (worldTier - 1) * 35;
  player.rivets += rivets;
  const r3 = ring >= 4 ? 1 : 0;
  const grants: Array<[ItemId, number]> = [
    ['ore_bronze', 3 + r3 * 2], ['ore_silver', 2 + r3], ['ore_gold', 1 + r3],
    ['reinforced_metal', 2 + r3], ['welding_kit', 1 + r3],
    ['carbon_fiber', 1 + (Math.random() < 0.65 ? 1 : 0)],
    ['crystal_core', 1 + (Math.random() < 0.55 ? 1 : 0)]
  ];
  if (Math.random() < (ring >= 4 ? 0.35 : 0.15)) grants.push(['ore_diamond', 1]);
  for (const [id, qty] of grants) inv.items[id] = (inv.items[id] ?? 0) + qty;
  const summary = grants.map(([id, q]) => `${q}x ${t(ITEMS[id].nameKey)}`).slice(0, 4).join(', ');
  cb.spawnFloat(x, y - 48, t('boss.airship_loot', { rivets, list: summary }), '#ffe066');
}
