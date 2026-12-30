import { angleDiff, clamp, lerp } from './math';
import type { ObjectPool } from './pool';
import {
  AI_PERSONALITY_CONFIGS,
  AI_TIER_CONFIGS,
  type AiLevel,
  type PilotAiRuntime
} from '../data/pilotAiProfiles';
import type { PlayerState, PooledProjectile } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';

export interface AiFlightAgent {
  id: number; x: number; y: number; angle: number; speed: number; bank: number;
  hp: number; maxHp: number; radius: number; strafePhase: number;
  aiLevel: AiLevel; ai: PilotAiRuntime;
}
export interface AiNeighbor { id: number; x: number; y: number; radius: number; }
export interface AiTarget { x: number; y: number; vx: number; vy: number; radius: number; }
export interface AiArenaBounds { centerX: number; centerY: number; maxRadius: number; }

const SEP_COMFORT_RADIUS = 138;
const SEP_PANIC_RADIUS = 84;

function triggerAiDash(agent: AiFlightAgent, cd: number, cb?: SimCallbacks, color = '#9ef6ff'): void {
  agent.ai.dashTimer = 0.22;
  agent.ai.dashCd = cd;
  cb?.spawnParticle('ring', agent.x, agent.y, 0, 0, 12, color, 0.26, 40);
}

function computeSeparation(
  agent: AiFlightAgent,
  neighbors: readonly AiNeighbor[]
): { sx: number; sy: number; crowdedCount: number } {
  let sx = 0;
  let sy = 0;
  let crowdedCount = 0;
  for (let i = 0; i < neighbors.length; i++) {
    const nb = neighbors[i];
    if (nb.id === agent.id) continue;
    const dx = agent.x - nb.x;
    const dy = agent.y - nb.y;
    const d2 = dx * dx + dy * dy;
    const minSep = SEP_COMFORT_RADIUS + nb.radius * 0.45;
    if (d2 >= minSep * minSep) continue;
    crowdedCount++;
    const d = Math.sqrt(d2) || 0.01;
    const nx = d > 0.05 ? dx / d : Math.cos(agent.id * 2.39996);
    const ny = d > 0.05 ? dy / d : Math.sin(agent.id * 2.39996);
    const norm = 1 - d / minSep;
    let weight = norm * norm * 3.1;
    if (d < SEP_PANIC_RADIUS) weight += ((SEP_PANIC_RADIUS - d) / SEP_PANIC_RADIUS) * 3.6;
    // Deterministic swirl tie-breaker stops planes bouncing head-on endlessly
    const swirl = agent.id < nb.id ? 0.42 : -0.42;
    sx += (nx - ny * swirl) * weight;
    sy += (ny + nx * swirl) * weight;
  }
  return { sx, sy, crowdedCount };
}

function computeProjectileDodge(
  agent: AiFlightAgent,
  projPool: ObjectPool<PooledProjectile>,
  isHostileProj: (pr: PooledProjectile) => boolean,
  dodgeRange: number
): { dx: number; dy: number; nearestDanger: number } {
  let ddx = 0;
  let ddy = 0;
  let nearestDanger = Infinity;
  const r2 = dodgeRange * dodgeRange;
  const items = projPool.items;
  for (let i = 0; i < items.length; i++) {
    const pr = items[i];
    if (!pr.active || pr.kind === 'bomb' || pr.kind === 'flak') continue;
    if (!isHostileProj(pr)) continue;
    const rx = agent.x - pr.x;
    const ry = agent.y - pr.y;
    const d2 = rx * rx + ry * ry;
    if (d2 > r2 || d2 < 1) continue;
    const spd2 = pr.vx * pr.vx + pr.vy * pr.vy;
    if (spd2 < 1) continue;
    // Only dodge shots heading roughly toward this aircraft
    const dot = rx * pr.vx + ry * pr.vy;
    if (dot <= 0) continue;
    const d = Math.sqrt(d2);
    const spd = Math.sqrt(spd2);
    const perpDist = Math.abs(rx * pr.vy - ry * pr.vx) / spd;
    const dangerR = agent.radius + pr.radius + 36;
    if (perpDist > dangerR) continue;
    if (d < nearestDanger) nearestDanger = d;
    const cross = rx * pr.vy - ry * pr.vx;
    const sign = cross >= 0 ? 1 : -1;
    const w = (1 - d / dodgeRange) * 2.2;
    ddx += (-pr.vy / spd) * sign * w;
    ddy += (pr.vx / spd) * sign * w;
  }
  return { dx: ddx, dy: ddy, nearestDanger };
}

/**
 * Unified Boids + Hidden Personality + Skill-Tier flight brain shared by
 * open-world rival pilots, rebels, allied wingmen, and all 15 Veil fighters.
 */
export function stepPilotFlightAi(
  dt: number,
  agent: AiFlightAgent,
  target: AiTarget | null,
  neighbors: readonly AiNeighbor[],
  projPool: ObjectPool<PooledProjectile>,
  isHostileProj: (pr: PooledProjectile) => boolean,
  baseSpeed: number,
  cb?: SimCallbacks,
  bounds?: AiArenaBounds,
  tether?: { x: number; y: number; maxR: number }
): void {
  const ai = agent.ai;
  const pCfg = AI_PERSONALITY_CONFIGS[ai.personality];
  const tier = AI_TIER_CONFIGS[agent.aiLevel];
  const hpFrac = agent.hp / Math.max(1, agent.maxHp);

  ai.maneuverTimer -= dt;
  ai.dashCd = Math.max(0, ai.dashCd - dt);
  ai.dashTimer = Math.max(0, ai.dashTimer - dt);
  ai.sectorAngle += ai.orbitDir * ai.sectorDrift * dt;

  const sep = computeSeparation(agent, neighbors);
  const dodge = computeProjectileDodge(agent, projPool, isHostileProj, tier.dodgeRange);

  // Dynamic personality state machine
  if (ai.maneuverTimer <= 0) {
    ai.maneuverTimer = pCfg.switchInterval * (0.72 + Math.random() * 0.56);
    if (ai.personality === 'kamikaze') {
      if (ai.maneuver === 'dive') { ai.maneuver = 'breakaway'; ai.maneuverTimer = 1.2 + Math.random() * 0.7; }
      else {
        ai.maneuver = 'dive';
        ai.maneuverTimer = 1.9 + Math.random() * 1.1;
        if (ai.dashCd <= 0 && agent.aiLevel >= 2 && target) triggerAiDash(agent, tier.dashCd * 1.1, cb, '#ff9848');
      }
    } else if (ai.personality === 'flanker') {
      ai.orbitDir = (ai.orbitDir === 1 ? -1 : 1) as 1 | -1;
      ai.maneuver = Math.random() < pCfg.diveChance ? 'dive' : 'engage';
    } else if (ai.personality === 'tactician' && sep.crowdedCount >= 2) {
      ai.sectorAngle += (Math.random() < 0.5 ? 1 : -1) * (1.1 + Math.random() * 0.7);
      ai.maneuver = 'kite';
    } else if (!pCfg.berserkLowHp && hpFrac < pCfg.lowHpRetreat) {
      ai.maneuver = 'kite';
    } else if (ai.personality === 'aggressor' && Math.random() < pCfg.diveChance) {
      ai.maneuver = 'dive';
      if (ai.dashCd <= 0 && agent.aiLevel >= 3 && target) triggerAiDash(agent, tier.dashCd, cb, '#ffca66');
    } else {
      ai.maneuver = 'engage';
    }
  }

  // Trigger evasive dash against close incoming bullets (Lv. 3+)
  if (agent.aiLevel >= 3 && ai.dashCd <= 0 && dodge.nearestDanger < 128 && pCfg.dodgeWeight >= 0.7) {
    triggerAiDash(agent, tier.dashCd, cb, '#8ef4ff');
  }

  let gx = 0;
  let gy = 0;
  let desiredSpd = baseSpeed * pCfg.speedBias * tier.speedMult;
  if (pCfg.berserkLowHp && hpFrac < 0.4) desiredSpd *= 1.14;

  if (target) {
    const td = Math.hypot(target.x - agent.x, target.y - agent.y) || 1;
    let prefR = (pCfg.prefMinR + pCfg.prefMaxR) * 0.5 + ai.radiusJitter + target.radius * 0.7;
    if (ai.maneuver === 'dive') { prefR = Math.max(95, target.radius + 58); desiredSpd *= 1.16; }
    else if (ai.maneuver === 'breakaway') { prefR = pCfg.prefMaxR + 170 + target.radius * 0.7; desiredSpd *= 1.14; }
    else if (ai.maneuver === 'kite') { prefR = pCfg.prefMaxR + 125 + target.radius * 0.8; }

    // Aim toward unique rotating sector anchor around the target (kills clumping!)
    const weave = ai.personality === 'flanker' ? Math.sin(agent.strafePhase * 3.1) * 58 : Math.sin(agent.strafePhase * 1.4) * 22;
    const anchorX = target.x + Math.cos(ai.sectorAngle) * prefR - Math.sin(ai.sectorAngle) * weave;
    const anchorY = target.y + Math.sin(ai.sectorAngle) * prefR + Math.cos(ai.sectorAngle) * weave;
    const adx = anchorX - agent.x;
    const ady = anchorY - agent.y;
    const ad = Math.hypot(adx, ady) || 1;
    gx = (adx / ad) * 1.45;
    gy = (ady / ad) * 1.45;

    // Soft clearance ring around target hull (except kamikaze dive!)
    const minHull = target.radius + (ai.maneuver === 'dive' ? 42 : 94);
    if (td < minHull) {
      const push = ((minHull - td) / minHull) * 2.8;
      gx += ((agent.x - target.x) / td) * push;
      gy += ((agent.y - target.y) / td) * push;
    }
    if (td > pCfg.prefMaxR + 220) desiredSpd *= 1.16;
  } else {
    gx = Math.cos(agent.angle);
    gy = Math.sin(agent.angle);
  }

  // Combine goal + strong anti-clumping separation + projectile dodge
  let vx = gx + sep.sx * 1.35 + dodge.dx * pCfg.dodgeWeight * tier.dodgeStrength;
  let vy = gy + sep.sy * 1.35 + dodge.dy * pCfg.dodgeWeight * tier.dodgeStrength;

  // Soft tether for open-world wingmen so they fight freely without drifting away
  if (tether) {
    const tdx = tether.x - agent.x;
    const tdy = tether.y - agent.y;
    const td = Math.hypot(tdx, tdy) || 1;
    if (td > tether.maxR) {
      const pull = clamp((td - tether.maxR) / 180, 0.5, 4.5);
      vx += (tdx / td) * pull;
      vy += (tdy / td) * pull;
      desiredSpd *= 1.18;
    }
  }

  // High-priority containment inside arena / shrinking Acid Storm
  if (bounds) {
    const bdx = agent.x - bounds.centerX;
    const bdy = agent.y - bounds.centerY;
    const bd = Math.hypot(bdx, bdy) || 1;
    if (bd > bounds.maxRadius) {
      const pull = clamp((bd - bounds.maxRadius) / 90, 1.5, 7.0);
      vx -= (bdx / bd) * pull;
      vy -= (bdy / bd) * pull;
    }
  }

  const desiredAng = Math.hypot(vx, vy) > 0.02 ? Math.atan2(vy, vx) : agent.angle;
  const maxTurn = 3.2 * pCfg.turnBias * tier.turnMult * (ai.dashTimer > 0 ? 1.45 : 1);
  const turn = clamp(angleDiff(agent.angle, desiredAng) * 4.4, -maxTurn, maxTurn);
  agent.angle += turn * dt;
  agent.bank = lerp(agent.bank, clamp(turn / Math.max(1, maxTurn), -1, 1), Math.min(1, dt * 9));

  const finalSpd = ai.dashTimer > 0 ? Math.max(desiredSpd * 1.95, 440) : desiredSpd;
  agent.speed = lerp(agent.speed, finalSpd, Math.min(1, dt * 6.5));
  agent.x += Math.cos(agent.angle) * agent.speed * dt;
  agent.y += Math.sin(agent.angle) * agent.speed * dt;
  if (ai.dashTimer > 0 && Math.random() < 0.45) {
    cb?.spawnParticle('spark', agent.x - Math.cos(agent.angle) * 20, agent.y - Math.sin(agent.angle) * 20, -Math.cos(agent.angle) * 60, -Math.sin(agent.angle) * 60, 2.8, '#9cf6ff', 0.24);
  }
}

/** Open-world allied wingman flight: engages nearby threats dynamically, otherwise spaced boids formation. */
export function stepAllyWingmanAi(
  dt: number,
  agent: AiFlightAgent,
  player: PlayerState,
  target: AiTarget | null,
  neighbors: readonly AiNeighbor[],
  projPool: ObjectPool<PooledProjectile>,
  formOff: readonly [number, number],
  cb?: SimCallbacks
): void {
  const pDist = Math.hypot(agent.x - player.x, agent.y - player.y);
  if (target && player.hp > 0 && pDist < 620) {
    stepPilotFlightAi(
      dt, agent, target, neighbors, projPool,
      (pr) => !pr.fromPlayer, Math.max(210, player.speed * 1.06),
      cb, undefined, { x: player.x, y: player.y, maxR: 540 }
    );
    return;
  }
  const pCos = Math.cos(player.angle);
  const pSin = Math.sin(player.angle);
  const sway = Math.sin(agent.strafePhase * 1.4 + agent.id * 1.9) * 18;
  const fx = player.x + pCos * formOff[0] - pSin * (formOff[1] + sway);
  const fy = player.y + pSin * formOff[0] + pCos * (formOff[1] + sway);
  const sep = computeSeparation(agent, neighbors);
  const fdx = fx - agent.x;
  const fdy = fy - agent.y;
  const fd = Math.hypot(fdx, fdy) || 1;
  const desired = fd > 48
    ? Math.atan2(fdy / fd + sep.sy * 0.7, fdx / fd + sep.sx * 0.7)
    : player.angle;
  const turn = clamp(angleDiff(agent.angle, desired) * 4.8, -3.9, 3.9);
  agent.angle += turn * dt;
  agent.bank = lerp(agent.bank, clamp(turn / 3.9, -1, 1), Math.min(1, dt * 9));
  const targetSpd = fd > 180 ? Math.max(280, player.speed * 1.48) : (fd > 56 ? Math.max(190, player.speed * 1.1) : Math.max(140, player.speed));
  agent.speed = lerp(agent.speed, targetSpd, Math.min(1, dt * 7));
  agent.x += Math.cos(agent.angle) * agent.speed * dt;
  agent.y += Math.sin(agent.angle) * agent.speed * dt;
  if (fd > 1250) { agent.x = fx; agent.y = fy; }
}
