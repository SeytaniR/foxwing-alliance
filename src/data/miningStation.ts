import type { ItemId, OreId } from './items';

export type MiningTier = 'bronze' | 'silver' | 'gold' | 'diamond';

export const MINING_TIER_ORDER: readonly MiningTier[] = ['bronze', 'silver', 'gold', 'diamond'];

export interface MiningTierDef {
  tier: MiningTier;
  minRing: number;
  weight: number;
  oreId: OreId;
  color: string;
  hex: number;
  hpMult: number;
  dmgMult: number;
  aaCount: number;
  fighterCount: number;
  droneCount: number;
  cargoMin: number;
  cargoMax: number;
  cargoRivetsPerOre: number;
  sweepCount: number;
  sweepRivets: readonly [number, number];
  raidRivets: readonly [number, number];
  raidOre: readonly [number, number];
}

export const MINING_TIERS: Record<MiningTier, MiningTierDef> = {
  bronze: {
    tier: 'bronze', minRing: 1, weight: 55, oreId: 'ore_bronze', color: '#d68c52', hex: 0xd68c52,
    hpMult: 1.0, dmgMult: 1.0, aaCount: 2, fighterCount: 2, droneCount: 2,
    cargoMin: 3, cargoMax: 6, cargoRivetsPerOre: 7, sweepCount: 5,
    sweepRivets: [28, 45], raidRivets: [40, 62], raidOre: [4, 7]
  },
  silver: {
    tier: 'silver', minRing: 2, weight: 28, oreId: 'ore_silver', color: '#c4d8ea', hex: 0xc4d8ea,
    hpMult: 1.35, dmgMult: 1.18, aaCount: 3, fighterCount: 2, droneCount: 3,
    cargoMin: 3, cargoMax: 6, cargoRivetsPerOre: 13, sweepCount: 6,
    sweepRivets: [52, 82], raidRivets: [72, 108], raidOre: [4, 7]
  },
  gold: {
    tier: 'gold', minRing: 3, weight: 13, oreId: 'ore_gold', color: '#ffd448', hex: 0xffd448,
    hpMult: 1.8, dmgMult: 1.38, aaCount: 4, fighterCount: 3, droneCount: 3,
    cargoMin: 2, cargoMax: 5, cargoRivetsPerOre: 28, sweepCount: 7,
    sweepRivets: [95, 145], raidRivets: [125, 185], raidOre: [3, 6]
  },
  diamond: {
    tier: 'diamond', minRing: 4, weight: 4, oreId: 'ore_diamond', color: '#72f2ff', hex: 0x72f2ff,
    hpMult: 2.4, dmgMult: 1.62, aaCount: 4, fighterCount: 3, droneCount: 4,
    cargoMin: 2, cargoMax: 4, cargoRivetsPerOre: 58, sweepCount: 8,
    sweepRivets: [165, 240], raidRivets: [215, 310], raidOre: [2, 4]
  }
};

/** Exact platform geometry & normalized landmark sockets measured from station_platform.png (896x532). */
export const STATION_W = 540;
export const STATION_H = 321;
export const STATION_DOCK_RADIUS = 330;
export const MISSION_AREA_RADIUS = 1350;

export const STATION_DRILL_OFFSET: readonly [number, number] = [-0.005 * STATION_W, 0];
export const STATION_RUNWAY_X = -0.332 * STATION_W;
export const STATION_AA_SOCKETS: readonly (readonly [number, number])[] = [
  [-0.442 * STATION_W, -0.355 * STATION_H],
  [ 0.440 * STATION_W,  0.355 * STATION_H],
  [ 0.440 * STATION_W, -0.355 * STATION_H],
  [-0.442 * STATION_W,  0.355 * STATION_H]
];
export const STATION_PARKING_PADS: readonly (readonly [number, number])[] = [
  [-0.218 * STATION_W, -0.185 * STATION_H],
  [-0.218 * STATION_W,  0.185 * STATION_H],
  [STATION_RUNWAY_X,    0]
];

export const CRANE_PIVOT_FRAC = { x: 0.313, y: 0.497 };
export const CRANE_TIP_OFFSET = 140; // world px from pivot along boom angle

export function randInt(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min + 1));
}

export function rollMiningTierForRing(ring: number): MiningTier {
  const allowed = MINING_TIER_ORDER.filter((t) => MINING_TIERS[t].minRing <= Math.max(1, ring));
  const total = allowed.reduce((s, t) => s + MINING_TIERS[t].weight, 0);
  let roll = Math.random() * total;
  for (const t of allowed) {
    roll -= MINING_TIERS[t].weight;
    if (roll <= 0) return t;
  }
  return allowed[0] ?? 'bronze';
}

export function rollMiningRaidLoot(tier: MiningTier): { rivets: number; items: Partial<Record<ItemId, number>> } {
  const def = MINING_TIERS[tier];
  const rivets = randInt(def.raidRivets[0], def.raidRivets[1]);
  const items: Partial<Record<ItemId, number>> = {};
  items[def.oreId] = randInt(def.raidOre[0], def.raidOre[1]);
  items.welding_kit = tier === 'diamond' ? randInt(2, 3) : randInt(1, 2);
  if (tier === 'bronze') {
    items.reinforced_metal = randInt(1, 2);
    if (Math.random() < 0.45) items.ore_silver = randInt(1, 2);
  } else if (tier === 'silver') {
    items.ore_bronze = randInt(2, 4);
    items.reinforced_metal = randInt(2, 3);
    if (Math.random() < 0.45) items.crystal_core = 1;
    if (Math.random() < 0.35) items.ore_gold = 1;
  } else if (tier === 'gold') {
    items.ore_silver = randInt(2, 4);
    items.reinforced_metal = randInt(2, 4);
    items.carbon_fiber = randInt(1, 2);
    items.crystal_core = randInt(1, 2);
  } else {
    items.ore_gold = randInt(2, 4);
    items.carbon_fiber = randInt(2, 4);
    items.crystal_core = randInt(2, 4);
  }
  return { rivets, items };
}
