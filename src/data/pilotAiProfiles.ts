import { clamp } from '../core/math';
import type { HeroId } from './heroes';

export type AiPersonality = 'kamikaze' | 'aggressor' | 'flanker' | 'sniper' | 'defensive' | 'tactician';
export type AiLevel = 1 | 2 | 3 | 4 | 5;
export type AiManeuver = 'engage' | 'dive' | 'breakaway' | 'kite';

export interface PilotAiRuntime {
  personality: AiPersonality;
  level: AiLevel;
  orbitDir: 1 | -1;
  sectorAngle: number;
  sectorDrift: number;
  radiusJitter: number;
  maneuver: AiManeuver;
  maneuverTimer: number;
  dashCd: number;
  dashTimer: number;
  sideCd: number;
  burstLeft: number;
  burstGap: number;
}

export interface AiPersonalityConfig {
  prefMinR: number;
  prefMaxR: number;
  diveChance: number;
  switchInterval: number;
  dodgeWeight: number;
  lowHpRetreat: number;
  berserkLowHp: boolean;
  speedBias: number;
  turnBias: number;
  fireRateBias: number;
}

export interface AiTierConfig {
  leadFactor: number;
  aimSpread: number;
  dodgeRange: number;
  dodgeStrength: number;
  dashCd: number;
  speedMult: number;
  turnMult: number;
  fireRateMult: number;
  dmgMult: number;
  hpMult: number;
  burstCount: number;
  useSideWeapon: boolean;
}

/**
 * Hidden combat personality assigned to every pilot according to their canon lore.
 * Never exposed as clunky HUD text — players discover each pilot's style in combat!
 */
export const HERO_AI_PERSONALITIES: Record<HeroId, AiPersonality> = {
  fox:     'flanker',   // Lyra Vex — acrobatic impossibly close passes
  fox_2:   'kamikaze',  // Kira Ember — fearless turbo daredevil
  fox_3:   'flanker',   // Sable Sterling — ambush feints & trick shots
  fox_4:   'flanker',   // Pip Duna — supersonic zigzag scout
  wolf:    'aggressor', // Fenrik Storm — relentless frontline pressure
  wolf_2:  'defensive', // Boreas Frost — stalwart shield guardian
  wolf_3:  'kamikaze',  // Ragnar Presa — wild berserker diving through fleets
  wolf_4:  'aggressor', // Valkor Sombra — cold night vanguard hunter
  eagle:   'sniper',    // Aquila Crest — legendary long-range marksman
  eagle_2: 'kamikaze',  // Tauron Garra — hot-headed heavy dive bomber
  eagle_3: 'aggressor', // Zephira Harpia — brutal storm interceptor
  eagle_4: 'defensive', // Cmd. Valerius — disciplined fleet tactician
  owl:     'tactician', // Vespera Nyx — calculated radar engineer
  owl_2:   'defensive', // Aurelia Pluma — calm protective wingman
  owl_3:   'sniper',    // Nivalis Alva — patient polar one-shot sniper
  owl_4:   'tactician'  // Prof. Orin — erratic high-cadence opportunist
};

export const AI_PERSONALITY_CONFIGS: Record<AiPersonality, AiPersonalityConfig> = {
  kamikaze:  { prefMinR: 155, prefMaxR: 255, diveChance: 0.72, switchInterval: 2.3, dodgeWeight: 0.45, lowHpRetreat: 0.0,  berserkLowHp: true,  speedBias: 1.12, turnBias: 1.15, fireRateBias: 1.12 },
  aggressor: { prefMinR: 210, prefMaxR: 325, diveChance: 0.42, switchInterval: 3.1, dodgeWeight: 0.75, lowHpRetreat: 0.16, berserkLowHp: false, speedBias: 1.05, turnBias: 1.08, fireRateBias: 1.08 },
  flanker:   { prefMinR: 255, prefMaxR: 405, diveChance: 0.25, switchInterval: 1.9, dodgeWeight: 1.12, lowHpRetreat: 0.28, berserkLowHp: false, speedBias: 1.10, turnBias: 1.24, fireRateBias: 1.02 },
  sniper:    { prefMinR: 455, prefMaxR: 615, diveChance: 0.05, switchInterval: 4.4, dodgeWeight: 1.20, lowHpRetreat: 0.46, berserkLowHp: false, speedBias: 0.96, turnBias: 0.94, fireRateBias: 0.86 },
  defensive: { prefMinR: 315, prefMaxR: 465, diveChance: 0.08, switchInterval: 3.8, dodgeWeight: 1.32, lowHpRetreat: 0.42, berserkLowHp: false, speedBias: 0.98, turnBias: 1.02, fireRateBias: 0.94 },
  tactician: { prefMinR: 345, prefMaxR: 515, diveChance: 0.18, switchInterval: 2.7, dodgeWeight: 1.22, lowHpRetreat: 0.34, berserkLowHp: false, speedBias: 1.02, turnBias: 1.10, fireRateBias: 1.00 }
};

export const AI_TIER_CONFIGS: Record<AiLevel, AiTierConfig> = {
  1: { leadFactor: 0.20, aimSpread: 0.24, dodgeRange: 110, dodgeStrength: 0.42, dashCd: 11.0, speedMult: 0.90, turnMult: 0.86, fireRateMult: 0.78, dmgMult: 0.82, hpMult: 0.88, burstCount: 1, useSideWeapon: false },
  2: { leadFactor: 0.44, aimSpread: 0.16, dodgeRange: 155, dodgeStrength: 0.74, dashCd: 8.2,  speedMult: 0.98, turnMult: 0.96, fireRateMult: 0.94, dmgMult: 0.96, hpMult: 1.00, burstCount: 1, useSideWeapon: false },
  3: { leadFactor: 0.66, aimSpread: 0.11, dodgeRange: 205, dodgeStrength: 1.05, dashCd: 6.2,  speedMult: 1.05, turnMult: 1.08, fireRateMult: 1.08, dmgMult: 1.10, hpMult: 1.15, burstCount: 2, useSideWeapon: true  },
  4: { leadFactor: 0.84, aimSpread: 0.065, dodgeRange: 248, dodgeStrength: 1.38, dashCd: 4.5,  speedMult: 1.13, turnMult: 1.20, fireRateMult: 1.24, dmgMult: 1.26, hpMult: 1.32, burstCount: 2, useSideWeapon: true  },
  5: { leadFactor: 0.98, aimSpread: 0.035, dodgeRange: 285, dodgeStrength: 1.72, dashCd: 3.3,  speedMult: 1.20, turnMult: 1.34, fireRateMult: 1.40, dmgMult: 1.45, hpMult: 1.50, burstCount: 3, useSideWeapon: true  }
};

const REBEL_PERSONALITIES: readonly AiPersonality[] = ['kamikaze', 'aggressor', 'flanker', 'tactician'];

export function computePilotAiLevel(
  ring: number,
  worldTier: number,
  pilotLevel: number,
  isRebel = false,
  relationBonus = 0
): AiLevel {
  const raw = 1 + ring * 0.62 + (worldTier - 1) * 0.95 + Math.floor(pilotLevel / 10) * 0.55 + relationBonus - (isRebel ? 0.8 : 0);
  return clamp(Math.round(raw), 1, 5) as AiLevel;
}

/** Deterministic pseudo-random helper in [0, 1) keyed off entity seed id. */
function seedFrac(seed: number, salt: number): number {
  const x = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Initializes per-pilot runtime AI state with golden-angle sector offsets and
 * individual radius/drift jitter so no two aircraft ever stack or mirror paths.
 */
export function createPilotAiRuntime(
  seedId: number,
  heroId: HeroId,
  level: AiLevel,
  isRebel = false,
  sectorOverride?: number
): PilotAiRuntime {
  const personality: AiPersonality = isRebel
    ? REBEL_PERSONALITIES[Math.abs(seedId) % REBEL_PERSONALITIES.length]
    : (HERO_AI_PERSONALITIES[heroId] ?? 'aggressor');
  const pCfg = AI_PERSONALITY_CONFIGS[personality];
  const goldenAngle = ((Math.abs(seedId) * 2.399963229728653) % (Math.PI * 2));
  const dir: 1 | -1 = seedFrac(seedId, 1) < 0.5 ? 1 : -1;
  return {
    personality,
    level,
    orbitDir: dir,
    sectorAngle: sectorOverride !== undefined ? sectorOverride : goldenAngle,
    sectorDrift: 0.24 + seedFrac(seedId, 2) * 0.44,
    radiusJitter: (seedFrac(seedId, 3) - 0.5) * 90,
    maneuver: personality === 'kamikaze' && seedFrac(seedId, 4) < 0.6 ? 'dive' : 'engage',
    maneuverTimer: 1.0 + seedFrac(seedId, 5) * pCfg.switchInterval,
    dashCd: 1.4 + seedFrac(seedId, 6) * 2.8,
    dashTimer: 0,
    sideCd: 0.7 + seedFrac(seedId, 7) * 1.1,
    burstLeft: 0,
    burstGap: 0
  };
}
