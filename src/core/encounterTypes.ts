import { createDefaultBuild, type AircraftBuild } from '../data/modules';
import type { HeroId, HeroSpecies } from '../data/heroes';
import type { AiLevel, PilotAiRuntime } from '../data/pilotAiProfiles';

export type NpcStance = 'neutral' | 'ally' | 'hostile';

export interface NpcPilot {
  id: number;
  groupId: number;
  heroId: HeroId;
  species: HeroSpecies;
  stance: NpcStance;
  dismissed: boolean;
  leftBase: boolean;
  build: AircraftBuild;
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
  patrolAngle: number;
  xpValue: number;
  rivetValue: number;
  formationSlot: number;
  missionTag?: 'raid' | 'sweep' | 'rebel' | 'airship_rebel' | 'airship_rival';
  isRebel?: boolean;
  customLabel?: string;
  aiLevel: AiLevel;
  ai: PilotAiRuntime;
}

export interface EncounterState {
  pilots: NpcPilot[];
  nextId: number;
  nextGroupId: number;
  spawnTimer: number;
  allyKillProgress: number;
}

export const MAX_SQUAD_SIZE = 4; // Player + up to 3 allies (4 pilots per clan)
export const INTERACT_RANGE = 640;

export const CLAN_META: Record<HeroSpecies, { nameKey: string; color: string; hex: number }> = {
  fox:   { nameKey: 'clan.fox',   color: '#ff944d', hex: 0xff944d },
  wolf:  { nameKey: 'clan.wolf',  color: '#88c4ff', hex: 0x88c4ff },
  eagle: { nameKey: 'clan.eagle', color: '#ffd858', hex: 0xffd858 },
  owl:   { nameKey: 'clan.owl',   color: '#6ce8ff', hex: 0x6ce8ff }
};

export function isSameClan(a: HeroSpecies, b: HeroSpecies): boolean {
  return a === b;
}

export function createEncounterState(): EncounterState {
  return { pilots: [], nextId: 1, nextGroupId: 1, spawnTimer: 18, allyKillProgress: 0 };
}

const NPC_LOADOUTS: Record<HeroId, Partial<AircraftBuild['slots']>> = {
  fox:     { hull: 'crimson',  cabin: 'ace',    lift: 'swept',   prop: 'rockets',   front: 'mg',      side: 'wing_guns', rear: 'none' },
  fox_2:   { hull: 'crimson',  cabin: 'gunner', lift: 'delta',   prop: 'rockets',   front: 'gatling', side: 'missiles',  rear: 'none' },
  fox_3:   { hull: 'stealth',  cabin: 'ace',    lift: 'swept',   prop: 'turbine',   front: 'mg',      side: 'flamer',    rear: 'turret' },
  fox_4:   { hull: 'stealth',  cabin: 'tesla',  lift: 'delta',   prop: 'pulse',     front: 'mg',      side: 'tesla',     rear: 'shield' },
  wolf:    { hull: 'ironclad', cabin: 'dome',   lift: 'biplane', prop: 'propeller', front: 'cannon',  side: 'wing_guns', rear: 'shield' },
  wolf_2:  { hull: 'royal',    cabin: 'dome',   lift: 'biplane', prop: 'turbine',   front: 'cannon',  side: 'missiles',  rear: 'turret' },
  wolf_3:  { hull: 'ironclad', cabin: 'gunner', lift: 'rotors',  prop: 'rockets',   front: 'gatling', side: 'flamer',    rear: 'mines' },
  wolf_4:  { hull: 'crimson',  cabin: 'gunner', lift: 'swept',   prop: 'rockets',   front: 'gatling', side: 'wing_guns', rear: 'mines' },
  eagle:   { hull: 'crimson',  cabin: 'ace',    lift: 'delta',   prop: 'turbine',   front: 'cannon',  side: 'missiles',  rear: 'none' },
  eagle_2: { hull: 'royal',    cabin: 'gunner', lift: 'biplane', prop: 'rockets',   front: 'cannon',  side: 'wing_guns', rear: 'shield' },
  eagle_3: { hull: 'stealth',  cabin: 'ace',    lift: 'delta',   prop: 'turbine',   front: 'gatling', side: 'none',      rear: 'none' },
  eagle_4: { hull: 'royal',    cabin: 'dome',   lift: 'swept',   prop: 'turbine',   front: 'mg',      side: 'missiles',  rear: 'turret' },
  owl:     { hull: 'stealth',  cabin: 'tesla',  lift: 'rotors',  prop: 'pulse',     front: 'mg',      side: 'tesla',     rear: 'shield' },
  owl_2:   { hull: 'ironclad', cabin: 'dome',   lift: 'rotors',  prop: 'propeller', front: 'mg',      side: 'none',      rear: 'turret' },
  owl_3:   { hull: 'stealth',  cabin: 'tesla',  lift: 'swept',   prop: 'pulse',     front: 'gatling', side: 'tesla',     rear: 'mines' },
  owl_4:   { hull: 'ironclad', cabin: 'gunner', lift: 'biplane', prop: 'pulse',     front: 'gatling', side: 'flamer',    rear: 'shield' }
};

/** Returns a deterministic themed modular aircraft build for any NPC pilot. */
export function buildNpcAircraftForHero(heroId: HeroId): AircraftBuild {
  const base = createDefaultBuild();
  const custom = NPC_LOADOUTS[heroId];
  if (custom) {
    Object.assign(base.slots, custom);
  }
  return base;
}
