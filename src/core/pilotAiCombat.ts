import { clamp } from './math';
import type { ObjectPool } from './pool';
import { AI_PERSONALITY_CONFIGS, AI_TIER_CONFIGS } from '../data/pilotAiProfiles';
import type { AircraftBuild } from '../data/modules';
import type { PooledProjectile } from './simTypes';
import type { AiFlightAgent, AiTarget } from './pilotAiBrain';

export interface AiWeaponOpts {
  fromPlayer: boolean;
  allyShot?: boolean;
  targetId: number;
  baseDmg: number;
  friendlySpeedBoost?: boolean;
  maxRange?: number;
  fireRateMult?: number;
}

/** First-order velocity intercept aiming scaled by AI skill tier leadFactor & spread. */
export function computeLeadAngle(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  tvx: number,
  tvy: number,
  projSpeed: number,
  leadFactor: number,
  aimSpread: number
): number {
  const dist = Math.hypot(tx - sx, ty - sy);
  const t = clamp(dist / Math.max(120, projSpeed), 0, 1.35) * leadFactor;
  const px = tx + tvx * t;
  const py = ty + tvy * t;
  const jitter = (Math.random() - 0.5) * 2 * aimSpread;
  return Math.atan2(py - sy, px - sx) + jitter;
}

function spawnAiShot(
  projPool: ObjectPool<PooledProjectile>,
  fromPlayer: boolean,
  allyShot: boolean,
  targetId: number,
  kind: PooledProjectile['kind'],
  x: number,
  y: number,
  ang: number,
  speed: number,
  dmg: number,
  radius: number,
  maxLife: number
): void {
  const pr = projPool.acquire();
  if (!pr) return;
  pr.fromPlayer = fromPlayer;
  pr.allyShot = allyShot;
  pr.kind = kind;
  pr.x = x; pr.y = y; pr.x0 = x; pr.y0 = y; pr.tx = x; pr.ty = y;
  pr.angle = ang; pr.speed = speed;
  pr.vx = Math.cos(ang) * speed; pr.vy = Math.sin(ang) * speed;
  pr.damage = Math.max(1, Math.round(dmg)); pr.radius = radius;
  pr.life = 0; pr.maxLife = maxLife; pr.z = 1; pr.vz = targetId;
  pr.targetId = targetId; pr.hitChecked = false; pr.flybyDone = false;
}

/**
 * Fires modular front bursts and Lv. 3+ side weapons for any AI pilot
 * (open-world allies, rivals, rebels, and Veil Tournament / Global Boss fighters).
 */
export function firePilotAiWeapons(
  dt: number,
  agent: AiFlightAgent & { fireCd: number },
  build: AircraftBuild,
  target: AiTarget | null,
  projPool: ObjectPool<PooledProjectile>,
  opts: AiWeaponOpts
): void {
  agent.ai.sideCd = Math.max(0, agent.ai.sideCd - dt);
  agent.ai.burstGap = Math.max(0, agent.ai.burstGap - dt);
  if (!target) { agent.ai.burstLeft = 0; return; }

  const dist = Math.hypot(target.x - agent.x, target.y - agent.y);
  const maxR = opts.maxRange ?? 760;
  if (dist > maxR) return;

  const pCfg = AI_PERSONALITY_CONFIGS[agent.ai.personality];
  const tier = AI_TIER_CONFIGS[agent.aiLevel];
  const frMult = (opts.fireRateMult ?? 1) * tier.fireRateMult * pCfg.fireRateBias;
  const dmgBase = opts.baseDmg * tier.dmgMult;
  const fast = !!opts.friendlySpeedBoost;
  const ally = !!opts.allyShot;
  const front = build.slots.front;
  const side = build.slots.side;

  // Front weapon burst initiation + follow-up burst shots
  if (agent.ai.burstLeft <= 0 && agent.fireCd <= 0) {
    agent.ai.burstLeft = front === 'cannon' ? 1 : (front === 'gatling' ? tier.burstCount + 1 : tier.burstCount);
    agent.ai.burstGap = 0;
    const baseCd = front === 'cannon' ? (fast ? 0.62 : 1.08) : (front === 'gatling' ? (fast ? 0.44 : 0.78) : (fast ? 0.48 : 0.86));
    agent.fireCd = baseCd / frMult;
  }

  if (agent.ai.burstLeft > 0 && agent.ai.burstGap <= 0) {
    agent.ai.burstLeft--;
    agent.ai.burstGap = front === 'gatling' ? 0.08 : 0.11;
    const pSpd = front === 'cannon' ? (fast ? 580 : 385) : (front === 'gatling' ? (fast ? 720 : 455) : (fast ? 680 : 420));
    const aim = computeLeadAngle(agent.x, agent.y, target.x, target.y, target.vx, target.vy, pSpd, tier.leadFactor, tier.aimSpread * (front === 'gatling' ? 1.3 : 1));
    const mx = agent.x + Math.cos(aim) * 24;
    const my = agent.y + Math.sin(aim) * 24;
    if (front === 'cannon') {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, fast ? 'heavy' : 'shell', mx, my, aim, pSpd, dmgBase * 1.75, 6.5, 1.85);
    } else if (front === 'gatling') {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, fast ? 'tracer' : 'orb', mx, my, aim, pSpd, dmgBase * 0.72, 4.5, 1.5);
    } else {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, fast ? 'tracer' : 'orb', mx, my, aim, pSpd, dmgBase, 5, 1.6);
    }
  }

  // Side modular weapons unlocked at AI Level 3+ (infinite ammo, matching player rules)
  if (!tier.useSideWeapon || side === 'none' || agent.ai.sideCd > 0) return;

  const perpX = -Math.sin(agent.angle);
  const perpY = Math.cos(agent.angle);

  if (side === 'tesla' && dist < 560) {
    const pSpd = fast ? 640 : 440;
    const aim = computeLeadAngle(agent.x, agent.y, target.x, target.y, target.vx, target.vy, pSpd, tier.leadFactor, tier.aimSpread * 0.9);
    for (const s of [-1, 1]) {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, 'lightning', agent.x + perpX * s * 18, agent.y + perpY * s * 18, aim + s * 0.07, pSpd, dmgBase * 0.9, 6.5, 1.15);
    }
    agent.ai.sideCd = 1.15 / frMult;
  } else if (side === 'flamer' && dist < 390) {
    const pSpd = Math.max(540, agent.speed + 500);
    const aim = computeLeadAngle(agent.x, agent.y, target.x, target.y, target.vx, target.vy, pSpd, tier.leadFactor * 0.7, 0.22);
    for (const s of [-1, 1]) {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, 'flamer', agent.x + perpX * s * 18, agent.y + perpY * s * 18, aim + (Math.random() - 0.5) * 0.22, pSpd, dmgBase * 0.55, 9, 0.65);
    }
    agent.ai.sideCd = 0.24 / frMult;
  } else if (side === 'missiles' && dist < 720) {
    const aim = computeLeadAngle(agent.x, agent.y, target.x, target.y, target.vx, target.vy, 430, tier.leadFactor, 0.08);
    const kind: PooledProjectile['kind'] = opts.fromPlayer || opts.targetId >= 200 ? 'missile' : 'shell';
    for (const s of [-1, 1]) {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, kind, agent.x + perpX * s * 18, agent.y + perpY * s * 18, aim + s * 0.24, 420, dmgBase * 1.15, 6, 2.0);
    }
    agent.ai.sideCd = 2.2 / frMult;
  } else if (side === 'wing_guns' && dist < 640) {
    const pSpd = fast ? 660 : 410;
    const aim = computeLeadAngle(agent.x, agent.y, target.x, target.y, target.vx, target.vy, pSpd, tier.leadFactor, tier.aimSpread);
    for (const s of [-1, 1]) {
      spawnAiShot(projPool, opts.fromPlayer, ally, opts.targetId, fast ? 'tracer' : 'orb', agent.x + perpX * s * 18, agent.y + perpY * s * 18, aim + s * 0.14, pSpd, dmgBase * 0.72, 4.5, 1.5);
    }
    agent.ai.sideCd = 0.78 / frMult;
  }
}
