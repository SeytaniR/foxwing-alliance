import type { HeroId, HeroSpecies } from '../data/heroes';
import type { AircraftBuild } from '../data/modules';
import type { MiningTier } from '../data/miningStation';
import type { ItemId } from '../data/items';

export interface ParkedFighter {
  id: number;
  heroId: HeroId;
  build: AircraftBuild;
  padIndex: number;
  x: number;
  y: number;
  takeoffT: number; // 0 = parked, 0..1 = accelerating down runway, >=1 = launched into encounters
  launched: boolean;
}

export interface MiningStation {
  id: string;
  x: number;
  y: number;
  tier: MiningTier;
  clan: HeroSpecies;
  sameClan: boolean;
  dockRadius: number;
  state: 'idle' | 'active_sweep' | 'active_raid' | 'looted';
  drillAngle: number;
  parkedFighters: ParkedFighter[];
  cargoOffer: { qty: number; rewardRivets: number };
  sweepOffer: { targetCount: number; rewardRivets: number };
}

export type MiningMissionKind = 'transport' | 'sweep' | 'raid';

export interface ActiveMiningMission {
  kind: MiningMissionKind;
  stationId: string;
  stationX: number;
  stationY: number;
  tier: MiningTier;
  clan: HeroSpecies;
  areaRadius: number;
  cargoQty: number;
  rewardRivets: number;
  totalTargets: number;
  remainingTargets: number;
  ambushTimer: number;
  oobPromptOpen: boolean;
  oobGraceTimer: number;
}

export interface MiningLootSummary {
  rivets: number;
  items: Partial<Record<ItemId, number>>;
}

export interface MiningSystemState {
  station: MiningStation | null;
  mission: ActiveMiningMission | null;
  discoveryTimer: number;
  nextStationId: number;
  nextFighterId: number;
  oobPromptNeeded: boolean;
  lastToast: { text: string; color: string; ttl: number } | null;
  lastLootSummary: MiningLootSummary | null;
}

export function createMiningState(): MiningSystemState {
  return {
    station: null,
    mission: null,
    discoveryTimer: 48,
    nextStationId: 1,
    nextFighterId: 1,
    oobPromptNeeded: false,
    lastToast: null,
    lastLootSummary: null
  };
}
