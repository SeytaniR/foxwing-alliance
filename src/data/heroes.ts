/**
 * Hero Pool for Foxwing Alliance (Rule 14) — 16 pilots across 4 species.
 * Names, roles, lore, catchphrases, and future unique skills are fully localized via i18n keys.
 */
export type HeroSpecies = 'fox' | 'wolf' | 'eagle' | 'owl';

export const HERO_SPECIES: readonly HeroSpecies[] = ['fox', 'wolf', 'eagle', 'owl'];

export type HeroId =
  | 'fox' | 'fox_2' | 'fox_3' | 'fox_4'
  | 'wolf' | 'wolf_2' | 'wolf_3' | 'wolf_4'
  | 'eagle' | 'eagle_2' | 'eagle_3' | 'eagle_4'
  | 'owl' | 'owl_2' | 'owl_3' | 'owl_4';

export interface HeroDef {
  id: HeroId;
  species: HeroSpecies;
  portrait: string;
  nameKey: string;
  roleKey: string;
  loreKey: string;
  quoteKey: string;
  skill1Key: string;
  skill2Key: string;
  accent: string;
  bonusHp: number;
  bonusSpeed: number;
  bonusFireRate: number;
  bonusDmg: number;
}

declare const __APP_VERSION__: string;

function mkHero(
  id: HeroId,
  species: HeroSpecies,
  accent: string,
  bonusHp: number,
  bonusSpeed: number,
  bonusFireRate: number,
  bonusDmg: number
): HeroDef {
  return {
    id,
    species,
    portrait: `assets/heroes/${id}.png?v=${__APP_VERSION__}`,
    nameKey: `hero.${id}.name`,
    roleKey: `hero.${id}.role`,
    loreKey: `hero.${id}.lore`,
    quoteKey: `hero.${id}.quote`,
    skill1Key: `hero.${id}.skill1`,
    skill2Key: `hero.${id}.skill2`,
    accent,
    bonusHp,
    bonusSpeed,
    bonusFireRate,
    bonusDmg
  };
}

export const HEROES: readonly HeroDef[] = [
  // Foxes (Raposas)
  mkHero('fox',   'fox', '#ff8a3d',  0, 18, 0.06, 1.00),
  mkHero('fox_2', 'fox', '#f25c3b',  4, 14, 0.08, 1.04),
  mkHero('fox_3', 'fox', '#c85a72',  2, 12, 0.10, 1.05),
  mkHero('fox_4', 'fox', '#5bc0eb',  0, 22, 0.05, 0.98),
  // Wolves (Lobos)
  mkHero('wolf',   'wolf', '#9db4cc', 28, -4, 0.00, 1.06),
  mkHero('wolf_2', 'wolf', '#8fd3f4', 34, -6, 0.02, 1.05),
  mkHero('wolf_3', 'wolf', '#d48c46', 20,  4, 0.04, 1.12),
  mkHero('wolf_4', 'wolf', '#e04848', 16,  8, 0.06, 1.10),
  // Eagles (Águias)
  mkHero('eagle',   'eagle', '#f5ca5a',  6,  6, 0.10, 1.10),
  mkHero('eagle_2', 'eagle', '#c88a36', 22,  0, 0.02, 1.16),
  mkHero('eagle_3', 'eagle', '#b8c8d8',  4, 16, 0.12, 1.04),
  mkHero('eagle_4', 'eagle', '#f0e4c8', 18,  4, 0.08, 1.08),
  // Owls (Corujas)
  mkHero('owl',   'owl', '#6edcff', 12, 2, 0.08, 1.04),
  mkHero('owl_2', 'owl', '#e8b84b', 24, 6, 0.06, 1.00),
  mkHero('owl_3', 'owl', '#68c98e', 10, 8, 0.06, 1.12),
  mkHero('owl_4', 'owl', '#d47452', 14, 0, 0.14, 1.06)
];

export function getHeroDef(id: string): HeroDef {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}

export function getHeroesBySpecies(species: HeroSpecies): HeroDef[] {
  return HEROES.filter((h) => h.species === species);
}
