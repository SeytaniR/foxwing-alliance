import type { AircraftBuild } from '../data/modules';
import type { HeroId, HeroSpecies } from '../data/heroes';
import type { EnemyKind } from '../data/enemies';
import type { ItemId } from '../data/items';
import type { AiLevel, PilotAiRuntime } from '../data/pilotAiProfiles';

export type VeilMode = 'clan_vs_clan' | 'free_for_all' | 'global_boss';
export type VeilStage = 'idle' | 'entering' | 'warping' | 'countdown' | 'active' | 'phase_break' | 'ended';

export const VEIL_ARENA_RADIUS = 2150;
export const VEIL_MIN_STORM_RADIUS = 240;
export const GLOBAL_BOSS_DURATION = 180; // 3 minutes
export const GLOBAL_BOSS_HP_MULT = 300;
export const GLOBAL_BOSS_DMG_MULT = 0.22;
export const VEIL_MIN_PILOT_LEVEL = 6;

export const GLOBAL_BOSS_POOL: readonly EnemyKind[] = [
  'crab', 'centipede', 'leviathan', 'wasp_queen', 'hive_carrier', 'bee_queen', 'starfish', 'vault_airship'
];

export interface VeilFighter {
  id: number;
  heroId: HeroId;
  species: HeroSpecies;
  team: string; // species in clan_vs_clan, 'f_<id>' in free_for_all, 'alliance' in global_boss
  x: number;
  y: number;
  angle: number;
  speed: number;
  bank: number;
  hp: number;
  maxHp: number;
  radius: number;
  flash: number;
  fireCd: number;
  strafePhase: number;
  alive: boolean;
  kills: number;
  damageDealt: number;
  build: AircraftBuild;
  aiLevel: AiLevel;
  ai: PilotAiRuntime;
}

export interface VeilInvite {
  mode: VeilMode;
  allyHeroId: HeroId;
  bossKind?: EnemyKind;
  coordX: number;
  coordY: number;
}

export interface VeilRewardSummary {
  rivets: number;
  xp: number;
  items: Array<{ id: ItemId; qty: number }>;
  tags: string[]; // i18n keys explaining earned prize tiers
}

export interface VeilPilotRank {
  heroId: HeroId;
  species: HeroSpecies;
  name: string;
  damage: number;
  isPlayer: boolean;
  isLastHit: boolean;
}

export interface VeilClanRank {
  species: HeroSpecies;
  damage: number;
}

export interface VeilResult {
  mode: VeilMode;
  won: boolean;
  placement: number;
  totalEntrants: number;
  playerKills: number;
  playerDamage: number;
  winningClan?: HeroSpecies;
  championName?: string;
  bossKind?: EnemyKind;
  bossKilled?: boolean;
  lastHitName?: string;
  clanRankings?: VeilClanRank[];
  pilotRankings?: VeilPilotRank[];
  rewards: VeilRewardSummary;
}

export interface VeilState {
  active: boolean;
  stage: VeilStage;
  mode: VeilMode;
  phase: 1 | 2;
  stageTimer: number;
  matchTime: number;
  timeSinceKill: number;
  stormRadius: number;
  stormDelay: number;
  stormTick: number;
  arenaRadius: number;
  portalX: number;
  portalY: number;
  fighters: VeilFighter[];
  finalistClans: HeroSpecies[];
  // Player state snapshot inside The Veil
  savedX: number;
  savedY: number;
  savedAngle: number;
  savedHpFrac: number;
  playerAlive: boolean;
  playerReviveTimer: number;
  playerKills: number;
  playerDamage: number;
  spectateId: number;
  // Base return invite gating
  leftBase: boolean;
  inviteCooldown: number;
  pendingInvite: VeilInvite | null;
  inviteDismissedInModal: boolean;
  // Global Boss tracking
  bossKind: EnemyKind | null;
  bossId: number;
  bossMaxHp: number;
  lastHitName: string;
  lastHitHeroId: HeroId | null;
  lastHitIsPlayer: boolean;
  // End-of-match results
  result: VeilResult | null;
}

export function createVeilState(): VeilState {
  return {
    active: false, stage: 'idle', mode: 'clan_vs_clan', phase: 1,
    stageTimer: 0, matchTime: 0, timeSinceKill: 0,
    stormRadius: VEIL_ARENA_RADIUS, stormDelay: 14, stormTick: 0, arenaRadius: VEIL_ARENA_RADIUS,
    portalX: 0, portalY: 0, fighters: [], finalistClans: [],
    savedX: 0, savedY: 0, savedAngle: 0, savedHpFrac: 1,
    playerAlive: true, playerReviveTimer: 0, playerKills: 0, playerDamage: 0, spectateId: 0,
    leftBase: false, inviteCooldown: 8, pendingInvite: null, inviteDismissedInModal: false,
    bossKind: null, bossId: 0, bossMaxHp: 0, lastHitName: '', lastHitHeroId: null, lastHitIsPlayer: false,
    result: null
  };
}
