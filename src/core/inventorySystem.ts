import { t } from '../i18n';
import {
  AMMO_CRAFT_RECIPES,
  AMMO_DAMAGE_MULT,
  AMMO_ORDER,
  ITEMS,
  type AmmoId,
  type InventoryState,
  type ItemId,
  type OreId
} from '../data/items';
import {
  getModuleDurability,
  getModuleMaxDurability,
  getModuleState,
  SLOT_ORDER,
  type AircraftBuild,
  type SlotId
} from '../data/modules';
import type { PlayerState } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';

export const WELD_FLIGHT_COOLDOWN = 3.0;

/**
 * Consumes 1 front-weapon round. Auto-switches if current type hits 0;
 * returns ok:false (Option A: front gun stops) only when all 4 tiers are empty.
 */
export function consumeFrontAmmo(inv: InventoryState): { ok: boolean; dmgMult: number; ammoId: AmmoId; switched: boolean } {
  const cur = inv.equippedAmmo;
  if (inv.items[cur] > 0) {
    inv.items[cur] -= 1;
    return { ok: true, dmgMult: AMMO_DAMAGE_MULT[cur], ammoId: cur, switched: false };
  }
  for (const id of AMMO_ORDER) {
    if (inv.items[id] > 0) {
      inv.equippedAmmo = id;
      inv.items[id] -= 1;
      return { ok: true, dmgMult: AMMO_DAMAGE_MULT[id], ammoId: id, switched: true };
    }
  }
  return { ok: false, dmgMult: 0, ammoId: cur, switched: false };
}

export function cycleEquippedAmmo(inv: InventoryState): AmmoId {
  const idx = AMMO_ORDER.indexOf(inv.equippedAmmo);
  for (let i = 1; i <= AMMO_ORDER.length; i++) {
    const next = AMMO_ORDER[(idx + i) % AMMO_ORDER.length];
    if (inv.items[next] > 0) {
      inv.equippedAmmo = next;
      return next;
    }
  }
  inv.equippedAmmo = AMMO_ORDER[(idx + 1) % AMMO_ORDER.length];
  return inv.equippedAmmo;
}

/** Uses 1 Welding Kit: +10% max HP & +5% durability on all equipped modules (3s cd in flight, 0s at Base). */
export function useWeldingKit(
  inv: InventoryState,
  player: PlayerState,
  build: AircraftBuild,
  isAtBase: boolean,
  cb?: SimCallbacks,
  freeUse = false
): { used: boolean; crossedRepair: boolean } {
  if (player.hp <= 0 || (!freeUse && inv.items.welding_kit <= 0)) return { used: false, crossedRepair: false };
  if (!isAtBase && inv.weldCooldown > 0) return { used: false, crossedRepair: false };

  if (!freeUse) inv.items.welding_kit -= 1;
  inv.weldCooldown = isAtBase ? 0 : WELD_FLIGHT_COOLDOWN;

  const healAmt = Math.max(1, Math.round(player.maxHp * 0.1));
  player.hp = Math.min(player.maxHp, player.hp + healAmt);

  let crossedRepair = false;
  for (const slot of SLOT_ORDER) {
    const id = build.slots[slot];
    if (id === 'none') continue;
    const key = `${slot}:${id}`;
    const st = getModuleState(build, slot, id);
    const maxD = getModuleMaxDurability(st.rarity);
    const curD = getModuleDurability(build, slot, id);
    const nextD = Math.min(maxD, curD + maxD * 0.05);
    if (curD <= 0 && nextD > 0) crossedRepair = true;
    build.states[key] = { ...st, durability: Number(nextD.toFixed(2)) };
  }

  cb?.spawnParticle('ring', player.x, player.y, 0, 0, 16, '#64e69a', 0.45, 74);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8 + Math.random() * 0.3;
    cb?.spawnParticle('spark', player.x, player.y, Math.cos(a) * 115, Math.sin(a) * 115, 2.8, '#ffe27a', 0.35);
  }
  cb?.emitEvent({ type: 'weld' });
  cb?.spawnFloat(player.x, player.y - 40, t('hud.weld_fx', { hp: healAmt }), '#7affb8');
  return { used: true, crossedRepair };
}

/** Wears a single module slot. Returns true if durability just hit 0 (broken). */
export function wearModuleSlot(build: AircraftBuild, slot: SlotId, amount: number): boolean {
  const id = build.slots[slot];
  if (!id || id === 'none' || amount <= 0) return false;
  const key = `${slot}:${id}`;
  const st = getModuleState(build, slot, id);
  const curD = getModuleDurability(build, slot, id);
  if (curD <= 0) return false;
  const nextD = Math.max(0, curD - amount);
  build.states[key] = { ...st, durability: Number(nextD.toFixed(2)) };
  return nextD <= 0;
}

export function wearModulesOnHit(build: AircraftBuild, dmgFraction: number): boolean {
  const amt = Math.max(0.35, Math.min(2.4, dmgFraction * 8));
  let brokeAny = false;
  for (const slot of ['hull', 'cabin', 'lift', 'rear'] as const) {
    if (wearModuleSlot(build, slot, slot === 'hull' ? amt : amt * 0.55)) brokeAny = true;
  }
  return brokeAny;
}

export function getTotalRepairCost(build: AircraftBuild): { missing: number; cost: number } {
  let missing = 0;
  for (const slot of SLOT_ORDER) {
    for (const key of Object.keys(build.states)) {
      if (!key.startsWith(`${slot}:`)) continue;
      const id = key.slice(slot.length + 1);
      if (id === 'none') continue;
      const st = build.states[key];
      const maxD = getModuleMaxDurability(st.rarity);
      const curD = getModuleDurability(build, slot, id);
      if (curD < maxD) missing += maxD - curD;
    }
  }
  const rounded = Math.ceil(missing);
  return { missing: rounded, cost: rounded > 0 ? Math.max(4, Math.ceil(rounded / 22)) : 0 };
}

export function repairAllModules(build: AircraftBuild): void {
  for (const key of Object.keys(build.states)) {
    const st = build.states[key];
    build.states[key] = { ...st, durability: getModuleMaxDurability(st.rarity) };
  }
}

export function craftAmmo(inv: InventoryState, oreId: OreId, batches = 1): number {
  const recipe = AMMO_CRAFT_RECIPES.find((r) => r.ore === oreId);
  if (!recipe) return 0;
  const avail = inv.items[oreId] ?? 0;
  const qty = Math.max(0, Math.min(Math.floor(batches), avail));
  if (qty <= 0) return 0;
  inv.items[oreId] -= qty;
  const made = qty * recipe.yieldCount;
  inv.items[recipe.ammo] = (inv.items[recipe.ammo] ?? 0) + made;
  return made;
}

/**
 * Low-rate loot tables:
 * - common: Rivets only (no items)
 * - boss: bronze/silver ores, reinforced metal, welding kit
 * - mega_boss: boss drops + gold ore, carbon fiber, crystal core, rare raw diamond
 */
export function rollEnemyLootDrops(
  tier: 'common' | 'boss' | 'mega_boss',
  inv: InventoryState,
  x: number,
  y: number,
  cb?: SimCallbacks
): ItemId[] {
  if (tier === 'common') return [];
  const table: Array<[ItemId, number]> = tier === 'boss'
    ? [
        ['ore_bronze', 0.28],
        ['ore_silver', 0.1],
        ['reinforced_metal', 0.12],
        ['welding_kit', 0.15]
      ]
    : [
        ['ore_bronze', 0.42],
        ['ore_silver', 0.16],
        ['reinforced_metal', 0.18],
        ['welding_kit', 0.2],
        ['ore_gold', 0.14],
        ['carbon_fiber', 0.1],
        ['crystal_core', 0.12],
        ['ore_diamond', 0.05]
      ];
  const got: ItemId[] = [];
  for (const [id, chance] of table) {
    if (Math.random() < chance) {
      inv.items[id] = (inv.items[id] ?? 0) + 1;
      got.push(id);
    }
  }
  if (got.length > 0 && cb) {
    const names = got.map((id) => t(ITEMS[id].nameKey)).join(', ');
    cb.spawnFloat(x, y - 38, t('hud.loot_drop', { list: names }), '#ffe066');
  }
  return got;
}

export function grantGmTestPack(inv: InventoryState): void {
  inv.items.ore_bronze += 10;
  inv.items.ore_silver += 8;
  inv.items.ore_gold += 6;
  inv.items.ore_diamond += 4;
  inv.items.crystal_core += 20;
  inv.items.reinforced_metal += 10;
  inv.items.carbon_fiber += 8;
  inv.items.welding_kit += 6;
  inv.items.ammo_bronze += 200;
}

export function damageAllEquippedDurability(build: AircraftBuild, ratio = 0.5): void {
  for (const slot of SLOT_ORDER) {
    const id = build.slots[slot];
    if (!id || id === 'none') continue;
    const key = `${slot}:${id}`;
    const st = getModuleState(build, slot, id);
    const maxD = getModuleMaxDurability(st.rarity);
    build.states[key] = { ...st, durability: Math.max(0, Math.round(maxD * ratio)) };
  }
}
