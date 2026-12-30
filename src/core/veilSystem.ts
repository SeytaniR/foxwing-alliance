import { angleDiff, clamp, lerp } from './math';
import { t } from '../i18n';
import { COMBAT_BALANCE } from '../data/balance';
import { HEROES, getHeroDef } from '../data/heroes';
import { buildNpcAircraftForHero } from './encounterTypes';
import { firePlayerWeapons, updateProjectiles } from './combatSystems';
import { getSkillModifiers } from './skillTypes';
import { activatePilotSkill, type SkillContext } from './skillActions';
import { updateSkillSystems } from './skillSystems';
import { activateUltimate } from './ultimateActions';
import { updateUltimateSystems } from './ultimateSystems';
import { updateEnemies } from './enemySystems';
import { updateAirshipSystems } from './bossAirshipSystem';
import type { InputCommand } from './netAdapter';
import type { SimCallbacks } from './enemyHelpers';
import type { GameSimulation } from './simulation';
import { createVeilState, GLOBAL_BOSS_POOL, VEIL_MIN_PILOT_LEVEL, type VeilMode } from './veilTypes';
import { finishVeilMatch, recordVeilPlayerBossDmg, setupVeilFighters, stepVeilCombat } from './veilCombat';
import { scanDossierEncounters } from './dossierSystem';
import { createPilotAiRuntime } from '../data/pilotAiProfiles';

export { createVeilState, finishVeilMatch, recordVeilPlayerBossDmg };

/** Triggers an invite from a random same-clan ally for Tournament or Global Boss in The Veil. */
export function triggerVeilInvite(sim: GameSimulation, forceMode?: VeilMode): void {
  if (sim.veil.active || sim.mining.mission || sim.veil.pendingInvite) return;
  if (!forceMode && sim.player.pilotLevel < VEIL_MIN_PILOT_LEVEL) return;
  const pSp = getHeroDef(sim.heroId).species;
  const mates = HEROES.filter((h) => h.species === pSp && h.id !== sim.heroId);
  const ally = mates[Math.floor(Math.random() * mates.length)] ?? HEROES[0];
  const roll = Math.random();
  const mode: VeilMode = forceMode ?? (roll < 0.36 ? 'clan_vs_clan' : roll < 0.68 ? 'free_for_all' : 'global_boss');
  const bossKind = mode === 'global_boss' ? GLOBAL_BOSS_POOL[Math.floor(Math.random() * GLOBAL_BOSS_POOL.length)] : undefined;
  sim.veil.pendingInvite = {
    mode, allyHeroId: ally.id, bossKind,
    coordX: Math.round((Math.random() - 0.5) * 3200),
    coordY: Math.round((Math.random() - 0.5) * 3200)
  };
  sim.veil.inviteDismissedInModal = false;
}

export function declineVeilInvite(sim: GameSimulation): void {
  sim.veil.pendingInvite = null;
  sim.veil.inviteCooldown = 45;
}

/** Detects Base return (left > 520px -> returned < 360px) and rolls a chance for a Veil invite. */
export function checkVeilBaseReturn(sim: GameSimulation, dt: number): void {
  const v = sim.veil;
  v.inviteCooldown = Math.max(0, v.inviteCooldown - dt);
  if (v.active || v.pendingInvite || sim.mining.mission) return;
  const d = Math.hypot(sim.player.x, sim.player.y);
  if (d > 520) v.leftBase = true;
  else if (v.leftBase && d < 360) {
    v.leftBase = false;
    if (sim.player.pilotLevel < VEIL_MIN_PILOT_LEVEL) return;
    if (v.inviteCooldown <= 0 && Math.random() < 0.25) triggerVeilInvite(sim);
  }
}

/** Begins the cinematic 4-pilot clan wormhole entrance into The Veil. */
export function acceptVeilInvite(sim: GameSimulation): void {
  const inv = sim.veil.pendingInvite;
  if (!inv) return;
  const v = sim.veil; const p = sim.player;
  v.savedX = p.x; v.savedY = p.y; v.savedAngle = p.angle;
  v.savedHpFrac = clamp(p.hp / Math.max(1, p.maxHp), 0.15, 1);
  v.mode = inv.mode; v.bossKind = inv.bossKind ?? null;
  v.phase = 1; v.matchTime = 0; v.playerKills = 0; v.playerDamage = 0;
  v.pendingInvite = null; v.result = null; v.finalistClans = [];
  sim.clearEnemies();
  v.active = true; v.stage = 'entering'; v.stageTimer = 2.2;

  const ang = p.angle;
  v.portalX = p.x + Math.cos(ang) * 430;
  v.portalY = p.y + Math.sin(ang) * 430;
  const pSp = getHeroDef(sim.heroId).species;
  const mates = HEROES.filter((h) => h.species === pSp && h.id !== sim.heroId);
  const px = -Math.sin(ang); const py = Math.cos(ang);
  v.fighters = mates.map((h, i) => ({
    id: 100 + i, heroId: h.id, species: h.species, team: pSp,
    x: p.x + px * ((i - 1) * 78) - Math.cos(ang) * (58 + (i === 1 ? 30 : 0)),
    y: p.y + py * ((i - 1) * 78) - Math.sin(ang) * (58 + (i === 1 ? 30 : 0)),
    angle: ang, speed: 260, bank: 0, hp: 100, maxHp: 100, radius: 34, flash: 0, fireCd: 1,
    strafePhase: 0, alive: true, kills: 0, damageDealt: 0, build: buildNpcAircraftForHero(h.id),
    aiLevel: 3, ai: createPilotAiRuntime(100 + i, h.id, 3, false)
  }));
  sim.events.push({ type: 'boss_beam' }, { type: 'shake', mag: 7, dur: 0.4 });
}

export function exitVeilToBase(sim: GameSimulation): void {
  const v = sim.veil; const p = sim.player;
  sim.clearEnemies();
  p.maxHp = sim.stats.maxHp; p.hp = Math.max(1, Math.round(sim.stats.maxHp * Math.max(0.65, v.savedHpFrac)));
  p.maxShield = sim.stats.maxShield; p.shield = sim.stats.maxShield;
  p.x = 0; p.y = 0; p.angle = -Math.PI * 0.25; p.invuln = 1.6;
  p.poisonTimer = 0; p.honeySlowTimer = 0; p.kbVx = 0; p.kbVy = 0; p.hooked = false;
  v.active = false; v.stage = 'idle'; v.fighters = []; v.result = null; v.bossId = 0; v.bossKind = null;
  v.inviteCooldown = 45; v.leftBase = false;
}

export function updateVeilSystem(
  dt: number, sim: GameSimulation, cmd: InputCommand, cb: SimCallbacks, skillCtx: SkillContext,
  onKill: (x: number, y: number, xp: number, rivets?: number, isBoss?: boolean, isMega?: boolean, kind?: any) => void
): void {
  const v = sim.veil; const p = sim.player;
  if (v.stage === 'entering') {
    v.stageTimer -= dt;
    const tx = v.portalX; const ty = v.portalY;
    p.angle = Math.atan2(ty - p.y, tx - p.x);
    p.x += Math.cos(p.angle) * 290 * dt; p.y += Math.sin(p.angle) * 290 * dt;
    for (const f of v.fighters) {
      f.angle = Math.atan2(ty - f.y, tx - f.x);
      f.x += Math.cos(f.angle) * 305 * dt; f.y += Math.sin(f.angle) * 305 * dt;
    }
    if (v.stageTimer <= 0) {
      v.stage = 'warping'; v.stageTimer = 1.05;
      sim.events.push({ type: 'special' });
    }
    return;
  }
  if (v.stage === 'warping') {
    v.stageTimer -= dt;
    if (v.stageTimer <= 0) {
      setupVeilFighters(sim, v.mode, 1);
      v.stage = 'countdown'; v.stageTimer = 1.6;
      sim.events.push({ type: 'boss_roar' }, { type: 'shake', mag: 8, dur: 0.35 });
    }
    return;
  }
  if (v.stage === 'countdown') {
    v.stageTimer -= dt;
    if (v.stageTimer <= 0) {
      v.stage = 'active';
      cb.spawnFloat(p.x, p.y - 44, t(v.mode === 'global_boss' ? 'veil.go_boss' : 'veil.go_fight'), '#ffe066');
    }
    return;
  }
  if (v.stage === 'phase_break') {
    v.stageTimer -= dt;
    if (v.stageTimer <= 0) {
      v.phase = 2; v.matchTime = 0;
      setupVeilFighters(sim, 'clan_vs_clan', 2, v.finalistClans);
      v.stage = 'countdown'; v.stageTimer = 1.5;
      sim.events.push({ type: 'boss_roar' });
    }
    return;
  }
  if (v.stage !== 'active') return;

  // Player controls inside Veil (zero ammo/durability cost!)
  p.invuln = Math.max(0, p.invuln - dt); p.flash = Math.max(0, p.flash - dt * 5);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt); p.dashTimer = Math.max(0, p.dashTimer - dt);
  p.skill1Cd = Math.max(0, p.skill1Cd - dt); p.skill2Cd = Math.max(0, p.skill2Cd - dt);
  if (v.playerAlive && p.hp > 0) {
    if (cmd.dash && p.dashCooldown <= 0) {
      p.dashTimer = COMBAT_BALANCE.dashDuration; p.dashCooldown = COMBAT_BALANCE.dashCooldown * sim.stats.dashCdMult;
      p.invuln = Math.max(p.invuln, COMBAT_BALANCE.dashInvuln); sim.events.push({ type: 'dash' });
    }
    if (cmd.special && p.special >= COMBAT_BALANCE.specialMax) activateUltimate(sim.build.slots.ultimate, skillCtx);
    if (cmd.skill1 && p.skill1Cd <= 0) activatePilotSkill(1, skillCtx);
    if (cmd.skill2 && p.skill2Cd <= 0) activatePilotSkill(2, skillCtx);
    const mods = getSkillModifiers(sim.skills);
    const maxTurn = (p.boosting ? sim.stats.turnRate * 0.85 : sim.stats.turnRate) * mods.turnMult;
    const turn = cmd.hasDir ? clamp(angleDiff(p.angle, Math.atan2(cmd.dirY, cmd.dirX)) * 6.5, -maxTurn, maxTurn) : 0;
    p.angle += turn * dt; p.bank = lerp(p.bank, clamp(turn / maxTurn, -1, 1), Math.min(1, dt * 10));
    p.boosting = cmd.boost && p.boostFuel > 0.04;
    p.boostFuel = p.boosting ? Math.max(0, p.boostFuel - dt * sim.stats.boostDrain) : Math.min(1, p.boostFuel + dt * sim.stats.boostRegen);
    p.boostHeat = lerp(p.boostHeat, p.boosting ? 1 : 0, Math.min(1, dt * 9));
    p.speed = lerp(p.speed, (p.dashTimer > 0 ? sim.stats.cruiseSpeed * COMBAT_BALANCE.dashSpeedMult : (p.boosting ? sim.stats.boostSpeed : sim.stats.cruiseSpeed)) * mods.speedMult, Math.min(1, dt * 8));
    p.x += Math.cos(p.angle) * p.speed * dt; p.y += Math.sin(p.angle) * p.speed * dt;
    const dMax = v.arenaRadius + 160;
    const dd = Math.hypot(p.x, p.y);
    if (dd > dMax) { p.x = (p.x / dd) * dMax; p.y = (p.y / dd) * dMax; p.angle = Math.atan2(-p.y, -p.x); }
    p.special = Math.min(COMBAT_BALANCE.specialMax, p.special + dt * 4.0);
    // Find nearest target for player auto-fire (boss in global_boss, rival fighter in tournament)
    const pSp = getHeroDef(sim.heroId).species;
    let aimTgt: { pilot: any; px: number; py: number } | null = null;
    if (v.mode !== 'global_boss') {
      let bd = 860 * 860;
      for (const f of v.fighters) {
        if (!f.alive || (v.mode === 'clan_vs_clan' && f.species === pSp)) continue;
        const d2 = (f.x - p.x) ** 2 + (f.y - p.y) ** 2;
        if (d2 < bd) { bd = d2; aimTgt = { pilot: f, px: f.x, py: f.y }; }
      }
    }
    firePlayerWeapons(dt, p, sim.build, sim.stats, sim.enemyPool, sim.projPool, cb, aimTgt, sim.inventory, true);
  }

  updateSkillSystems(dt, skillCtx); updateUltimateSystems(dt, skillCtx);
  if (v.mode === 'global_boss') {
    updateEnemies(dt, p, sim.enemyPool, sim.projPool, sim.bossHazards, cb, onKill, sim.stats.hitboxRadius, (k, x, y, pid) => sim.spawnEnemyAt(k, x, y, pid));
    updateAirshipSystems(dt, sim, cb, onKill);
  }
  stepVeilCombat(dt, sim, cb);
  scanDossierEncounters(sim, dt);
  updateProjectiles(dt, p, sim.stats.hitboxRadius, sim.enemyPool, sim.projPool, cb, onKill, sim.skills.radarTargetId);
  for (const pt of sim.particlePool.items) { if (!pt.active) continue; pt.life += dt; if (pt.life >= pt.maxLife) sim.particlePool.release(pt); else { pt.x += pt.vx * dt; pt.y += pt.vy * dt; } }
  for (let i = sim.floats.length - 1; i >= 0; i--) { const f = sim.floats[i]; f.life += dt; f.y += f.vy * dt; if (f.life >= f.maxLife) sim.floats.splice(i, 1); }
}
