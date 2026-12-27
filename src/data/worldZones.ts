/**
 * Hybrid Open-World Progression: 5 Concentric Danger Rings + Center Safe Zone
 * + Infinite World Threat Ascension (`Mundo I, II, III... ∞`).
 */
export const SAFE_ZONE_RADIUS = 900;
export const POIS_FOR_ASCENSION = 3;
export const TIER_LEVEL_STEP = 35;

export interface DangerRingDef {
  id: number;
  key: string;
  shortKey: string;
  color: string;
  minDist: number;
  maxDist: number;
  baseMinLvl: number;
  baseMaxLvl: number;
  maxActiveEnemies: number;
  spawnInterval: number;
  bossChance: number;
}

export const DANGER_RINGS: readonly DangerRingDef[] = [
  { id: 1, key: 'zone.ring1', shortKey: 'zone.ring1_short', color: '#3ecf6b', minDist: SAFE_ZONE_RADIUS, maxDist: 7_500,   baseMinLvl: 1,  baseMaxLvl: 10,  maxActiveEnemies: 5,  spawnInterval: 3.4, bossChance: 0.0  },
  { id: 2, key: 'zone.ring2', shortKey: 'zone.ring2_short', color: '#3aa0ff', minDist: 7_500,            maxDist: 24_000,  baseMinLvl: 10, baseMaxLvl: 25,  maxActiveEnemies: 7,  spawnInterval: 2.9, bossChance: 0.14 },
  { id: 3, key: 'zone.ring3', shortKey: 'zone.ring3_short', color: '#b266ff', minDist: 24_000,           maxDist: 60_000,  baseMinLvl: 25, baseMaxLvl: 45,  maxActiveEnemies: 8,  spawnInterval: 2.5, bossChance: 0.22 },
  { id: 4, key: 'zone.ring4', shortKey: 'zone.ring4_short', color: '#ff9a2e', minDist: 60_000,           maxDist: 120_000, baseMinLvl: 45, baseMaxLvl: 75,  maxActiveEnemies: 10, spawnInterval: 2.1, bossChance: 0.30 },
  { id: 5, key: 'zone.ring5', shortKey: 'zone.ring5_short', color: '#ff3e4d', minDist: 120_000,          maxDist: 195_000, baseMinLvl: 75, baseMaxLvl: 115, maxActiveEnemies: 12, spawnInterval: 1.8, bossChance: 0.38 }
];

export interface ZoneSnapshot {
  ring: number;
  isSafe: boolean;
  nameKey: string;
  shortKey: string;
  color: string;
  enemyLevel: number;
  minLvl: number;
  maxLvl: number;
  worldTier: number;
}

export interface EnemyScaleOpts {
  level: number;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  xpMult: number;
  rivetBase: number;
  aaPips: number;
  poiId?: string;
  isSupreme?: boolean;
}

export function getRingDef(ringId: number): DangerRingDef {
  return DANGER_RINGS.find((r) => r.id === ringId) ?? DANGER_RINGS[0];
}

export function getZoneAt(x: number, y: number, worldTier = 1): ZoneSnapshot {
  const tier = Math.max(1, Math.floor(worldTier));
  const tierBonus = (tier - 1) * TIER_LEVEL_STEP;
  const dist = Math.hypot(x, y);

  if (dist < SAFE_ZONE_RADIUS) {
    return {
      ring: 0,
      isSafe: true,
      nameKey: 'zone.safe',
      shortKey: 'zone.safe_short',
      color: '#68e2ff',
      enemyLevel: 1 + tierBonus,
      minLvl: 1 + tierBonus,
      maxLvl: 1 + tierBonus,
      worldTier: tier
    };
  }

  let ring = DANGER_RINGS[DANGER_RINGS.length - 1];
  for (const r of DANGER_RINGS) {
    if (dist < r.maxDist) { ring = r; break; }
  }
  const t = Math.max(0, Math.min(1, (dist - ring.minDist) / Math.max(1, ring.maxDist - ring.minDist)));
  const baseLvl = Math.round(ring.baseMinLvl + (ring.baseMaxLvl - ring.baseMinLvl) * t);

  return {
    ring: ring.id,
    isSafe: false,
    nameKey: ring.key,
    shortKey: ring.shortKey,
    color: ring.color,
    enemyLevel: baseLvl + tierBonus,
    minLvl: ring.baseMinLvl + tierBonus,
    maxLvl: ring.baseMaxLvl + tierBonus,
    worldTier: tier
  };
}

export function computeEnemyScaling(x: number, y: number, worldTier = 1, poiId = ''): EnemyScaleOpts {
  const z = getZoneAt(x, y, worldTier);
  const effLvl = z.enemyLevel;
  const ring = Math.max(1, z.ring);
  const tierPow = Math.max(0, z.worldTier - 1);
  return {
    level: effLvl,
    hpMult: (1 + (effLvl - 1) * 0.14) * Math.pow(1.45, tierPow),
    dmgMult: (1 + (effLvl - 1) * 0.055) * Math.pow(1.20, tierPow),
    speedMult: Math.min(1.45, 1 + (effLvl - 1) * 0.004),
    xpMult: (1 + (effLvl - 1) * 0.10) * Math.pow(1.30, tierPow),
    rivetBase: Math.max(1, Math.round((1 + (effLvl - 1) * 0.18) * Math.pow(1.35, tierPow))),
    aaPips: Math.min(6, 2 + Math.floor((ring - 1) / 2) + Math.floor(tierPow / 2)),
    poiId
  };
}

export function formatCompassDir(angleRad: number): string {
  const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const idx = Math.round(((angleRad % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
  return dirs[idx];
}

export function toRomanTier(n: number): string {
  const map: Array<[number, string]> = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let rem = Math.max(1, Math.floor(n));
  if (rem > 39) return String(rem);
  let out = '';
  for (const [v, s] of map) {
    while (rem >= v) { out += s; rem -= v; }
  }
  return out;
}
