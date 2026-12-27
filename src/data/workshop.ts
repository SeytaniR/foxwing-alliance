import { RARITY_ORDER, type RarityId } from './balance';

const RARITY_COST_MULT: Record<RarityId, number> = {
  common: 1,
  rare: 1.35,
  epic: 1.8,
  legendary: 2.4,
  mythic: 3.2
};

const PROMOTE_COSTS: Record<RarityId, number | null> = {
  common: 45,
  rare: 110,
  epic: 240,
  legendary: 500,
  mythic: null
};

export function getUpgradeLevelCost(level: number, rarity: RarityId): number {
  const safeLvl = Math.max(1, Math.floor(level));
  return Math.round((10 + (safeLvl - 1) * 8) * (RARITY_COST_MULT[rarity] ?? 1));
}

export function getNextRarity(rarity: RarityId): RarityId | null {
  const idx = RARITY_ORDER.indexOf(rarity);
  if (idx < 0 || idx >= RARITY_ORDER.length - 1) return null;
  return RARITY_ORDER[idx + 1];
}

export function getPromoteRarityCost(rarity: RarityId): number | null {
  return PROMOTE_COSTS[rarity] ?? null;
}

export type ShopItemId = 'overcharge' | 'xp_manual' | 'parts_crate';

export interface ShopItemDef {
  id: ShopItemId;
  icon: string;
  cost: number;
  nameKey: string;
  descKey: string;
}

export const SHOP_ITEMS: readonly ShopItemDef[] = [
  {
    id: 'overcharge',
    icon: '⚡',
    cost: 15,
    nameKey: 'dock.shop_overcharge_name',
    descKey: 'dock.shop_overcharge_desc'
  },
  {
    id: 'xp_manual',
    icon: '📘',
    cost: 30,
    nameKey: 'dock.shop_xp_name',
    descKey: 'dock.shop_xp_desc'
  },
  {
    id: 'parts_crate',
    icon: '🧰',
    cost: 25,
    nameKey: 'dock.shop_crate_name',
    descKey: 'dock.shop_crate_desc'
  }
];
