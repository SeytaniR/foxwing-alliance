import { RARITY_ORDER, type RarityId } from './balance';

export type TalentId =
  | 'eagle_eye' | 'ace_goggles' | 'g_force_meter' | 'reflex_stick'
  | 'flight_logbook' | 'chrono_gears' | 'navigator_compass' | 'command_radio'
  | 'gunner_sight' | 'adrenaline_heart' | 'field_medkit' | 'survival_pack'
  | 'field_mechanic' | 'fuel_efficiency' | 'acrobatic_wings' | 'night_optics'
  | 'flak_vest' | 'tactical_recon' | 'valor_medal' | 'commander_wings';

export type TalentBranch = 'offense' | 'defense' | 'mobility' | 'tactics';

export const TALENT_TIER_STEP = 20;

declare const __APP_VERSION__: string;

export interface TalentNode {
  id: TalentId;
  branch: TalentBranch;
  icon: string;
  nameKey: string;
  descKey: string;
  bonusPerRank: number;
  unit: '%' | 'hp' | 'sh' | 'hps';
  capPct?: number;
}

function mkNode(
  id: TalentId,
  branch: TalentBranch,
  bonusPerRank: number,
  unit: TalentNode['unit'],
  capPct?: number
): TalentNode {
  return {
    id,
    branch,
    icon: `assets/talents/${id}.png?v=${__APP_VERSION__}`,
    nameKey: `tree.${id}`,
    descKey: `tree.${id}.desc`,
    bonusPerRank,
    unit,
    capPct
  };
}

/**
 * 20-node Pilot Upgrade Tree (Rule 14) matching sheet 1798372801979.jpg (4x5).
 * Borders change rarity color every 20 levels: Green -> Blue -> Purple -> Orange -> Red.
 */
export const PILOT_TREE: readonly TalentNode[] = [
  mkNode('eagle_eye',         'offense',  2.5, '%'),
  mkNode('ace_goggles',       'offense',  2.5, '%'),
  mkNode('g_force_meter',     'mobility', 1.8, '%'),
  mkNode('reflex_stick',      'mobility', 2.5, '%', 60),
  mkNode('flight_logbook',    'tactics',  6.0, '%'),
  mkNode('chrono_gears',      'tactics',  2.0, '%', 55),
  mkNode('navigator_compass', 'mobility', 1.5, '%'),
  mkNode('command_radio',     'tactics',  4.0, '%'),
  mkNode('gunner_sight',      'offense',  2.0, '%'),
  mkNode('adrenaline_heart',  'defense',  0.4, 'hps'),
  mkNode('field_medkit',      'defense',  4.0, 'hp'),
  mkNode('survival_pack',     'defense',  3.0, 'sh'),
  mkNode('field_mechanic',    'defense',  5.0, '%'),
  mkNode('fuel_efficiency',   'mobility', 4.0, '%'),
  mkNode('acrobatic_wings',   'mobility', 2.0, '%'),
  mkNode('night_optics',      'offense',  2.0, '%'),
  mkNode('flak_vest',         'defense',  8.0, 'hp'),
  mkNode('tactical_recon',    'tactics',  2.2, '%'),
  mkNode('valor_medal',       'defense',  6.0, 'sh'),
  mkNode('commander_wings',   'tactics',  1.5, '%')
];

export function getTalentTier(rank: number): RarityId {
  const idx = Math.min(RARITY_ORDER.length - 1, Math.floor(Math.max(0, rank) / TALENT_TIER_STEP));
  return RARITY_ORDER[idx];
}

export function getNextTierRank(rank: number): number | null {
  const idx = Math.floor(Math.max(0, rank) / TALENT_TIER_STEP);
  if (idx >= RARITY_ORDER.length - 1) return null;
  return (idx + 1) * TALENT_TIER_STEP;
}

export function getSpentTalentPoints(talents?: Record<string, number>): number {
  if (!talents) return 0;
  let total = 0;
  for (const n of PILOT_TREE) total += Math.max(0, Math.floor(talents[n.id] ?? 0));
  return total;
}

export function getAvailableTalentPoints(pilotLevel: number, talents?: Record<string, number>): number {
  return Math.max(0, Math.max(0, Math.floor(pilotLevel) - 1) - getSpentTalentPoints(talents));
}

export interface TalentBonuses {
  maxHpFlat: number;
  maxShieldFlat: number;
  dmgMult: number;
  fireRateAdd: number;
  projSpeedMult: number;
  cruiseSpeedMult: number;
  boostSpeedMult: number;
  turnMult: number;
  boostRegenMult: number;
  boostDrainMult: number;
  poisonResistAdd: number;
  kbResistAdd: number;
  dashCdMult: number;
  skillCdMult: number;
  xpMult: number;
  specialGainMult: number;
  hpRegenPerSec: number;
  shieldRegenMult: number;
}

export function computeTalentBonuses(talents?: Record<string, number>): TalentBonuses {
  const r = (id: TalentId) => Math.max(0, Math.floor(talents?.[id] ?? 0));
  return {
    maxHpFlat: r('flak_vest') * 8 + r('field_medkit') * 4 + r('commander_wings') * 4,
    maxShieldFlat: r('valor_medal') * 6 + r('survival_pack') * 3,
    dmgMult: 1 + r('eagle_eye') * 0.025 + r('night_optics') * 0.02 + r('tactical_recon') * 0.022 + r('commander_wings') * 0.015,
    fireRateAdd: r('gunner_sight') * 0.02,
    projSpeedMult: 1 + r('ace_goggles') * 0.025,
    cruiseSpeedMult: 1 + r('navigator_compass') * 0.015 + r('commander_wings') * 0.01,
    boostSpeedMult: 1 + r('acrobatic_wings') * 0.02,
    turnMult: 1 + r('g_force_meter') * 0.018,
    boostRegenMult: 1 + r('fuel_efficiency') * 0.04,
    boostDrainMult: 1 / (1 + r('fuel_efficiency') * 0.03),
    poisonResistAdd: Math.min(0.8, r('field_medkit') * 0.04),
    kbResistAdd: Math.min(0.8, r('survival_pack') * 0.04),
    dashCdMult: Math.max(0.4, 1 - r('reflex_stick') * 0.025),
    skillCdMult: Math.max(0.45, 1 - r('chrono_gears') * 0.02),
    xpMult: 1 + r('flight_logbook') * 0.06,
    specialGainMult: 1 + r('command_radio') * 0.04,
    hpRegenPerSec: r('adrenaline_heart') * 0.4,
    shieldRegenMult: 1 + r('field_mechanic') * 0.05
  };
}

export function formatTalentEffect(node: TalentNode, rank: number): string {
  const rk = Math.max(0, Math.floor(rank));
  const raw = rk * node.bonusPerRank;
  const val = node.capPct ? Math.min(node.capPct, raw) : raw;
  if (node.unit === 'hp') return `+${Math.round(val)} HP`;
  if (node.unit === 'sh') return `+${Math.round(val)} SHD`;
  if (node.unit === 'hps') return `+${val.toFixed(1)} HP/s`;
  const sign = node.id === 'reflex_stick' || node.id === 'chrono_gears' ? '-' : '+';
  return `${sign}${val.toFixed(val % 1 === 0 ? 0 : 1)}%${node.capPct && raw >= node.capPct ? ' (MAX)' : ''}`;
}
