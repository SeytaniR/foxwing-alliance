import { clamp } from './math';
import { getHeroDef, HEROES, type HeroId, type HeroSpecies } from '../data/heroes';
import type { NpcPilot } from './encounterTypes';

export type RelationTier = 'hostile' | 'strained' | 'neutral' | 'trusted' | 'bonded';

/** Subtle, steady relationship shifts so bonds & rivalries evolve organically over time. */
export const REL_DELTA = {
  joinSameClan: 4,
  joinRival: 6,
  allyKillMilestone: 1,
  baseReturnBonus: 3,
  allyDowned: -3,
  dismissPeaceful: 1,
  rivalRefused: -5,
  threaten: -10,
  threatenClanEcho: -4,
  rivalKilled: -6,
  rivalKilledClanEcho: -2
} as const;

export const RELATION_META: Record<RelationTier, { labelKey: string; color: string; hex: number }> = {
  hostile:  { labelKey: 'rel.hostile',  color: '#ff5648', hex: 0xff5648 },
  strained: { labelKey: 'rel.strained', color: '#ff9a44', hex: 0xff9a44 },
  neutral:  { labelKey: 'rel.neutral',  color: '#a8c8e0', hex: 0xa8c8e0 },
  trusted:  { labelKey: 'rel.trusted',  color: '#58ffd2', hex: 0x58ffd2 },
  bonded:   { labelKey: 'rel.bonded',   color: '#ffd966', hex: 0xffd966 }
};

export function getDefaultRelation(playerHeroId: HeroId, targetHeroId: HeroId): number {
  return getHeroDef(playerHeroId).species === getHeroDef(targetHeroId).species ? 15 : -10;
}

export function getRelationScore(
  rels: Record<string, number> | undefined,
  playerHeroId: HeroId,
  targetHeroId: HeroId
): number {
  const raw = rels?.[targetHeroId];
  return clamp(typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : getDefaultRelation(playerHeroId, targetHeroId), -100, 100);
}

export function getRelationTier(score: number): RelationTier {
  if (score <= -45) return 'hostile';
  if (score <= -15) return 'strained';
  if (score < 25) return 'neutral';
  if (score < 60) return 'trusted';
  return 'bonded';
}

export function adjustRelation(
  rels: Record<string, number>,
  playerHeroId: HeroId,
  targetHeroId: HeroId,
  delta: number
): number {
  const next = clamp(getRelationScore(rels, playerHeroId, targetHeroId) + delta, -100, 100);
  rels[targetHeroId] = Math.round(next);
  return rels[targetHeroId];
}

export function adjustClanRipple(
  rels: Record<string, number>,
  playerHeroId: HeroId,
  species: HeroSpecies,
  excludeIds: string[],
  delta: number
): void {
  const excl = new Set(excludeIds);
  for (const h of HEROES) {
    if (h.species === species && h.id !== playerHeroId && !excl.has(h.id)) {
      adjustRelation(rels, playerHeroId, h.id, delta);
    }
  }
}

export function getAllianceAcceptChance(sameClan: boolean, score: number): number {
  if (score <= -45) return 0;
  if (sameClan) return score < -25 ? 0.6 : 1.0;
  if (score >= 60) return 0.95;
  if (score >= 25) return 0.76;
  if (score >= -14) return 0.42;
  return 0.22;
}

export interface SquadRelationBuffs {
  dmgMult: number;
  fireRateMult: number;
  speedMult: number;
  hpRegen: number;
  tier: 'none' | 'trusted' | 'bonded';
}

/** Computes team-wide combat buffs unlocked by trusted/bonded wingmen currently flying with you. */
export function computeSquadRelationBuffs(
  rels: Record<string, number> | undefined,
  playerHeroId: HeroId,
  allies: NpcPilot[]
): SquadRelationBuffs {
  let best = -100;
  for (let i = 0; i < allies.length; i++) {
    const s = getRelationScore(rels, playerHeroId, allies[i].heroId);
    if (s > best) best = s;
  }
  if (allies.length === 0 || best < 25) {
    return { dmgMult: 1, fireRateMult: 1, speedMult: 1, hpRegen: 0, tier: 'none' };
  }
  if (best >= 60) {
    return { dmgMult: 1.2, fireRateMult: 1.15, speedMult: 1.1, hpRegen: 3.0, tier: 'bonded' };
  }
  return { dmgMult: 1.1, fireRateMult: 1.1, speedMult: 1.04, hpRegen: 1.2, tier: 'trusted' };
}

/** GM QA helper to shift relationship scores across all pilots or rival clans only. */
export function shiftAllRelations(
  rels: Record<string, number>,
  playerHeroId: HeroId,
  delta: number,
  onlyRivals = false
): void {
  const playerSp = getHeroDef(playerHeroId).species;
  for (const h of HEROES) {
    if (h.id === playerHeroId) continue;
    if (onlyRivals && h.species === playerSp) continue;
    adjustRelation(rels, playerHeroId, h.id, delta);
  }
}
