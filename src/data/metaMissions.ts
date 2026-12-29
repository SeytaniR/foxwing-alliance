import { ENEMY_ARCHETYPES, type EnemyKind, type EnemyTier, getEnemyTier } from './enemies';
import type { ItemId } from './items';
import { t } from '../i18n';

export interface MetaReward {
  rivets: number;
  xp: number;
  items: Array<{ id: ItemId; qty: number }>;
}

export interface MetaMissionState {
  kills: Record<string, number>;
  claimed: Record<string, number>;
  lastToast: { text: string; color: string; ttl: number } | null;
}

/**
 * Automatically enumerates every enemy in ENEMY_ARCHETYPES so any current
 * or future monster joins the procedural meta mission list automatically.
 */
export function getMetaEnemyKinds(): EnemyKind[] {
  return (Object.keys(ENEMY_ARCHETYPES) as EnemyKind[]).filter((k) => !ENEMY_ARCHETYPES[k].isMunition);
}

/** Power-of-10 infinite kill milestones: 10 -> 100 -> 1,000 -> 10,000 -> ... */
export function getMetaTarget(claimedTier: number): number {
  return Math.pow(10, Math.max(0, Math.floor(claimedTier)) + 1);
}

export function getMetaReward(kind: EnemyKind, claimedTier: number): MetaReward {
  const safeTier = Math.max(0, Math.floor(claimedTier));
  const tier: EnemyTier = getEnemyTier(kind);
  const tierMult = tier === 'mega_boss' ? 6 : tier === 'boss' ? 3.5 : 1;
  const stepMult = Math.round(Math.pow(2.6, safeTier));
  const rivets = Math.round(45 * tierMult * stepMult);
  const xp = Math.round(90 * tierMult * stepMult);

  let items: Array<{ id: ItemId; qty: number }>;
  if (tier === 'mega_boss') {
    items = [
      { id: 'carbon_fiber', qty: 2 + safeTier * 2 },
      { id: 'crystal_core', qty: 3 + safeTier * 2 },
      { id: 'ore_gold', qty: 2 + safeTier },
      ...(safeTier >= 1 ? [{ id: 'ore_diamond' as ItemId, qty: 1 + safeTier }] : [])
    ];
  } else if (tier === 'boss') {
    items = [
      { id: 'reinforced_metal', qty: 2 + safeTier * 2 },
      { id: 'crystal_core', qty: 1 + safeTier },
      { id: 'welding_kit', qty: 1 + safeTier },
      ...(safeTier >= 1 ? [{ id: 'ore_silver' as ItemId, qty: 2 + safeTier }] : [])
    ];
  } else if (safeTier === 0) {
    items = [
      { id: 'welding_kit', qty: 1 },
      { id: 'ore_bronze', qty: 2 }
    ];
  } else {
    items = [
      { id: 'reinforced_metal', qty: safeTier + 1 },
      { id: 'welding_kit', qty: safeTier + 1 },
      ...(safeTier >= 2 ? [{ id: 'crystal_core' as ItemId, qty: safeTier }] : [])
    ];
  }
  return { rivets, xp, items };
}

export function createMetaState(
  kills?: Record<string, number>,
  claimed?: Record<string, number>
): MetaMissionState {
  return {
    kills: kills ? { ...kills } : {},
    claimed: claimed ? { ...claimed } : {},
    lastToast: null
  };
}

export function recordMetaKill(meta: MetaMissionState, kind: EnemyKind): boolean {
  const next = (meta.kills[kind] ?? 0) + 1;
  meta.kills[kind] = next;
  const target = getMetaTarget(meta.claimed[kind] ?? 0);
  if (next === target) {
    const arch = ENEMY_ARCHETYPES[kind];
    if (arch) {
      meta.lastToast = {
        text: t('meta.toast_ready', { name: t(arch.nameKey), n: target.toLocaleString() }),
        color: '#ffd866',
        ttl: 3.2
      };
    }
    return true;
  }
  return false;
}

export function isMetaClaimable(meta: MetaMissionState, kind: EnemyKind): boolean {
  return (meta.kills[kind] ?? 0) >= getMetaTarget(meta.claimed[kind] ?? 0);
}

export function countClaimableMeta(meta: MetaMissionState): number {
  let count = 0;
  for (const kind of getMetaEnemyKinds()) {
    if (isMetaClaimable(meta, kind)) count++;
  }
  return count;
}

export function claimMetaMilestone(meta: MetaMissionState, kind: EnemyKind): MetaReward | null {
  if (!isMetaClaimable(meta, kind)) return null;
  const tier = meta.claimed[kind] ?? 0;
  const reward = getMetaReward(kind, tier);
  meta.claimed[kind] = tier + 1;
  return reward;
}
