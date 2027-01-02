/**
 * Single source of truth for balance, rarity scaling, world scale, and combat tuning.
 * All formulas live here so offline & future authoritative MMO servers match identically.
 */
export type RarityId = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export const RARITY_ORDER: readonly RarityId[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY_META: Record<RarityId, { border: string; statMult: number; labelKey: string }> = {
  common:    { border: '#3ecf6b', statMult: 1.00, labelKey: 'rarity.common' },    // Verde
  rare:      { border: '#3aa0ff', statMult: 1.12, labelKey: 'rarity.rare' },      // Azul
  epic:      { border: '#b266ff', statMult: 1.26, labelKey: 'rarity.epic' },      // Roxo
  legendary: { border: '#ff9a2e', statMult: 1.44, labelKey: 'rarity.legendary' }, // Laranja
  mythic:    { border: '#ff3e4d', statMult: 1.68, labelKey: 'rarity.mythic' }     // Vermelho
};

// Finite giant world: 20 minutes straight-line flight at max cruise speed (325 px/s) = 390,000 px!
export const WORLD_CONFIG = {
  fixedSeed: 731942,
  size: 390_000,
  halfSize: 195_000,
  macroGrid: 192, // 192x192 compact biome/elevation macro-map baked once on loading screen (~73 KB)
  chunkSize: 256,
  tileStep: 4,
  maxCachedChunks: 300,
  fixedDt: 1 / 60,
  maxActiveEnemies: 24,
  maxActiveProjectiles: 420,
  maxActiveParticles: 240
} as const;

export function moduleLevelMultiplier(level: number, rarity: RarityId): number {
  const safeLvl = Math.max(1, Math.floor(level));
  const rMult = RARITY_META[rarity]?.statMult ?? 1.0;
  // Fair gentle scaling per level with NO hard level cap (Rule 13)
  return rMult * (1 + (safeLvl - 1) * 0.045);
}

/** Shared progressive pilot XP curve (used by simulation, HUD, and Talent Tree). */
export function pilotXpForNextLevel(level: number): number {
  const n = Math.max(1, Math.floor(level)) - 1;
  return Math.round(180 + n * 115 + Math.pow(n, 1.55) * 28);
}

export const COMBAT_BALANCE = {
  dashSpeedMult: 2.35,
  dashDuration: 0.24,
  dashCooldown: 3.0,
  dashInvuln: 0.28,
  specialMax: 100,
  specialGainHit: 3.5,
  specialGainKill: 14,
  specialDuration: 0.9,
  skill1Cooldown: 6.5,
  skill2Cooldown: 9.0,
  aaFlakDamage: 18,
  droneBlastDamage: 32,
  crabShellDamage: 20,
  centipedePoisonDps: 4,
  centipedePoisonDuration: 5.0,
  playerXpPerKill: 25
} as const;
