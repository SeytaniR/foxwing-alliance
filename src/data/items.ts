import type { RarityId } from './balance';

declare const __APP_VERSION__: string;

export type OreId = 'ore_bronze' | 'ore_silver' | 'ore_gold' | 'ore_diamond';
export type AmmoId = 'ammo_bronze' | 'ammo_silver' | 'ammo_gold' | 'ammo_diamond';
export type MaterialId = 'crystal_core' | 'reinforced_metal' | 'carbon_fiber' | 'welding_kit';
export type ItemId = OreId | AmmoId | MaterialId;

export const ITEM_ORDER: readonly ItemId[] = [
  'ore_bronze', 'ore_silver', 'ore_gold', 'ore_diamond',
  'crystal_core', 'reinforced_metal', 'carbon_fiber', 'welding_kit',
  'ammo_bronze', 'ammo_silver', 'ammo_gold', 'ammo_diamond'
];

export const AMMO_ORDER: readonly AmmoId[] = [
  'ammo_bronze', 'ammo_silver', 'ammo_gold', 'ammo_diamond'
];

/** Front-weapon damage bonus per consumable ammo tier. */
export const AMMO_DAMAGE_MULT: Record<AmmoId, number> = {
  ammo_bronze: 1.0,
  ammo_silver: 1.18,
  ammo_gold: 1.4,
  ammo_diamond: 1.7
};

export interface AmmoRecipe {
  ore: OreId;
  ammo: AmmoId;
  yieldCount: number;
  bonusPct: number;
}

export const AMMO_CRAFT_RECIPES: readonly AmmoRecipe[] = [
  { ore: 'ore_bronze',  ammo: 'ammo_bronze',  yieldCount: 100, bonusPct: 0 },
  { ore: 'ore_silver',  ammo: 'ammo_silver',  yieldCount: 100, bonusPct: 18 },
  { ore: 'ore_gold',    ammo: 'ammo_gold',    yieldCount: 100, bonusPct: 40 },
  { ore: 'ore_diamond', ammo: 'ammo_diamond', yieldCount: 100, bonusPct: 70 }
];

/** Higher module rarity grants substantially greater durability pool. */
export const RARITY_MAX_DURABILITY: Record<RarityId, number> = {
  common: 100,
  rare: 150,
  epic: 220,
  legendary: 320,
  mythic: 450
};

export interface ItemDef {
  id: ItemId;
  category: 'ore' | 'material' | 'ammo';
  icon: string;
  nameKey: string;
  descKey: string;
  accent: string;
}

function mkItem(id: ItemId, category: ItemDef['category'], accent: string): ItemDef {
  return {
    id,
    category,
    icon: `assets/items/${id}.png?v=${__APP_VERSION__}`,
    nameKey: `item.${id}.name`,
    descKey: `item.${id}.desc`,
    accent
  };
}

export const ITEMS: Record<ItemId, ItemDef> = {
  ore_bronze:       mkItem('ore_bronze',       'ore',      '#c9824f'),
  ore_silver:       mkItem('ore_silver',       'ore',      '#b8c8d8'),
  ore_gold:         mkItem('ore_gold',         'ore',      '#f4c542'),
  ore_diamond:      mkItem('ore_diamond',      'ore',      '#7ceeff'),
  crystal_core:     mkItem('crystal_core',     'material', '#5ee8ff'),
  reinforced_metal: mkItem('reinforced_metal', 'material', '#9eb4c4'),
  carbon_fiber:     mkItem('carbon_fiber',     'material', '#7d8a96'),
  welding_kit:      mkItem('welding_kit',      'material', '#64e69a'),
  ammo_bronze:      mkItem('ammo_bronze',      'ammo',     '#c9824f'),
  ammo_silver:      mkItem('ammo_silver',      'ammo',     '#b8c8d8'),
  ammo_gold:        mkItem('ammo_gold',        'ammo',     '#f4c542'),
  ammo_diamond:     mkItem('ammo_diamond',     'ammo',     '#7ceeff')
};

export interface InventoryState {
  items: Record<ItemId, number>;
  equippedAmmo: AmmoId;
  weldCooldown: number;
}

export function createInitialInventory(saved?: Partial<InventoryState>): InventoryState {
  const base: Record<ItemId, number> = {
    ore_bronze: 0, ore_silver: 0, ore_gold: 0, ore_diamond: 0,
    crystal_core: 0, reinforced_metal: 0, carbon_fiber: 0, welding_kit: 2,
    ammo_bronze: 5000, ammo_silver: 0, ammo_gold: 0, ammo_diamond: 0
  };
  if (saved?.items) {
    for (const id of ITEM_ORDER) {
      const v = saved.items[id];
      if (typeof v === 'number' && Number.isFinite(v)) base[id] = Math.max(0, Math.floor(v));
    }
  }
  const eq = saved?.equippedAmmo && AMMO_ORDER.includes(saved.equippedAmmo) ? saved.equippedAmmo : 'ammo_bronze';
  return { items: base, equippedAmmo: eq, weldCooldown: 0 };
}
