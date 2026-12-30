import { angleDiff, clamp, lerp } from './math';
import { ObjectPool } from './pool';
import { t } from '../i18n';
import { getHeroDef, HEROES, type HeroId, type HeroSpecies } from '../data/heroes';
import { getZoneAt } from '../data/worldZones';
import { MINING_TIERS, STATION_AA_SOCKETS, STATION_DRILL_OFFSET, type MiningTier } from '../data/miningStation';
import type { PlayerState, PooledEnemy, PooledProjectile } from './simTypes';
import { spawnSparks, type SimCallbacks } from './enemyHelpers';
import { buildNpcAircraftForHero, type EncounterState, type NpcPilot } from './encounterTypes';
import { getRelationScore } from './relationshipSystem';
import { AI_TIER_CONFIGS, computePilotAiLevel, createPilotAiRuntime } from '../data/pilotAiProfiles';
import type { MiningStation } from './miningTypes';

function shootEnemyProj(
  projPool: ObjectPool<PooledProjectile>, kind: 'orb' | 'shell',
  x: number, y: number, ang: number, speed: number, dmg: number, radius: number, life: number
): void {
  const pr = projPool.acquire();
  if (!pr) return;
  pr.fromPlayer = false; pr.kind = kind;
  pr.x = x; pr.y = y; pr.x0 = x; pr.y0 = y; pr.tx = x; pr.ty = y;
  pr.angle = ang; pr.speed = speed; pr.vx = Math.cos(ang) * speed; pr.vy = Math.sin(ang) * speed;
  pr.damage = Math.max(1, Math.round(dmg)); pr.radius = radius;
  pr.life = 0; pr.maxLife = life; pr.z = 1; pr.vz = 0; pr.targetId = 0; pr.hitChecked = false; pr.flybyDone = false;
}

export function updateMiningDrone(
  dt: number, e: PooledEnemy, player: PlayerState, projPool: ObjectPool<PooledProjectile>, cb: SimCallbacks
): void {
  if (e.defeated) return;
  e.phase += dt * 3.4;
  const dx = player.x - e.x; const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toP = Math.atan2(dy, dx);
  const orbitOff = dist < 170 ? 1.55 : (dist > 340 ? 0.16 : 0.88);
  const side = (e.id % 2 === 0 ? 1 : -1);
  const desired = toP + side * orbitOff + Math.sin(e.phase) * 0.22;
  e.angle += clamp(angleDiff(e.angle, desired) * 5.2, -4.6, 4.6) * dt;
  const spd = e.speed * (dist > 360 ? 1.08 : 0.88);
  e.x += Math.cos(e.angle) * spd * dt;
  e.y += Math.sin(e.angle) * spd * dt;
  e.timer -= dt;
  if (player.hp > 0 && e.timer <= 0 && dist < 640) {
    e.timer = 1.45 + Math.random() * 0.65;
    const dmg = Math.round(10 * e.dmgMult);
    shootEnemyProj(projPool, 'orb', e.x + Math.cos(toP) * 18, e.y + Math.sin(toP) * 18, toP, 330, dmg, 5.5, 2.3);
    cb.emitEvent({ type: 'shoot', weapon: 'tesla' });
  }
}

/** Fixed extraction crane on the station center spinning a heavy wrecking ball through the sky. */
export function updateMiningCrane(
  dt: number, e: PooledEnemy, player: PlayerState, cb: SimCallbacks, hitboxR: number
): void {
  if (e.defeated) return;
  // state 0 = steady sweep, state 1 = orange charge warning, state 2 = high-speed extended whip
  e.abilityTimer -= dt;
  let targetR = 195;
  let spinSpd = 1.05;
  if (e.state === 0) {
    if (e.abilityTimer <= 0 && player.hp > 0) {
      e.state = 1; e.timer = 1.05;
      cb.spawnFloat(e.x, e.y - 68, t('mining.crane_whip'), '#ffae42');
      cb.emitEvent({ type: 'dash_charge' });
    }
  } else if (e.state === 1) {
    spinSpd = 0.45; targetR = 165;
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 2; e.timer = 3.2;
      cb.emitEvent({ type: 'dash_launch' });
    }
  } else {
    spinSpd = 2.65; targetR = 345;
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 0; e.abilityTimer = 4.6;
    }
  }
  const dir = e.phase2 ? -1 : 1;
  e.angle += spinSpd * dir * dt;
  e.phase = lerp(e.phase || 195, targetR, Math.min(1, dt * 4.5));
  e.hookX = e.x + Math.cos(e.angle) * e.phase;
  e.hookY = e.y + Math.sin(e.angle) * e.phase;
  e.hookAngle += (e.state === 2 ? 7.5 : 2.6) * dt;
  if (e.hp < e.maxHp * 0.5 && !e.phase2) {
    e.phase2 = true;
    cb.spawnExplosion(e.hookX, e.hookY, 1.1);
  }
  // Wrecking ball collision vs player
  if (player.hp > 0) {
    const ballR = 40 + hitboxR;
    const bx = player.x - e.hookX; const by = player.y - e.hookY;
    if (bx * bx + by * by < ballR * ballR) {
      const dmg = Math.round((e.state === 2 ? 32 : 20) * e.dmgMult);
      if (cb.damagePlayer(dmg)) {
        const d = Math.hypot(bx, by) || 1;
        cb.applyKnockback((bx / d) * 340, (by / d) * 340);
        spawnSparks(cb, e.hookX, e.hookY, 8, '#ffae42', 80, 210);
        cb.emitEvent({ type: 'crunch_impact' });
      }
    }
  }
}

export function updateMiningMothership(
  dt: number, e: PooledEnemy, player: PlayerState, enemyPool: ObjectPool<PooledEnemy>,
  projPool: ObjectPool<PooledProjectile>, cb: SimCallbacks,
  spawnMinion: (kind: PooledEnemy['kind'], x: number, y: number, poiId: string) => PooledEnemy | null
): void {
  if (e.defeated) return;
  if (!e.phase2 && e.hp < e.maxHp * 0.5) {
    e.phase2 = true;
    cb.spawnExplosion(e.x, e.y, 1.3);
    cb.emitEvent({ type: 'boss_roar' });
  }
  const dx = player.x - e.x; const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toP = Math.atan2(dy, dx);
  const anchorX = e.sx || e.x; const anchorY = e.sy || e.y;
  e.phase += dt * (e.phase2 ? 0.58 : 0.42);
  const tx = anchorX + Math.cos(e.phase) * 240;
  const ty = anchorY + Math.sin(e.phase * 1.15) * 145;
  e.angle += clamp(angleDiff(e.angle, Math.atan2(ty - e.y, tx - e.x)) * 2.2, -1.6, 1.6) * dt;
  e.x += Math.cos(e.angle) * e.speed * (e.phase2 ? 1.25 : 1) * dt;
  e.y += Math.sin(e.angle) * e.speed * (e.phase2 ? 1.25 : 1) * dt;

  // Sweeping reactor beam attack
  if (e.beamTimer > 0) {
    e.beamTimer -= dt;
    e.beamAngle += (e.phase2 ? 0.92 : 0.65) * dt;
    if (player.hp > 0 && dist < 560) {
      const diff = Math.abs(angleDiff(e.beamAngle, toP));
      if (diff < 0.1) cb.damagePlayer(Math.round(16 * e.dmgMult));
    }
    return;
  }

  e.timer -= dt;
  if (e.timer <= 0 && player.hp > 0 && dist < 960) {
    e.timer = e.phase2 ? 1.25 : 1.75;
    const perpX = -Math.sin(e.angle) * 28; const perpY = Math.cos(e.angle) * 28;
    for (const s of [-1, 1]) {
      shootEnemyProj(projPool, 'shell', e.x + Math.cos(e.angle) * 58 + perpX * s, e.y + Math.sin(e.angle) * 58 + perpY * s, toP + s * 0.08, 360, 16 * e.dmgMult, 7, 2.5);
    }
    cb.emitEvent({ type: 'cannon_boom' });
  }

  e.abilityTimer -= dt;
  if (e.abilityTimer <= 0 && player.hp > 0) {
    e.abilityTimer = e.phase2 ? 4.2 : 5.4;
    const pick = e.nextAbility % 3;
    e.nextAbility++;
    if (pick === 0) {
      // Twin cannon spread volley
      const n = e.phase2 ? 9 : 6;
      for (let i = 0; i < n; i++) {
        const a = toP + (i - (n - 1) * 0.5) * 0.17;
        shootEnemyProj(projPool, 'orb', e.x + Math.cos(a) * 52, e.y + Math.sin(a) * 52, a, 320, 14 * e.dmgMult, 6, 2.6);
      }
      cb.emitEvent({ type: 'boss_mortar' });
    } else if (pick === 1) {
      // Orbital reactor sweeping beam + radial ring
      e.beamTimer = e.phase2 ? 2.1 : 1.65;
      e.beamAngle = toP - 0.55;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        shootEnemyProj(projPool, 'orb', e.x + Math.cos(a) * 44, e.y + Math.sin(a) * 44, a, 250, 13 * e.dmgMult, 5.5, 2.5);
      }
      cb.emitEvent({ type: 'boss_beam' });
    } else {
      // Launch 1-2 scout drones from side bays if cap allows
      let activeDrones = 0;
      for (const o of enemyPool.items) {
        if (o.active && !o.defeated && o.kind === 'mining_drone' && o.poiId === e.poiId) activeDrones++;
      }
      const launch = Math.min(2, Math.max(0, 3 - activeDrones));
      if (launch > 0) {
        for (let i = 0; i < launch; i++) {
          const sa = e.angle + (i === 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
          spawnMinion('mining_drone', e.x + Math.cos(sa) * 58, e.y + Math.sin(sa) * 58, e.poiId);
        }
        cb.emitEvent({ type: 'drone_launch' });
      } else {
        for (let i = 0; i < 8; i++) {
          const a = toP + (i - 3.5) * 0.2;
          shootEnemyProj(projPool, 'shell', e.x, e.y, a, 300, 15 * e.dmgMult, 6.5, 2.4);
        }
        cb.emitEvent({ type: 'cannon_boom' });
      }
    }
  }
}

export function spawnRebelFighter(
  enc: EncounterState, playerHeroId: HeroId, worldTier: number,
  x: number, y: number, angle: number, tag: 'raid' | 'sweep' | 'rebel',
  clanPool?: HeroSpecies, heroOverride?: HeroId, buildOverride?: NpcPilot['build']
): NpcPilot {
  const candidates = HEROES.filter((h) => clanPool ? h.species === clanPool : h.id !== playerHeroId);
  const hero = heroOverride ? getHeroDef(heroOverride) : candidates[Math.floor(Math.random() * candidates.length)] ?? HEROES[0];
  const z = getZoneAt(x, y, worldTier);
  const aiLevel = computePilotAiLevel(z.ring, worldTier, 1 + z.ring * 4, true);
  const hpBase = Math.round((240 + z.ring * 75) * (1 + (worldTier - 1) * 0.35) * (tag === 'raid' ? 0.78 : 0.58) * AI_TIER_CONFIGS[aiLevel].hpMult);
  const id = enc.nextId++;
  const npc: NpcPilot = {
    id, groupId: enc.nextGroupId++, heroId: hero.id, species: hero.species,
    stance: 'hostile', dismissed: true, leftBase: false,
    build: buildOverride ?? buildNpcAircraftForHero(hero.id),
    x, y, angle, speed: 220, bank: 0, hp: hpBase, maxHp: hpBase, radius: 34, flash: 0,
    fireCd: 0.9 + Math.random() * 0.5, strafePhase: Math.random() * 6.28, patrolAngle: angle,
    xpValue: Math.round(58 + z.ring * 20), rivetValue: Math.round(3 + z.ring * 2),
    formationSlot: 0, missionTag: tag, isRebel: true,
    aiLevel, ai: createPilotAiRuntime(id, hero.id, aiLevel, true)
  };
  enc.pilots.push(npc);
  return npc;
}

export function spawnRivalLooter(
  enc: EncounterState, playerHeroId: HeroId, rels: Record<string, number>,
  worldTier: number, x: number, y: number, angle: number
): NpcPilot | null {
  const pSp = getHeroDef(playerHeroId).species;
  const haters = HEROES.filter((h) => h.species !== pSp && getRelationScore(rels, playerHeroId, h.id) <= -25);
  if (haters.length === 0) return null;
  const hero = haters[Math.floor(Math.random() * haters.length)];
  const z = getZoneAt(x, y, worldTier);
  const aiLevel = computePilotAiLevel(z.ring, worldTier, 1 + z.ring * 5, false);
  const hpBase = Math.round((290 + z.ring * 95) * (1 + (worldTier - 1) * 0.35) * AI_TIER_CONFIGS[aiLevel].hpMult);
  const id = enc.nextId++;
  const npc: NpcPilot = {
    id, groupId: enc.nextGroupId++, heroId: hero.id, species: hero.species,
    stance: 'hostile', dismissed: true, leftBase: false,
    build: buildNpcAircraftForHero(hero.id),
    x, y, angle, speed: 235, bank: 0, hp: hpBase, maxHp: hpBase, radius: 34, flash: 0,
    fireCd: 0.75, strafePhase: Math.random() * 6.28, patrolAngle: angle,
    xpValue: Math.round(95 + z.ring * 32), rivetValue: Math.round(7 + z.ring * 3),
    formationSlot: 0, missionTag: 'rebel', isRebel: false,
    aiLevel, ai: createPilotAiRuntime(id, hero.id, aiLevel, false)
  };
  enc.pilots.push(npc);
  return npc;
}

export function spawnStationRaidForces(
  station: MiningStation,
  spawnEnemy: (kind: PooledEnemy['kind'], x: number, y: number, poiId: string, tierMult?: { hp: number; dmg: number }) => PooledEnemy | null
): number {
  const def = MINING_TIERS[station.tier];
  const poiId = `mining_raid:${station.id}`;
  const mult = { hp: def.hpMult, dmg: def.dmgMult };
  let spawned = 0;

  // Platform corner AA turrets
  for (let i = 0; i < def.aaCount; i++) {
    const [ox, oy] = STATION_AA_SOCKETS[i % STATION_AA_SOCKETS.length];
    if (spawnEnemy('aa_turret', station.x + ox, station.y + oy, poiId, mult)) spawned++;
  }
  // Central extraction crane + spinning wrecking ball
  const crane = spawnEnemy('mining_crane', station.x + STATION_DRILL_OFFSET[0], station.y + STATION_DRILL_OFFSET[1], poiId, mult);
  if (crane) { crane.sx = crane.x; crane.sy = crane.y; spawned++; }
  // Command Mothership patrolling overhead
  const ms = spawnEnemy('mining_mothership', station.x + 160, station.y - 120, poiId, mult);
  if (ms) { ms.sx = station.x; ms.sy = station.y; spawned++; }
  // Initial scout drones
  for (let i = 0; i < def.droneCount; i++) {
    const a = (i / def.droneCount) * Math.PI * 2;
    if (spawnEnemy('mining_drone', station.x + Math.cos(a) * 190, station.y + Math.sin(a) * 140, poiId, mult)) spawned++;
  }
  // Trigger runway takeoff for parked fighters
  for (let i = 0; i < station.parkedFighters.length; i++) {
    station.parkedFighters[i].takeoffT = 0.01 + i * 0.001;
    station.parkedFighters[i].launched = false;
    spawned++;
  }
  return spawned;
}

export function clearMiningMissionEntities(
  enemyPool: ObjectPool<PooledEnemy>, enc: EncounterState, stationId?: string
): void {
  const prefix = stationId ? `mining_` : 'mining_';
  for (const e of enemyPool.items) {
    if (e.active && e.poiId.startsWith(prefix) && (!stationId || e.poiId.endsWith(`:${stationId}`))) {
      enemyPool.release(e);
    }
  }
  for (let i = enc.pilots.length - 1; i >= 0; i--) {
    const tag = enc.pilots[i].missionTag;
    if (tag === 'raid' || tag === 'sweep' || tag === 'rebel') enc.pilots.splice(i, 1);
  }
}

export type { MiningTier };
