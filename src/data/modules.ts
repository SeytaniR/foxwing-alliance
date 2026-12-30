import { clamp } from '../core/math';
import { RarityId, RARITY_ORDER, moduleLevelMultiplier } from './balance';
import type { HeroDef } from './heroes';
import { DEFAULT_ULTIMATE_ID, ULTIMATE_MODULE_DEFS } from './ultimates';
import { computeTalentBonuses } from './pilotTree';
import { RARITY_MAX_DURABILITY } from './items';

export type SlotId = 'hull' | 'cabin' | 'lift' | 'prop' | 'front' | 'side' | 'rear' | 'ultimate';

export const SLOT_ORDER: readonly SlotId[] = ['hull', 'cabin', 'lift', 'prop', 'front', 'side', 'rear', 'ultimate'];

export interface ModuleState {
  level: number;
  rarity: RarityId;
  durability?: number;
}

export interface AircraftBuild {
  slots: Record<SlotId, string>;
  states: Record<string, ModuleState>; // key = `${slot}:${id}`
}

export interface ModuleDef {
  id: string;
  slot: SlotId;
  nameKey: string;
  tagKey: string;
  weight: number;
  maxHp?: number;
  speed?: number;
  boost?: number;
  minSpd?: number;
  turn?: number;
  fireRate?: number;
  dmgMult?: number;
  projSpeedMult?: number;
  poisonResist?: number;
  kbResist?: number;
  hitbox?: number;
  boostRegen?: number;
  boostDrain?: number;
  firepower?: number;
  maxShield?: number;
  shockOnHit?: boolean;
}

export const MODULES: Record<SlotId, readonly ModuleDef[]> = {
  hull: [
    { id: 'crimson',  slot: 'hull', nameKey: 'mod.hull.crimson',  tagKey: 'tag.hull.crimson',  weight: 1.0, maxHp: 90,  speed: 20,  turn: 0.40, kbResist: 0.0,  hitbox: 10.5, dmgMult: 1.0 },
    { id: 'ironclad', slot: 'hull', nameKey: 'mod.hull.ironclad', tagKey: 'tag.hull.ironclad', weight: 1.7, maxHp: 130, speed: -22, turn: -0.5, kbResist: 0.42, hitbox: 12.0, dmgMult: 1.0 },
    { id: 'stealth',  slot: 'hull', nameKey: 'mod.hull.stealth',  tagKey: 'tag.hull.stealth',  weight: 0.8, maxHp: 80,  speed: 28,  turn: 0.65, kbResist: 0.0,  hitbox: 8.2,  dmgMult: 1.0 },
    { id: 'royal',    slot: 'hull', nameKey: 'mod.hull.royal',    tagKey: 'tag.hull.royal',    weight: 1.8, maxHp: 150, speed: -18, turn: -0.4, kbResist: 0.30, hitbox: 12.5, dmgMult: 1.12 }
  ],
  cabin: [
    { id: 'ace',    slot: 'cabin', nameKey: 'mod.cabin.ace',    tagKey: 'tag.cabin.ace',    weight: 0.2,  maxHp: 0,  fireRate: 1.15, poisonResist: 0.0,  speed: 0,   boostRegen: 0.0,  projSpeedMult: 1.0 },
    { id: 'dome',   slot: 'cabin', nameKey: 'mod.cabin.dome',   tagKey: 'tag.cabin.dome',   weight: 0.5,  maxHp: 35, fireRate: 1.0,  poisonResist: 0.40, speed: 0,   boostRegen: 0.0,  projSpeedMult: 1.0 },
    { id: 'tesla',  slot: 'cabin', nameKey: 'mod.cabin.tesla',  tagKey: 'tag.cabin.tesla',  weight: 0.35, maxHp: 10, fireRate: 1.06, poisonResist: 0.15, speed: 4,   boostRegen: 0.08, projSpeedMult: 1.16, shockOnHit: true },
    { id: 'gunner', slot: 'cabin', nameKey: 'mod.cabin.gunner', tagKey: 'tag.cabin.gunner', weight: 0.45, maxHp: 15, fireRate: 1.24, poisonResist: 0.0,  speed: -10, boostRegen: 0.0,  projSpeedMult: 1.05 }
  ],
  lift: [
    { id: 'biplane', slot: 'lift', nameKey: 'mod.lift.biplane', tagKey: 'tag.lift.biplane', weight: 0.4,  speed: 4,   boost: 10,  minSpd: 90,  turn: 0.45 },
    { id: 'delta',   slot: 'lift', nameKey: 'mod.lift.delta',   tagKey: 'tag.lift.delta',   weight: 0.5,  speed: 42,  boost: 45,  minSpd: 135, turn: -0.45 },
    { id: 'swept',   slot: 'lift', nameKey: 'mod.lift.swept',   tagKey: 'tag.lift.swept',   weight: 0.45, speed: 24,  boost: 25,  minSpd: 112, turn: 1.15 },
    { id: 'rotors',  slot: 'lift', nameKey: 'mod.lift.rotors',  tagKey: 'tag.lift.rotors',  weight: 0.6,  speed: -26, boost: -20, minSpd: 32,  turn: 2.10 }
  ],
  prop: [
    { id: 'propeller', slot: 'prop', nameKey: 'mod.prop.propeller', tagKey: 'tag.prop.propeller', weight: 0.2,  speed: 0,  boost: 0,  boostRegen: 0.34, boostDrain: 0.30 },
    { id: 'rockets',   slot: 'prop', nameKey: 'mod.prop.rockets',   tagKey: 'tag.prop.rockets',   weight: 0.6,  speed: 30, boost: 75, boostRegen: 0.22, boostDrain: 0.40 },
    { id: 'turbine',   slot: 'prop', nameKey: 'mod.prop.turbine',   tagKey: 'tag.prop.turbine',   weight: 0.45, speed: 22, boost: 52, boostRegen: 0.28, boostDrain: 0.32 },
    { id: 'pulse',     slot: 'prop', nameKey: 'mod.prop.pulse',     tagKey: 'tag.prop.pulse',     weight: 0.5,  speed: 16, boost: 62, boostRegen: 0.36, boostDrain: 0.26 }
  ],
  front: [
    { id: 'mg',      slot: 'front', nameKey: 'mod.front.mg',      tagKey: 'tag.front.mg',      weight: 0.2,  firepower: 28 },
    { id: 'cannon',  slot: 'front', nameKey: 'mod.front.cannon',  tagKey: 'tag.front.cannon',  weight: 0.5,  firepower: 36 },
    { id: 'gatling', slot: 'front', nameKey: 'mod.front.gatling', tagKey: 'tag.front.gatling', weight: 0.55, firepower: 35 }
  ],
  side: [
    { id: 'none',      slot: 'side', nameKey: 'mod.side.none',      tagKey: 'tag.side.none',      weight: 0.0,  speed: 15,  firepower: 0 },
    { id: 'wing_guns', slot: 'side', nameKey: 'mod.side.wing_guns', tagKey: 'tag.side.wing_guns', weight: 0.4,  speed: -8,  firepower: 22 },
    { id: 'missiles',  slot: 'side', nameKey: 'mod.side.missiles',  tagKey: 'tag.side.missiles',  weight: 0.5,  speed: -10, firepower: 26 },
    { id: 'flamer',    slot: 'side', nameKey: 'mod.side.flamer',    tagKey: 'tag.side.flamer',    weight: 0.45, speed: -9,  firepower: 25 },
    { id: 'tesla',     slot: 'side', nameKey: 'mod.side.tesla',     tagKey: 'tag.side.tesla',     weight: 0.48, speed: -9,  firepower: 27 }
  ],
  rear: [
    { id: 'none',   slot: 'rear', nameKey: 'mod.rear.none',   tagKey: 'tag.rear.none',   weight: 0.0,  speed: 12,  turn: 0.35,  maxShield: 0,  firepower: 0 },
    { id: 'turret', slot: 'rear', nameKey: 'mod.rear.turret', tagKey: 'tag.rear.turret', weight: 0.5,  speed: -12, turn: -0.20, maxShield: 0,  firepower: 22 },
    { id: 'mines',  slot: 'rear', nameKey: 'mod.rear.mines',  tagKey: 'tag.rear.mines',  weight: 0.4,  speed: -8,  turn: -0.10, maxShield: 0,  firepower: 20 },
    { id: 'shield', slot: 'rear', nameKey: 'mod.rear.shield', tagKey: 'tag.rear.shield', weight: 0.45, speed: -6,  turn: 0.0,   maxShield: 35, firepower: 8 }
  ],
  ultimate: ULTIMATE_MODULE_DEFS
};

export interface HullSocket {
  hullSize: number; cabY: number; cabSize: number;
  wingY: number; sideX: number; frontY: number;
  propY: number; rearPropY: number; rearY: number;
  rotorScale: number; rotorX: number;
  rocketX: number; rocketY: number; pulseX: number; pulseY: number; turbineY: number;
}

export const HULL_SOCKETS: Record<string, HullSocket> = {
  crimson:  { hullSize: 112, cabY: -10,  cabSize: 47, wingY: -8, sideX: 40, frontY: -56, propY: -52, rearPropY: 24, rearY: 24, rotorScale: 176, rotorX: 64.3, rocketX: 20, rocketY: 56, pulseX: 22.7, pulseY: 54, turbineY: 58 },
  ironclad: { hullSize: 112, cabY: -7.5, cabSize: 48, wingY: -7, sideX: 44, frontY: -56, propY: -49, rearPropY: 26, rearY: 26, rotorScale: 176, rotorX: 64.3, rocketX: 20, rocketY: 60, pulseX: 22.7, pulseY: 56, turbineY: 60 },
  stealth:  { hullSize: 114, cabY: -7,   cabSize: 46, wingY: -6, sideX: 44, frontY: -55, propY: -50, rearPropY: 24, rearY: 24, rotorScale: 176, rotorX: 64.3, rocketX: 20, rocketY: 56, pulseX: 22.7, pulseY: 54, turbineY: 58 },
  royal:    { hullSize: 116, cabY: -6.5, cabSize: 49, wingY: -7, sideX: 50, frontY: -56, propY: -50, rearPropY: 28, rearY: 26, rotorScale: 186, rotorX: 68.0, rocketX: 21, rocketY: 60, pulseX: 23.0, pulseY: 56, turbineY: 60 }
};

export function createDefaultBuild(): AircraftBuild {
  const states: Record<string, ModuleState> = {};
  for (const slot of SLOT_ORDER) {
    for (const m of MODULES[slot]) {
      states[`${slot}:${m.id}`] = { level: 1, rarity: 'common' };
    }
  }
  return {
    slots: { hull: 'crimson', cabin: 'ace', lift: 'biplane', prop: 'propeller', front: 'mg', side: 'missiles', rear: 'shield', ultimate: DEFAULT_ULTIMATE_ID },
    states
  };
}

export function migrateAircraftBuild(build: AircraftBuild): AircraftBuild {
  const states: Record<string, ModuleState> = { ...(build.states ?? {}) };
  for (const slot of SLOT_ORDER) {
    for (const m of MODULES[slot]) {
      const k = `${slot}:${m.id}`;
      if (!states[k]) states[k] = { level: 1, rarity: 'common' };
    }
  }
  const oldFrontTesla = states['front:tesla'];
  if (oldFrontTesla) {
    const cur = states['side:tesla'];
    const oldRank = RARITY_ORDER.indexOf(oldFrontTesla.rarity);
    const curRank = RARITY_ORDER.indexOf(cur.rarity);
    if (oldFrontTesla.level > cur.level || (oldFrontTesla.level === cur.level && oldRank > curRank)) {
      states['side:tesla'] = { ...oldFrontTesla };
    }
    delete states['front:tesla'];
  }
  const slots: Record<SlotId, string> = { ...build.slots };
  if (slots.front === 'tesla') {
    slots.front = 'mg';
    slots.side = 'tesla';
  }
  for (const slot of SLOT_ORDER) {
    if (!MODULES[slot].some((m) => m.id === slots[slot])) slots[slot] = MODULES[slot][0].id;
  }
  return { slots, states };
}

export function getModuleMaxDurability(rarity: RarityId): number {
  return RARITY_MAX_DURABILITY[rarity] ?? 100;
}

export function getModuleDurability(build: AircraftBuild, slot: SlotId, id?: string): number {
  const st = getModuleState(build, slot, id);
  const maxD = getModuleMaxDurability(st.rarity);
  if (typeof st.durability !== 'number' || !Number.isFinite(st.durability)) return maxD;
  return clamp(st.durability, 0, maxD);
}

export function getModuleState(build: AircraftBuild, slot: SlotId, id?: string): ModuleState {
  const safeId = id ?? MODULES[slot][0].id;
  return build.states[`${slot}:${safeId}`] ?? { level: 1, rarity: 'common' };
}

export function findModule(slot: SlotId, id?: string): ModuleDef {
  return MODULES[slot].find((m) => m.id === id) ?? MODULES[slot][0];
}

export interface ComputedStats {
  maxHp: number; maxShield: number;
  cruiseSpeed: number; boostSpeed: number; minSpeed: number;
  turnRate: number; fireRateMult: number; dmgMult: number; projSpeedMult: number;
  hitboxRadius: number; poisonResist: number; kbResist: number; shockOnHit: boolean;
  boostDrain: number; boostRegen: number; totalWeight: number;
  dashCdMult: number; skillCdMult: number; xpMult: number;
  specialGainMult: number; hpRegenPerSec: number; shieldRegenMult: number;
  speedPct: number; maneuverPct: number; armorPct: number; firepowerPct: number;
}

export function computeAircraftStats(build: AircraftBuild, hero?: HeroDef, talents?: Record<string, number>): ComputedStats {
  const get = (slot: SlotId) => {
    const def = findModule(slot, build.slots[slot]);
    const st = getModuleState(build, slot, def.id);
    const broken = def.id !== 'none' && getModuleDurability(build, slot, def.id) <= 0;
    return { def, mult: moduleLevelMultiplier(st.level, st.rarity) * (broken ? 0.6 : 1) };
  };
  const h = get('hull'), c = get('cabin'), l = get('lift'), p = get('prop');
  const f = get('front'), s = get('side'), r = get('rear'), u = get('ultimate');
  const tb = computeTalentBonuses(talents);

  const maxHp = Math.round(((h.def.maxHp ?? 90) * h.mult) + ((c.def.maxHp ?? 0) * c.mult) + (hero?.bonusHp ?? 0) + tb.maxHpFlat);
  const maxShield = Math.round((r.def.maxShield ?? 0) * r.mult + tb.maxShieldFlat);
  const baseCruise = clamp(190 + (h.def.speed ?? 0) + (c.def.speed ?? 0) + (l.def.speed ?? 0) + (p.def.speed ?? 0) + (s.def.speed ?? 0) + (r.def.speed ?? 0) + (hero?.bonusSpeed ?? 0), 130, 325);
  const cruiseSpeed = Math.round(baseCruise * tb.cruiseSpeedMult);
  const boostSpeed = Math.round(clamp(370 + (l.def.boost ?? 0) + (p.def.boost ?? 0) + (h.def.speed ?? 0) * 0.5, 290, 520) * tb.boostSpeedMult);
  const turnRate = clamp(3.55 + (h.def.turn ?? 0) + (l.def.turn ?? 0) + (r.def.turn ?? 0), 2.3, 6.5) * tb.turnMult;
  const fireRateMult = ((c.def.fireRate ?? 1.0) + (hero?.bonusFireRate ?? 0)) + tb.fireRateAdd;
  const dmgMult = (h.def.dmgMult ?? 1.0) * (hero?.bonusDmg ?? 1.0) * (0.5 + 0.5 * f.mult) * tb.dmgMult;
  const totalWeight = h.def.weight + c.def.weight + l.def.weight + p.def.weight + f.def.weight + s.def.weight + r.def.weight + u.def.weight;
  const fpRaw = (((f.def.firepower ?? 0) * f.mult * fireRateMult) + ((s.def.firepower ?? 0) * s.mult) + ((r.def.firepower ?? 0) * r.mult) + ((u.def.firepower ?? 0) * 0.45 * u.mult)) * (h.def.dmgMult ?? 1) * tb.dmgMult;

  return {
    maxHp, maxShield, cruiseSpeed, boostSpeed, minSpeed: l.def.minSpd ?? 90,
    turnRate, fireRateMult, dmgMult, projSpeedMult: (c.def.projSpeedMult ?? 1) * tb.projSpeedMult,
    hitboxRadius: h.def.hitbox ?? 10.5,
    poisonResist: clamp((c.def.poisonResist ?? 0) + tb.poisonResistAdd, 0, 0.9),
    kbResist: clamp((h.def.kbResist ?? 0) + tb.kbResistAdd, 0, 0.9),
    shockOnHit: !!c.def.shockOnHit,
    boostDrain: (p.def.boostDrain ?? 0.3) * tb.boostDrainMult,
    boostRegen: ((p.def.boostRegen ?? 0.3) + (c.def.boostRegen ?? 0)) * tb.boostRegenMult,
    totalWeight,
    dashCdMult: tb.dashCdMult, skillCdMult: tb.skillCdMult, xpMult: tb.xpMult,
    specialGainMult: tb.specialGainMult, hpRegenPerSec: tb.hpRegenPerSec, shieldRegenMult: tb.shieldRegenMult,
    speedPct: clamp(Math.round(((cruiseSpeed - 125) / 195) * 100), 12, 100),
    maneuverPct: clamp(Math.round(((turnRate - 2.1) / 4.2) * 100), 12, 100),
    armorPct: clamp(Math.round(((maxHp + maxShield * 0.9 - 70) / 170) * 100), 15, 100),
    firepowerPct: clamp(Math.round((fpRaw / 120) * 100), 18, 100)
  };
}
