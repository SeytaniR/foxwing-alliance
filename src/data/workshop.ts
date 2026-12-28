import { RARITY_ORDER, type RarityId } from './balance';
import { ITEMS } from './items';

/** Material required per level upgrade: Reinforced Metal (Common-Epic) or Carbon Fiber (Legendary-Mythic). */
export function getLevelMaterial(rarity: RarityId): 'reinforced_metal' | 'carbon_fiber' {
  return rarity === 'legendary' || rarity === 'mythic' ? 'carbon_fiber' : 'reinforced_metal';
}

export function getUpgradeLevelCost(level: number, rarity: RarityId): number {
  const safeLvl = Math.max(1, Math.floor(level));
  if (rarity === 'legendary' || rarity === 'mythic') {
    return Math.round(16 + (safeLvl - 1) * 6);
  }
  return Math.round(8 + (safeLvl - 1) * 4);
}

/** Crystal Cores required to promote a module to the next rarity tier (Rare:3, Epic:10, Legendary:25, Mythic:100). */
const PROMOTE_CRYSTALS: Record<RarityId, number | null> = {
  common: 3,
  rare: 10,
  epic: 25,
  legendary: 100,
  mythic: null
};

const PROMOTE_RIVETS: Record<RarityId, number | null> = {
  common: 25,
  rare: 60,
  epic: 140,
  legendary: 300,
  mythic: null
};

export function getNextRarity(rarity: RarityId): RarityId | null {
  const idx = RARITY_ORDER.indexOf(rarity);
  if (idx < 0 || idx >= RARITY_ORDER.length - 1) return null;
  return RARITY_ORDER[idx + 1];
}

export function getPromoteCrystalCost(rarity: RarityId): number | null {
  return PROMOTE_CRYSTALS[rarity] ?? null;
}

export function getPromoteRarityCost(rarity: RarityId): number | null {
  return PROMOTE_RIVETS[rarity] ?? null;
}

export type ShopItemId = 'ammo_bronze_pack' | 'welding_kit_pack' | 'overcharge';

export interface ShopItemDef {
  id: ShopItemId;
  icon: string;
  iconImg?: string;
  cost: number;
  nameKey: string;
  descKey: string;
}

export const SHOP_BRONZE_AMMO_QTY = 1000;

export const SHOP_ITEMS: readonly ShopItemDef[] = [
  {
    id: 'ammo_bronze_pack',
    icon: '',
    iconImg: ITEMS.ammo_bronze.icon,
    cost: 12,
    nameKey: 'shop.bronze_ammo_name',
    descKey: 'shop.bronze_ammo_desc'
  },
  {
    id: 'welding_kit_pack',
    icon: '',
    iconImg: ITEMS.welding_kit.icon,
    cost: 18,
    nameKey: 'shop.weld_kit_name',
    descKey: 'shop.weld_kit_desc'
  },
  {
    id: 'overcharge',
    icon: '⚡',
    cost: 15,
    nameKey: 'dock.shop_overcharge_name',
    descKey: 'dock.shop_overcharge_desc'
  }
];
