import type { FiniteWorldMap } from './worldGen';
import type { ObjectPool } from './pool';
import { isGroundEnemy } from '../data/enemies';
import type { GroundRuin, PooledEnemy } from './simTypes';

/**
 * Verifies that `(wx, wy)` AND its 4 cardinal footprint edges lie solidly on dry land
 * so ground bunkers (`aa_turret`) and land dreadnoughts (`colossus`) never overlap water.
 */
export function isDryLand(world: FiniteWorldMap, wx: number, wy: number, pad = 28): boolean {
  if (world.sample(wx, wy).elevation < 0.52) return false;
  if (world.sample(wx + pad, wy).elevation < 0.49) return false;
  if (world.sample(wx - pad, wy).elevation < 0.49) return false;
  if (world.sample(wx, wy + pad).elevation < 0.49) return false;
  if (world.sample(wx, wy - pad).elevation < 0.49) return false;
  return true;
}

/**
 * Searches expanding concentric rings around `(ax, ay)` for a dry-land spawn spot
 * clear of other ground units and bunker ruins. Returns `null` if no dry land exists
 * within range (NEVER falls back to ocean water!).
 */
export function findDryLandSpawn(
  world: FiniteWorldMap,
  ax: number,
  ay: number,
  heading: number,
  enemyPool: ObjectPool<PooledEnemy>,
  ruins: GroundRuin[],
  startR = 300,
  pad = 28,
  maxExtraR = 920
): { x: number; y: number } | null {
  const minD = Math.max(230, pad * 2.8);
  const m2 = minD * minD;
  const tooClose = (wx: number, wy: number): boolean => {
    for (let i = 0; i < enemyPool.items.length; i++) {
      const o = enemyPool.items[i];
      if (!o.active || !isGroundEnemy(o.kind)) continue;
      if ((o.x - wx) ** 2 + (o.y - wy) ** 2 < m2) return true;
    }
    for (let i = 0; i < ruins.length; i++) {
      if ((ruins[i].x - wx) ** 2 + (ruins[i].y - wy) ** 2 < m2 * 0.65) return true;
    }
    return false;
  };

  const rings = [startR, startR + 110, startR + 240, startR + 380, startR + 540, startR + 720, startR + maxExtraR];
  for (const rad of rings) {
    if (rad > startR + maxExtraR) continue;
    for (let s = 0; s < 24; s++) {
      const off = (s % 2 === 0 ? 1 : -1) * Math.ceil(s / 2) * (Math.PI / 12);
      const ang = heading + off + (Math.random() - 0.5) * 0.12;
      const wx = ax + Math.cos(ang) * rad;
      const wy = ay + Math.sin(ang) * rad;
      if (tooClose(wx, wy)) continue;
      if (isDryLand(world, wx, wy, pad)) return { x: wx, y: wy };
    }
  }
  return null;
}

/** Snaps a POI coordinate onto nearby solid island land, or returns `null` if deep ocean. */
export function snapPointToDryLand(
  world: FiniteWorldMap,
  x: number,
  y: number,
  pad = 42,
  maxR = 900
): { x: number; y: number } | null {
  if (isDryLand(world, x, y, pad)) return { x, y };
  for (let rad = 120; rad <= maxR; rad += 130) {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const wx = Math.round(x + Math.cos(ang) * rad);
      const wy = Math.round(y + Math.sin(ang) * rad);
      if (isDryLand(world, wx, wy, pad)) return { x: wx, y: wy };
    }
  }
  return null;
}
