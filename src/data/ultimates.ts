export type UltimateId =
  | 'bomber_armada' | 'atomic_nova' | 'phoenix_ascension' | 'flak_storm'
  | 'dreadnought_zeppelin' | 'meteor_comet' | 'repulsor_pulse' | 'zeus_tempest'
  | 'battleship_barrage' | 'aegis_fortress' | 'hellfire_carpet' | 'sky_hydra_salvo'
  | 'orbital_sunbeam' | 'chrono_hourglass' | 'torpedo_tsunami' | 'iron_minefield'
  | 'shatter_domes' | 'phantom_squadron' | 'dragon_inferno' | 'alliance_banner';

export interface UltimateDef {
  id: UltimateId;
  icon: string;
  nameKey: string;
  tagKey: string;
  descKey: string;
  weight: number;
  firepower: number;
}

declare const __APP_VERSION__: string;

function mkUlt(id: UltimateId, weight: number, firepower: number): UltimateDef {
  return {
    id,
    icon: `assets/ultimates/${id}.png?v=${__APP_VERSION__}`,
    nameKey: `ult.${id}.name`,
    tagKey: `ult.${id}.tag`,
    descKey: `ult.${id}.desc`,
    weight,
    firepower
  };
}

export const DEFAULT_ULTIMATE_ID: UltimateId = 'bomber_armada';

/**
 * 20 unique Ultimate Core modules coupled into the 8th aircraft slot (`ultimate`).
 */
export const ULTIMATES: readonly UltimateDef[] = [
  mkUlt('bomber_armada',        0.45, 22),
  mkUlt('atomic_nova',          0.55, 28),
  mkUlt('phoenix_ascension',    0.30, 18),
  mkUlt('flak_storm',           0.40, 20),
  mkUlt('dreadnought_zeppelin', 0.65, 24),
  mkUlt('meteor_comet',         0.35, 22),
  mkUlt('repulsor_pulse',       0.35, 16),
  mkUlt('zeus_tempest',         0.40, 25),
  mkUlt('battleship_barrage',   0.55, 26),
  mkUlt('aegis_fortress',       0.50, 10),
  mkUlt('hellfire_carpet',      0.45, 24),
  mkUlt('sky_hydra_salvo',      0.40, 25),
  mkUlt('orbital_sunbeam',      0.50, 28),
  mkUlt('chrono_hourglass',     0.25, 14),
  mkUlt('torpedo_tsunami',      0.48, 26),
  mkUlt('iron_minefield',       0.45, 20),
  mkUlt('shatter_domes',        0.50, 26),
  mkUlt('phantom_squadron',     0.32, 22),
  mkUlt('dragon_inferno',       0.42, 25),
  mkUlt('alliance_banner',      0.28, 20)
];

export const ULTIMATE_MODULE_DEFS = ULTIMATES.map((u) => ({
  id: u.id,
  slot: 'ultimate' as const,
  nameKey: u.nameKey,
  tagKey: u.tagKey,
  weight: u.weight,
  firepower: u.firepower
}));

export function getUltimateDef(id?: string): UltimateDef {
  return ULTIMATES.find((u) => u.id === id) ?? ULTIMATES[0];
}
