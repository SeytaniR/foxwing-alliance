declare const __APP_VERSION__: string;

export type SfxId =
  | 'mg' | 'gatling' | 'cannon' | 'tesla' | 'missile' | 'flamer' | 'mine'
  | 'armor_hit' | 'boom_air' | 'boom_ground' | 'kamikaze' | 'bomb_drop'
  | 'aa_fire' | 'aa_flyby' | 'hit_hull' | 'hit_shield'
  | 'boss_roar' | 'boss_beam' | 'crunch' | 'hook' | 'venom' | 'hive_shield'
  | 'dash' | 'skill_buff' | 'skill_emp' | 'level_up'
  | 'thunder' | 'solar_beam' | 'weld' | 'forge' | 'ui_click';

const v = `?v=${__APP_VERSION__}`;
const sfx = (id: SfxId) => `assets/audio/sfx/${id}.mp3${v}`;

export const SFX_FILES: Record<SfxId, string> = {
  mg: sfx('mg'),
  gatling: sfx('gatling'),
  cannon: sfx('cannon'),
  tesla: sfx('tesla'),
  missile: sfx('missile'),
  flamer: sfx('flamer'),
  mine: sfx('mine'),
  armor_hit: sfx('armor_hit'),
  boom_air: sfx('boom_air'),
  boom_ground: sfx('boom_ground'),
  kamikaze: sfx('kamikaze'),
  bomb_drop: sfx('bomb_drop'),
  aa_fire: sfx('aa_fire'),
  aa_flyby: sfx('aa_flyby'),
  hit_hull: sfx('hit_hull'),
  hit_shield: sfx('hit_shield'),
  boss_roar: sfx('boss_roar'),
  boss_beam: sfx('boss_beam'),
  crunch: sfx('crunch'),
  hook: sfx('hook'),
  venom: sfx('venom'),
  hive_shield: sfx('hive_shield'),
  dash: sfx('dash'),
  skill_buff: sfx('skill_buff'),
  skill_emp: sfx('skill_emp'),
  level_up: sfx('level_up'),
  thunder: sfx('thunder'),
  solar_beam: sfx('solar_beam'),
  weld: sfx('weld'),
  forge: sfx('forge'),
  ui_click: sfx('ui_click')
};

export type BgmTrackId = 'menu' | 'flight' | 'boss';

/**
 * Drop your MP3 music tracks in `public/assets/audio/bgm/` and register them here
 * (e.g. `menu: \`assets/audio/bgm/menu.mp3${v}\``). Empty by default = zero 404s.
 */
export const BGM_FILES: Partial<Record<BgmTrackId, string>> = {};
