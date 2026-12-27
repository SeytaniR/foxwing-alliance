import { ObjectPool } from './pool';
import type { EnemyKind } from '../data/enemies';
import type { PlayerState, PooledEnemy } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';
import type { PoiSystemState } from './poiSystem';

export interface AscensionState {
  active: boolean;
  bossId: number;
  phase2Summoned: boolean;
}

export function createAscensionState(): AscensionState {
  return { active: false, bossId: 0, phase2Summoned: false };
}

export function getActiveSupremeBoss(asc: AscensionState, pool: ObjectPool<PooledEnemy>): PooledEnemy | null {
  if (!asc.active) return null;
  for (let i = 0; i < pool.items.length; i++) {
    const e = pool.items[i];
    if (e.active && !e.defeated && e.id === asc.bossId && e.isSupreme) return e;
  }
  return null;
}

function isNearAlliedBeacon(p: PlayerState, pois: PoiSystemState): boolean {
  if (Math.hypot(p.x, p.y) < 380) return true;
  for (let i = 0; i < pois.pois.length; i++) {
    const q = pois.pois[i];
    if (q.cleared && Math.hypot(p.x - q.x, p.y - q.y) < q.radius * 0.65) return true;
  }
  return false;
}

/**
 * Handles Allied Beacon passive aerial repair (Safe Base + cleared POI pads)
 * and Supreme Boss Ascension Trial lifecycle (escorts on Phase 2 + victory jackpot).
 */
export function updateAscensionAndBeacons(
  dt: number,
  asc: AscensionState,
  pois: PoiSystemState,
  player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>,
  worldTier: number,
  cb: SimCallbacks,
  spawnEscort: (kind: EnemyKind, x: number, y: number) => void,
  onVictory: (xp: number, rivets: number) => void
): void {
  if (player.hp > 0 && !asc.active && isNearAlliedBeacon(player, pois)) {
    const needHp = player.hp < player.maxHp;
    const needSh = player.maxShield > 0 && player.shield < player.maxShield;
    if (needHp || needSh) {
      player.hp = Math.min(player.maxHp, player.hp + 16 * dt);
      if (player.maxShield > 0) player.shield = Math.min(player.maxShield, player.shield + 22 * dt);
      if (Math.random() < 0.14) {
        cb.spawnParticle('spark', player.x + (Math.random() - 0.5) * 44, player.y + (Math.random() - 0.5) * 44, 0, -28, 3, '#58ffaa', 0.45);
      }
    }
  }

  if (!asc.active) return;

  const boss = getActiveSupremeBoss(asc, enemyPool);
  if (!boss) {
    // Wait until the boss finishes its death animation (if still active & defeated)
    const dying = enemyPool.items.find((e) => e.active && e.id === asc.bossId && e.isSupreme);
    if (dying && dying.defeated) return;

    asc.active = false;
    asc.bossId = 0;
    asc.phase2Summoned = false;
    const tierPow = Math.max(0, worldTier - 1);
    const xp = Math.round(420 * Math.pow(1.35, tierPow));
    const rivets = Math.round(80 * Math.pow(1.4, tierPow));
    onVictory(xp, rivets);
    return;
  }

  if (boss.phase2 && !asc.phase2Summoned) {
    asc.phase2Summoned = true;
    if (worldTier >= 2) {
      spawnEscort('centipede', boss.x - 280, boss.y - 160);
      spawnEscort('kamikaze', boss.x + 260, boss.y + 140);
    } else {
      spawnEscort('kamikaze', boss.x - 240, boss.y - 120);
      spawnEscort('kamikaze', boss.x + 240, boss.y + 120);
    }
  }
}
