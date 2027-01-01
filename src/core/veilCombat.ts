import { clamp } from './math';
import { t } from '../i18n';
import { ENEMY_ARCHETYPES, isGroundEnemy, type EnemyKind } from '../data/enemies';
import { HERO_SPECIES, HEROES, getHeroDef, type HeroSpecies } from '../data/heroes';
import { AI_TIER_CONFIGS, computePilotAiLevel, createPilotAiRuntime, type AiLevel } from '../data/pilotAiProfiles';
import { buildNpcAircraftForHero } from './encounterTypes';
import { spawnSparks, type SimCallbacks } from './enemyHelpers';
import { spawnEnemyFromPool } from './enemySystems';
import { stepPilotFlightAi, type AiNeighbor, type AiTarget } from './pilotAiBrain';
import { firePilotAiWeapons } from './pilotAiCombat';
import type { GameSimulation } from './simulation';
import { finishVeilMatch } from './veilResults';
import {
  GLOBAL_BOSS_DMG_MULT,
  GLOBAL_BOSS_DURATION,
  GLOBAL_BOSS_HP_MULT,
  VEIL_ARENA_RADIUS,
  VEIL_MIN_STORM_RADIUS,
  type VeilMode
} from './veilTypes';

export { finishVeilMatch };

export function recordVeilPlayerBossDmg(sim: GameSimulation, dmg: number, killerCheck = false): void {
  const v = sim.veil;
  if (!v.active || v.mode !== 'global_boss' || dmg <= 0) return;
  v.playerDamage += Math.round(dmg);
  if (killerCheck) {
    v.lastHitName = t(getHeroDef(sim.heroId).nameKey);
    v.lastHitHeroId = sim.heroId;
    v.lastHitIsPlayer = true;
  }
}

export function setupVeilFighters(sim: GameSimulation, mode: VeilMode, phase: 1 | 2, finalists?: HeroSpecies[]): void {
  const v = sim.veil;
  const pHero = getHeroDef(sim.heroId);
  const pTeam = mode === 'clan_vs_clan' ? pHero.species : (mode === 'global_boss' ? 'alliance' : 'player');
  const hpMult = mode === 'global_boss' ? 2 : 10;
  v.fighters = []; v.stormRadius = VEIL_ARENA_RADIUS; v.stormTick = 0; v.timeSinceKill = 0;
  v.playerAlive = true; v.playerReviveTimer = 0; v.spectateId = 0;
  sim.projPool.releaseAll();

  const pMaxHp = Math.max(200, Math.round(sim.stats.maxHp * hpMult));
  sim.player.maxHp = pMaxHp; sim.player.hp = pMaxHp; sim.player.shield = sim.player.maxShield;
  sim.player.poisonTimer = 0; sim.player.honeySlowTimer = 0; sim.player.invuln = 1.6;
  sim.player.kbVx = 0; sim.player.kbVy = 0; sim.player.hooked = false;

  const baseNpcHp = Math.max(1200, Math.round(Math.max(sim.stats.maxHp, 160) * 0.92 * hpMult));
  const baseAiLvl = computePilotAiLevel(2, sim.worldTier, sim.player.pilotLevel, false);
  const corners: Array<[number, number]> = [[-1360, -1360], [1360, -1360], [-1360, 1360], [1360, 1360]];
  const spawnList = mode === 'clan_vs_clan' && phase === 2 && finalists?.length === 2
    ? HEROES.filter((h) => finalists.includes(h.species))
    : HEROES;

  const speciesIdx = new Map<HeroSpecies, number>();
  for (let i = 0; i < spawnList.length; i++) {
    const h = spawnList[i];
    const slot = speciesIdx.get(h.species) ?? 0;
    speciesIdx.set(h.species, slot + 1);
    let x = 0; let y = 0; let ang = 0;
    if (mode === 'clan_vs_clan') {
      const cIdx = phase === 2 && finalists ? finalists.indexOf(h.species) : HERO_SPECIES.indexOf(h.species);
      const [cx, cy] = phase === 2 ? (cIdx === 0 ? [-1240, 0] : [1240, 0]) : corners[Math.max(0, cIdx) % 4];
      const baseA = Math.atan2(-cy, -cx);
      const px = -Math.sin(baseA); const py = Math.cos(baseA);
      x = cx + px * ((slot - 1.5) * 102) - Math.cos(baseA) * (slot % 2) * 68;
      y = cy + py * ((slot - 1.5) * 102) - Math.sin(baseA) * (slot % 2) * 68;
      ang = baseA;
    } else if (mode === 'free_for_all') {
      const a = (i / spawnList.length) * Math.PI * 2;
      x = Math.cos(a) * 1650; y = Math.sin(a) * 1650; ang = a + Math.PI;
    } else {
      const a = (i / spawnList.length) * Math.PI * 2;
      x = Math.cos(a) * 760; y = Math.sin(a) * 760; ang = a + Math.PI;
    }
    if (h.id === sim.heroId) {
      sim.player.x = x; sim.player.y = y; sim.player.angle = ang;
    } else {
      const fId = 200 + i;
      const aiLevel = clamp(baseAiLvl + ((i % 3) - 1), 2, 5) as AiLevel;
      const fMaxHp = Math.round(baseNpcHp * (0.88 + AI_TIER_CONFIGS[aiLevel].hpMult * 0.14));
      const sectorAng = (i / spawnList.length) * Math.PI * 2;
      v.fighters.push({
        id: fId, heroId: h.id, species: h.species,
        team: mode === 'clan_vs_clan' ? h.species : (mode === 'global_boss' ? 'alliance' : `f_${i}`),
        x, y, angle: ang, speed: 225, bank: 0, hp: fMaxHp, maxHp: fMaxHp, radius: 34,
        flash: 0, fireCd: 0.35 + Math.random() * 0.55, strafePhase: Math.random() * 6.28,
        alive: true, kills: 0, damageDealt: 0, build: buildNpcAircraftForHero(h.id),
        aiLevel, ai: createPilotAiRuntime(fId, h.id, aiLevel, false, sectorAng)
      });
    }
  }
  if (mode === 'global_boss' && phase === 1) {
    sim.enemyPool.releaseAll();
    const kind: EnemyKind = v.bossKind ?? 'crab';
    const b = spawnEnemyFromPool(sim.enemyPool, 9001, kind, 0, 0, Math.PI * 0.5, false, 0, 0, {
      level: Math.max(10, sim.player.pilotLevel), hpMult: 1, dmgMult: GLOBAL_BOSS_DMG_MULT,
      speedMult: 1, xpMult: 1, rivetBase: 1, aaPips: 12, poiId: 'veil_global_boss', isSupreme: false
    });
    if (b) {
      const arch = ENEMY_ARCHETYPES[kind];
      b.maxHp = Math.max(30000, Math.round(arch.maxHp * GLOBAL_BOSS_HP_MULT));
      b.hp = b.maxHp; b.maxPips = 30; b.pips = 30; b.dmgMult = GLOBAL_BOSS_DMG_MULT;
      v.bossId = b.id; v.bossMaxHp = b.maxHp;
    }
    v.playerDamage = 0; v.lastHitName = ''; v.lastHitHeroId = null; v.lastHitIsPlayer = false;
  }
  void pTeam;
}

function getLivingClans(sim: GameSimulation): HeroSpecies[] {
  const s = new Set<HeroSpecies>();
  if (sim.veil.playerAlive) s.add(getHeroDef(sim.heroId).species);
  for (const f of sim.veil.fighters) if (f.alive) s.add(f.species);
  return [...s];
}

export function stepVeilCombat(dt: number, sim: GameSimulation, cb: SimCallbacks): void {
  const v = sim.veil; const p = sim.player; const pSp = getHeroDef(sim.heroId).species;
  const pTeam = v.mode === 'clan_vs_clan' ? pSp : (v.mode === 'global_boss' ? 'alliance' : 'player');
  v.matchTime += dt; v.timeSinceKill += dt;

  // Battle-Royale shrinking Acid Storm (Tournament modes only)
  if (v.mode !== 'global_boss') {
    if (v.matchTime > v.stormDelay && v.stormRadius > VEIL_MIN_STORM_RADIUS) {
      v.stormRadius = Math.max(VEIL_MIN_STORM_RADIUS, v.stormRadius - (v.timeSinceKill > 9 ? 78 : 38) * dt);
    }
    v.stormTick -= dt;
    if (v.stormTick <= 0) {
      v.stormTick = 1;
      if (v.playerAlive && Math.hypot(p.x, p.y) > v.stormRadius) {
        p.hp = Math.max(0, p.hp - Math.round(p.maxHp * 0.045)); p.flash = 0.7;
        cb.spawnParticle('spark', p.x, p.y, 0, -40, 4, '#6bff4c', 0.4);
      }
      for (const f of v.fighters) {
        if (f.alive && Math.hypot(f.x, f.y) > v.stormRadius) {
          f.hp = Math.max(0, f.hp - Math.round(f.maxHp * 0.045)); f.flash = 0.6;
          if (f.hp <= 0) { f.alive = false; v.timeSinceKill = 0; cb.spawnExplosion(f.x, f.y, 1.0); }
        }
      }
    }
  } else {
    const boss = sim.enemyPool.items.find((o) => o.active && o.id === v.bossId);
    if (!boss || boss.hp <= 0) { finishVeilMatch(sim, true); return; }
    if (v.matchTime >= GLOBAL_BOSS_DURATION) { finishVeilMatch(sim, false); return; }
  }

  // Player downed handling inside Veil
  if (v.playerAlive && p.hp <= 0) {
    v.playerAlive = false; cb.spawnExplosion(p.x, p.y, 1.6);
    if (v.mode === 'global_boss') v.playerReviveTimer = 2.5;
    else if (v.mode === 'free_for_all') { finishVeilMatch(sim, false); return; }
  }
  if (!v.playerAlive && v.mode === 'global_boss') {
    v.playerReviveTimer -= dt;
    if (v.playerReviveTimer <= 0) {
      v.playerAlive = true; p.hp = p.maxHp; p.shield = p.maxShield; p.invuln = 2;
      const a = Math.random() * Math.PI * 2; p.x = Math.cos(a) * 680; p.y = Math.sin(a) * 680;
    }
  }
  // Spectate alive clanmate in Clan vs Clan if player fell while clan lives
  if (!v.playerAlive && v.mode === 'clan_vs_clan') {
    const mate = v.fighters.find((f) => f.alive && f.species === pSp);
    v.spectateId = mate ? mate.id : 0;
  }

  // Shared neighbor list for Boids anti-clumping separation
  const neighbors: AiNeighbor[] = [];
  if (v.playerAlive) neighbors.push({ id: -1, x: p.x, y: p.y, radius: 22 });
  for (const f of v.fighters) if (f.alive) neighbors.push({ id: f.id, x: f.x, y: f.y, radius: f.radius });

  // Update AI fighters with varied personalities, skill tiers & zero-clumping Boids
  const boss = v.mode === 'global_boss' ? sim.enemyPool.items.find((o) => o.active && !o.defeated && o.id === v.bossId) : undefined;
  const bounds = { centerX: 0, centerY: 0, maxRadius: v.mode === 'global_boss' ? v.arenaRadius - 200 : Math.max(160, v.stormRadius - 95) };
  for (const f of v.fighters) {
    if (!f.alive) continue;
    f.flash = Math.max(0, f.flash - dt * 5); f.fireCd = Math.max(0, f.fireCd - dt); f.strafePhase += dt;
    let tgt: AiTarget | null = null;
    if (v.mode === 'global_boss' && boss) {
      tgt = { x: boss.x, y: boss.y, vx: boss.vx, vy: boss.vy, radius: boss.radius };
    } else {
      let best = Infinity;
      if (v.playerAlive && pTeam !== f.team) {
        best = (p.x - f.x) ** 2 + (p.y - f.y) ** 2;
        tgt = { x: p.x, y: p.y, vx: Math.cos(p.angle) * p.speed, vy: Math.sin(p.angle) * p.speed, radius: 22 };
      }
      for (const o of v.fighters) {
        if (!o.alive || o.team === f.team) continue;
        const d = (o.x - f.x) ** 2 + (o.y - f.y) ** 2;
        if (d < best) { best = d; tgt = { x: o.x, y: o.y, vx: Math.cos(o.angle) * o.speed, vy: Math.sin(o.angle) * o.speed, radius: o.radius }; }
      }
    }
    stepPilotFlightAi(
      dt, f, tgt, neighbors, sim.projPool,
      (pr) => pr.targetId !== f.id && (v.mode === 'global_boss' ? (!pr.fromPlayer && pr.targetId < 200) : (pr.targetId === 0 ? pTeam !== f.team : (v.fighters.find((x) => x.id === pr.targetId)?.team ?? '') !== f.team)),
      228, cb, bounds
    );
    const dmgBase = Math.max(18, Math.round(sim.stats.dmgMult * (v.mode === 'global_boss' ? 46 : 26)));
    const isFriendly = v.mode === 'global_boss' || (v.mode === 'clan_vs_clan' && f.team === pTeam);
    firePilotAiWeapons(dt, f, f.build, tgt, sim.projPool, {
      fromPlayer: f.team === pTeam && v.mode === 'clan_vs_clan',
      allyShot: isFriendly, targetId: f.id, baseDmg: dmgBase, friendlySpeedBoost: isFriendly, maxRange: v.mode === 'global_boss' ? 880 : 780
    });
  }

  // Resolve Veil projectile collisions (exact team check — zero friendly fire in Clan vs Clan!)
  for (const pr of sim.projPool.items) {
    if (!pr.active || pr.kind === 'bomb' || pr.kind === 'flak') continue;
    const isPShot = pr.fromPlayer && pr.targetId === 0;
    const shooter = pr.targetId >= 200 ? v.fighters.find((x) => x.id === pr.targetId) : undefined;
    const sTeam = isPShot ? pTeam : (shooter?.team ?? '');
    if (v.mode === 'global_boss' && boss && !isGroundEnemy(boss.kind) && (isPShot || shooter)) {
      if ((pr.x - boss.x) ** 2 + (pr.y - boss.y) ** 2 <= (boss.radius + pr.radius + 8) ** 2) {
        const d = Math.max(1, pr.damage); boss.hp = Math.max(0, boss.hp - d); boss.flash = 0.7;
        if (isPShot) recordVeilPlayerBossDmg(sim, d, boss.hp <= 0);
        else if (shooter) { shooter.damageDealt += d; if (boss.hp <= 0) { v.lastHitName = t(getHeroDef(shooter.heroId).nameKey); v.lastHitHeroId = shooter.heroId; v.lastHitIsPlayer = false; } }
        spawnSparks(cb, pr.x, pr.y, 2, '#ffd86b', 40, 120); sim.projPool.release(pr);
        if (boss.hp <= 0) { finishVeilMatch(sim, true); return; }
      }
      continue;
    }
    if (v.mode !== 'global_boss') {
      if (v.playerAlive && !isPShot && sTeam !== pTeam && sTeam !== '' && (pr.x - p.x) ** 2 + (pr.y - p.y) ** 2 <= (sim.stats.hitboxRadius + pr.radius + 8) ** 2) {
        p.hp = Math.max(0, p.hp - pr.damage); p.flash = 0.75; sim.projPool.release(pr); continue;
      }
      for (const f of v.fighters) {
        if (!f.alive || f.id === pr.targetId || (sTeam !== '' && f.team === sTeam)) continue;
        if ((pr.x - f.x) ** 2 + (pr.y - f.y) ** 2 <= (f.radius + pr.radius + 6) ** 2) {
          f.hp = Math.max(0, f.hp - pr.damage); f.flash = 0.85;
          if (isPShot) { v.playerDamage += pr.damage; cb.spawnFloat(f.x, f.y - 16, `-${pr.damage}`, '#ffe8a8'); }
          else if (shooter) shooter.damageDealt += pr.damage;
          sim.projPool.release(pr);
          if (f.hp <= 0) {
            f.alive = false; v.timeSinceKill = 0; cb.spawnExplosion(f.x, f.y, 1.2);
            if (isPShot) v.playerKills++; else if (shooter) shooter.kills++;
          }
          break;
        }
      }
    }
  }

  // Tournament phase & victory transitions
  if (v.mode === 'clan_vs_clan') {
    const clans = getLivingClans(sim);
    if (v.phase === 1 && clans.length <= 2) {
      if (clans.includes(pSp)) { v.finalistClans = clans; v.stage = 'phase_break'; v.stageTimer = 2.4; cb.spawnFloat(p.x, p.y - 50, t('veil.final_phase'), '#ffe066'); }
      else finishVeilMatch(sim, false);
    } else if (v.phase === 2 && (clans.length <= 1 || !clans.includes(pSp))) {
      finishVeilMatch(sim, false);
    }
  } else if (v.mode === 'free_for_all') {
    const alive = (v.playerAlive ? 1 : 0) + v.fighters.filter((f) => f.alive).length;
    if (alive <= 1) finishVeilMatch(sim, false);
  }
}
