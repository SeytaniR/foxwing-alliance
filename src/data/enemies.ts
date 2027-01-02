export type EnemyKind = 'aa_turret' | 'kamikaze' | 'crab' | 'centipede' | 'leviathan' | 'wasp_queen' | 'colossus' | 'hive_carrier' | 'bee_worker' | 'bee_queen' | 'starfish' | 'mining_drone' | 'mining_crane' | 'mining_mothership' | 'vault_airship' | 'airship_missile';

export type EnemyTier = 'normal' | 'boss' | 'mega_boss';

export function isGroundEnemy(kind: EnemyKind): boolean {
  return kind === 'aa_turret' || kind === 'colossus';
}

export function getEnemyTier(kind: EnemyKind, isSupreme = false): EnemyTier {
  if (isSupreme || kind === 'vault_airship' || kind === 'mining_crane' || kind === 'mining_mothership') return 'mega_boss';
  return ENEMY_ARCHETYPES[kind].isBoss ? 'boss' : 'normal';
}

export interface EnemyArchetype {
  kind: EnemyKind;
  nameKey: string;
  isGround: boolean;
  isBoss: boolean;
  isMunition?: boolean;
  maxHp: number;
  maxPips?: number;
  radius: number;
  drawSize: number;
  speed: number;
  xp: number;
}

/**
 * Enemy Pool registry (Rule 12): every enemy is spawned from reusable pools
 * using data-driven archetypes faithful to the prototype stats.
 */
export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetype> = {
  aa_turret: {
    kind: 'aa_turret',
    nameKey: 'enemy.aa_turret',
    isGround: true,
    isBoss: false,
    maxHp: 2,
    maxPips: 2,
    radius: 30,
    drawSize: 58,
    speed: 0,
    xp: 45
  },
  kamikaze: {
    kind: 'kamikaze',
    nameKey: 'enemy.kamikaze',
    isGround: false,
    isBoss: false,
    maxHp: 55,
    radius: 16,
    drawSize: 56,
    speed: 290,
    xp: 25
  },
  crab: {
    kind: 'crab',
    nameKey: 'enemy.crab',
    isGround: false,
    isBoss: true,
    maxHp: 1200,
    radius: 73,
    drawSize: 254,
    speed: 108,
    xp: 180
  },
  centipede: {
    kind: 'centipede',
    nameKey: 'enemy.centipede',
    isGround: false,
    isBoss: true,
    maxHp: 1100,
    radius: 38,
    drawSize: 116,
    speed: 225,
    xp: 190
  },
  leviathan: {
    kind: 'leviathan',
    nameKey: 'enemy.leviathan',
    isGround: false,
    isBoss: true,
    maxHp: 2100,
    radius: 100,
    drawSize: 367,
    speed: 62,
    xp: 280
  },
  wasp_queen: {
    kind: 'wasp_queen',
    nameKey: 'enemy.wasp_queen',
    isGround: false,
    isBoss: true,
    maxHp: 1450,
    radius: 59,
    drawSize: 211,
    speed: 235,
    xp: 250
  },
  colossus: {
    kind: 'colossus',
    nameKey: 'enemy.colossus',
    isGround: true,
    isBoss: true,
    maxHp: 6,
    maxPips: 6,
    radius: 100,
    drawSize: 302,
    speed: 38,
    xp: 270
  },
  hive_carrier: {
    kind: 'hive_carrier',
    nameKey: 'enemy.hive_carrier',
    isGround: false,
    isBoss: true,
    maxHp: 2400,
    radius: 100,
    drawSize: 335,
    speed: 52,
    xp: 340
  },
  bee_worker: {
    kind: 'bee_worker',
    nameKey: 'enemy.bee_worker',
    isGround: false,
    isBoss: false,
    maxHp: 46,
    radius: 15,
    drawSize: 58,
    speed: 275,
    xp: 18
  },
  bee_queen: {
    kind: 'bee_queen',
    nameKey: 'enemy.bee_queen',
    isGround: false,
    isBoss: true,
    maxHp: 1650,
    radius: 70,
    drawSize: 248,
    speed: 185,
    xp: 260
  },
  starfish: {
    kind: 'starfish',
    nameKey: 'enemy.starfish',
    isGround: false,
    isBoss: true,
    maxHp: 1850,
    radius: 78,
    drawSize: 265,
    speed: 95,
    xp: 290
  },
  mining_drone: {
    kind: 'mining_drone',
    nameKey: 'enemy.mining_drone',
    isGround: false,
    isBoss: false,
    maxHp: 78,
    radius: 17,
    drawSize: 64,
    speed: 315,
    xp: 34
  },
  mining_crane: {
    kind: 'mining_crane',
    nameKey: 'enemy.mining_crane',
    isGround: false,
    isBoss: true,
    maxHp: 1450,
    radius: 78,
    drawSize: 297,
    speed: 0,
    xp: 220
  },
  mining_mothership: {
    kind: 'mining_mothership',
    nameKey: 'enemy.mining_mothership',
    isGround: false,
    isBoss: true,
    maxHp: 2200,
    radius: 103,
    drawSize: 392,
    speed: 68,
    xp: 360
  },
  vault_airship: {
    kind: 'vault_airship',
    nameKey: 'enemy.vault_airship',
    isGround: false,
    isBoss: true,
    maxHp: 3800,
    radius: 116,
    drawSize: 432,
    speed: 44,
    xp: 520
  },
  airship_missile: {
    kind: 'airship_missile',
    nameKey: 'enemy.airship_missile',
    isGround: false,
    isBoss: false,
    isMunition: true,
    maxHp: 95,
    radius: 16,
    drawSize: 54,
    speed: 145,
    xp: 12
  }
};
