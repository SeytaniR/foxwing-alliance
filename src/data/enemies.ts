export type EnemyKind = 'aa_turret' | 'kamikaze' | 'crab' | 'centipede';

export interface EnemyArchetype {
  kind: EnemyKind;
  nameKey: string;
  isGround: boolean;
  isBoss: boolean;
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
    radius: 54,
    drawSize: 188,
    speed: 108,
    xp: 180
  },
  centipede: {
    kind: 'centipede',
    nameKey: 'enemy.centipede',
    isGround: false,
    isBoss: true,
    maxHp: 1100,
    radius: 28,
    drawSize: 86,
    speed: 225,
    xp: 190
  }
};
