import type { HeroId } from './heroes';

export type SkillTag =
  | 'mobility' | 'evasion' | 'maneuver' | 'tactical'
  | 'defense' | 'attack' | 'control' | 'buff'
  | 'stealth' | 'precision' | 'area' | 'support';

export interface PilotSkillDef {
  id: string;
  icon: string;
  nameKey: string;
  descKey: string;
  tagKey: string;
  cooldownSec: number;
}

declare const __APP_VERSION__: string;

function mkSkill(id: string, tag: SkillTag, cooldownSec: number): PilotSkillDef {
  return {
    id,
    icon: `assets/skills/${id}.png?v=${__APP_VERSION__}`,
    nameKey: `skill.${id}.name`,
    descKey: `skill.${id}.desc`,
    tagKey: `skill_tag.${tag}`,
    cooldownSec
  };
}

/**
 * 32 unique pilot skills (Hab 1 & Hab 2 per pilot, zero repeated icons).
 * Visual concepts & metadata are active; combat execution logic arrives in a future milestone.
 */
export const PILOT_SKILLS: Record<HeroId, readonly [PilotSkillDef, PilotSkillDef]> = {
  // Raposas (Foxes)
  fox:   [mkSkill('flash_roll', 'mobility', 7),       mkSkill('smoke_screen', 'evasion', 12)],
  fox_2: [mkSkill('ember_afterburner', 'mobility', 9), mkSkill('immelmann_loop', 'maneuver', 11)],
  fox_3: [mkSkill('flare_decoys', 'evasion', 10),     mkSkill('ambush_beacon', 'tactical', 15)],
  fox_4: [mkSkill('radar_lock', 'tactical', 10),      mkSkill('high_g_sweep', 'mobility', 8)],
  // Lobos (Wolves)
  wolf:   [mkSkill('iron_bulwark', 'defense', 12),    mkSkill('heavy_salvo', 'attack', 14)],
  wolf_2: [mkSkill('boreal_dome', 'defense', 16),     mkSkill('shockwave_nova', 'control', 13)],
  wolf_3: [mkSkill('armored_ram', 'attack', 11),      mkSkill('engine_overdrive', 'buff', 15)],
  wolf_4: [mkSkill('cloud_cloak', 'stealth', 14),     mkSkill('rocket_barrage', 'attack', 13)],
  // Águias (Eagles)
  eagle:   [mkSkill('eagle_focus', 'precision', 14),    mkSkill('armor_piercer', 'attack', 10)],
  eagle_2: [mkSkill('carpet_bomb', 'attack', 12),       mkSkill('napalm_drop', 'area', 16)],
  eagle_3: [mkSkill('supersonic_dive', 'mobility', 10), mkSkill('wing_strafe', 'attack', 11)],
  eagle_4: [mkSkill('wingman_call', 'tactical', 18),    mkSkill('command_aura', 'buff', 16)],
  // Corujas (Owls)
  owl:   [mkSkill('emp_pulse', 'control', 14),     mkSkill('cluster_munition', 'area', 15)],
  owl_2: [mkSkill('medkit_drop', 'support', 18),   mkSkill('cruise_torpedo', 'attack', 14)],
  owl_3: [mkSkill('surgical_shot', 'precision', 12), mkSkill('shrapnel_flak', 'area', 11)],
  owl_4: [mkSkill('rapid_retune', 'buff', 12),     mkSkill('auto_turret', 'tactical', 16)]
};

export function getHeroSkills(heroId: HeroId): readonly [PilotSkillDef, PilotSkillDef] {
  return PILOT_SKILLS[heroId] ?? PILOT_SKILLS.fox;
}
