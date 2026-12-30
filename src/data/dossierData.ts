import { ENEMY_ARCHETYPES, getEnemyTier, type EnemyKind } from './enemies';
import { HEROES, getHeroDef, type HeroId } from './heroes';
import { HAZARD_WEATHERS } from './weather';
import type { ItemId } from './items';
import type { AircraftBuild } from './modules';

declare const __APP_VERSION__: string;

export type DossierCategory = 'enemies' | 'bosses' | 'mega_bosses' | 'rivals' | 'hazards';
export type DossierPrestige = 1 | 2 | 3 | 4 | 5;

export type DossierVisual =
  | { kind: 'img'; src: string }
  | { kind: 'atlas'; key: string; overlayKey?: string }
  | { kind: 'rebel_plane' };

export interface DossierReward {
  rivets: number;
  xp: number;
  items: Array<{ id: ItemId; qty: number }>;
}

export interface DossierEntry {
  id: string;
  category: DossierCategory;
  prestige: DossierPrestige;
  nameKey: string;
  descKey: string;
  tipKey: string;
  fallbackKind?: 'enemy' | 'rival' | 'hazard';
  visual: DossierVisual;
  reward: DossierReward;
  enemyKind?: EnemyKind;
  heroId?: HeroId;
}

export const PRESTIGE_META: Record<DossierPrestige, { labelKey: string; color: string }> = {
  1: { labelKey: 'dossier.prestige_1', color: '#6fd89c' },
  2: { labelKey: 'dossier.prestige_2', color: '#62b8ff' },
  3: { labelKey: 'dossier.prestige_3', color: '#c486ff' },
  4: { labelKey: 'dossier.prestige_4', color: '#ffb54c' },
  5: { labelKey: 'dossier.prestige_5', color: '#ff5c6c' }
};

export function getDossierReward(prestige: DossierPrestige): DossierReward {
  switch (prestige) {
    case 5: return { rivets: 320, xp: 560, items: [{ id: 'carbon_fiber', qty: 2 }, { id: 'crystal_core', qty: 3 }] };
    case 4: return { rivets: 180, xp: 320, items: [{ id: 'reinforced_metal', qty: 2 }, { id: 'crystal_core', qty: 2 }] };
    case 3: return { rivets: 110, xp: 180, items: [{ id: 'reinforced_metal', qty: 1 }, { id: 'crystal_core', qty: 1 }] };
    case 2: return { rivets: 65, xp: 110, items: [{ id: 'reinforced_metal', qty: 1 }] };
    default: return { rivets: 35, xp: 60, items: [{ id: 'welding_kit', qty: 1 }] };
  }
}

export const REBEL_DOSSIER_BUILD: AircraftBuild = {
  slots: { hull: 'ironclad', cabin: 'gunner', lift: 'swept', prop: 'rockets', front: 'gatling', side: 'wing_guns', rear: 'none', ultimate: 'overdrive' },
  states: {}
};

function ver(path: string): string {
  return `${path}?v=${__APP_VERSION__}`;
}

export function getEnemyVisual(kind: EnemyKind): DossierVisual {
  switch (kind) {
    case 'aa_turret': return { kind: 'atlas', key: 'aa_base', overlayKey: 'aa_turret' };
    case 'kamikaze': return { kind: 'atlas', key: 'kamikaze_0' };
    case 'crab': return { kind: 'atlas', key: 'crab_hull_0', overlayKey: 'crab_turret' };
    case 'centipede': return { kind: 'atlas', key: 'centipede_head' };
    case 'leviathan': return { kind: 'img', src: ver('assets/bosses/leviathan.png') };
    case 'wasp_queen': return { kind: 'img', src: ver('assets/bosses/wasp_queen.png') };
    case 'colossus': return { kind: 'img', src: ver('assets/bosses/colossus.png') };
    case 'hive_carrier': return { kind: 'img', src: ver('assets/bosses/hive_carrier.png') };
    case 'bee_worker': return { kind: 'img', src: ver('assets/bosses/bee_worker.png') };
    case 'bee_queen': return { kind: 'img', src: ver('assets/bosses/bee_queen.png') };
    case 'starfish': return { kind: 'img', src: ver('assets/bosses/starfish.png') };
    case 'vault_airship': return { kind: 'img', src: ver('assets/bosses/airship_p1.png') };
    case 'airship_missile': return { kind: 'img', src: ver('assets/bosses/airship_missile.png') };
    case 'mining_drone': return { kind: 'img', src: ver('assets/mining/scout_drone.png') };
    case 'mining_crane': return { kind: 'img', src: ver('assets/mining/drill_core.png') };
    case 'mining_mothership': return { kind: 'img', src: ver('assets/mining/mothership.png') };
    default: return { kind: 'img', src: ver(`assets/bosses/${kind}.png`) };
  }
}

interface HazardDef {
  id: string;
  prestige: DossierPrestige;
  nameKey: string;
  descKey: string;
  tipKey: string;
  visual: DossierVisual;
  weatherKind?: string;
}

const HAZARD_DOSSIER_DEFS: readonly HazardDef[] = [
  {
    id: 'hazard:rad_barrel', prestige: 1,
    nameKey: 'dossier.hazard.rad_barrel.name', descKey: 'dossier.hazard.rad_barrel.desc', tipKey: 'dossier.hazard.rad_barrel.tip',
    visual: { kind: 'atlas', key: 'rad_barrel' }, weatherKind: 'radioactive'
  },
  {
    id: 'hazard:rad_crystal', prestige: 2,
    nameKey: 'dossier.hazard.rad_crystal.name', descKey: 'dossier.hazard.rad_crystal.desc', tipKey: 'dossier.hazard.rad_crystal.tip',
    visual: { kind: 'atlas', key: 'rad_crystal' }, weatherKind: 'radioactive'
  },
  {
    id: 'hazard:rad_mine', prestige: 2,
    nameKey: 'dossier.hazard.rad_mine.name', descKey: 'dossier.hazard.rad_mine.desc', tipKey: 'dossier.hazard.rad_mine.tip',
    visual: { kind: 'atlas', key: 'rad_mine' }, weatherKind: 'radioactive'
  },
  {
    id: 'hazard:lightning', prestige: 2,
    nameKey: 'dossier.hazard.lightning.name', descKey: 'dossier.hazard.lightning.desc', tipKey: 'dossier.hazard.lightning.tip',
    visual: { kind: 'img', src: ver('assets/dossier/hazard_lightning.png') }, weatherKind: 'lightning'
  },
  {
    id: 'hazard:solar_beam', prestige: 3,
    nameKey: 'dossier.hazard.solar_beam.name', descKey: 'dossier.hazard.solar_beam.desc', tipKey: 'dossier.hazard.solar_beam.tip',
    visual: { kind: 'img', src: ver('assets/dossier/hazard_solar_beam.png') }, weatherKind: 'solar'
  },
  {
    id: 'hazard:veil_acid', prestige: 3,
    nameKey: 'dossier.hazard.veil_acid.name', descKey: 'dossier.hazard.veil_acid.desc', tipKey: 'dossier.hazard.veil_acid.tip',
    visual: { kind: 'img', src: ver('assets/dossier/hazard_veil_acid.png') }
  },
  {
    id: 'hazard:mortar', prestige: 2,
    nameKey: 'dossier.hazard.mortar.name', descKey: 'dossier.hazard.mortar.desc', tipKey: 'dossier.hazard.mortar.tip',
    visual: { kind: 'img', src: ver('assets/dossier/hazard_mortar.png') }
  },
  {
    id: 'hazard:toxic_cloud', prestige: 2,
    nameKey: 'dossier.hazard.toxic_cloud.name', descKey: 'dossier.hazard.toxic_cloud.desc', tipKey: 'dossier.hazard.toxic_cloud.tip',
    visual: { kind: 'img', src: ver('assets/dossier/hazard_toxic_cloud.png') }
  },
  {
    id: 'hazard:honey_trap', prestige: 2,
    nameKey: 'dossier.hazard.honey_trap.name', descKey: 'dossier.hazard.honey_trap.desc', tipKey: 'dossier.hazard.honey_trap.tip',
    visual: { kind: 'img', src: ver('assets/dossier/hazard_honey_trap.png') }
  }
];

/**
 * Automatically builds the complete Threat Dossier catalog directly from live registries:
 * ENEMY_ARCHETYPES (normal, boss, mega boss, munitions), Rebels, rival HEROES,
 * and environmental/combat hazards (+ any future HAZARD_WEATHERS).
 */
export function getDossierEntries(playerHeroId: HeroId): DossierEntry[] {
  const out: DossierEntry[] = [];
  const pSpecies = getHeroDef(playerHeroId).species;

  // 1. All Enemy Archetypes (auto-synced with future enemies!)
  for (const arch of Object.values(ENEMY_ARCHETYPES)) {
    let category: DossierCategory;
    let prestige: DossierPrestige;
    if (arch.isMunition) {
      category = 'hazards'; prestige = 2;
    } else {
      const tier = getEnemyTier(arch.kind);
      if (tier === 'mega_boss') { category = 'mega_bosses'; prestige = 5; }
      else if (tier === 'boss') { category = 'bosses'; prestige = 4; }
      else { category = 'enemies'; prestige = 1; }
    }
    out.push({
      id: `enemy:${arch.kind}`,
      category,
      prestige,
      nameKey: arch.nameKey,
      descKey: `dossier.enemy.${arch.kind}.desc`,
      tipKey: `dossier.enemy.${arch.kind}.tip`,
      fallbackKind: arch.isMunition ? 'hazard' : 'enemy',
      visual: getEnemyVisual(arch.kind),
      reward: getDossierReward(prestige),
      enemyKind: arch.kind
    });
  }

  // 2. Rebel pilots
  out.push({
    id: 'unit:rebel_scout',
    category: 'enemies',
    prestige: 2,
    nameKey: 'dossier.unit.rebel_scout.name',
    descKey: 'dossier.unit.rebel_scout.desc',
    tipKey: 'dossier.unit.rebel_scout.tip',
    fallbackKind: 'enemy',
    visual: { kind: 'rebel_plane' },
    reward: getDossierReward(2)
  });

  // 3. All rival clan pilots (auto-synced with HEROES)
  for (const h of HEROES) {
    if (h.species === pSpecies) continue;
    out.push({
      id: `rival:${h.id}`,
      category: 'rivals',
      prestige: 3,
      nameKey: h.nameKey,
      descKey: h.loreKey,
      tipKey: 'dossier.rival.tip',
      fallbackKind: 'rival',
      visual: { kind: 'img', src: h.portrait },
      reward: getDossierReward(3),
      heroId: h.id
    });
  }

  // 4. All combat, weather & Veil hazards
  const coveredWeathers = new Set<string>();
  for (const hd of HAZARD_DOSSIER_DEFS) {
    if (hd.weatherKind) coveredWeathers.add(hd.weatherKind);
    out.push({
      id: hd.id,
      category: 'hazards',
      prestige: hd.prestige,
      nameKey: hd.nameKey,
      descKey: hd.descKey,
      tipKey: hd.tipKey,
      fallbackKind: 'hazard',
      visual: hd.visual,
      reward: getDossierReward(hd.prestige)
    });
  }
  for (const w of HAZARD_WEATHERS) {
    if (!coveredWeathers.has(w)) {
      out.push({
        id: `hazard:weather_${w}`,
        category: 'hazards',
        prestige: 2,
        nameKey: `weather.${w}`,
        descKey: `dossier.weather.${w}.desc`,
        tipKey: `dossier.weather.${w}.tip`,
        fallbackKind: 'hazard',
        visual: { kind: 'img', src: ver('assets/dossier/dossier_emblem.png') },
        reward: getDossierReward(2)
      });
    }
  }
  return out;
}
