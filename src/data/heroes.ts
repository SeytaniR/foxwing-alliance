/**
 * Hero Pool for Foxwing Alliance (Rule 14).
 * Names, roles, lore, spoken quotes, and future unique skills are fully localized via i18n keys.
 */
export type HeroId = 'fox' | 'wolf' | 'eagle' | 'owl';

export interface HeroDef {
  id: HeroId;
  portrait: string;
  nameKey: string;
  roleKey: string;
  loreKey: string;
  quoteKey: string;
  skill1Key: string;
  skill2Key: string;
  accent: string;
  voicePitch: number;
  voiceRate: number;
  voiceGender: 'female' | 'male';
  bonusHp: number;
  bonusSpeed: number;
  bonusFireRate: number;
  bonusDmg: number;
}

export const HEROES: readonly HeroDef[] = [
  {
    id: 'fox',
    portrait: 'assets/heroes/fox.png',
    nameKey: 'hero.fox.name',
    roleKey: 'hero.fox.role',
    loreKey: 'hero.fox.lore',
    quoteKey: 'hero.fox.quote',
    skill1Key: 'hero.fox.skill1',
    skill2Key: 'hero.fox.skill2',
    accent: '#ff8a3d',
    voicePitch: 1.16,
    voiceRate: 1.06,
    voiceGender: 'female',
    bonusHp: 0,
    bonusSpeed: 18,
    bonusFireRate: 0.06,
    bonusDmg: 1.0
  },
  {
    id: 'wolf',
    portrait: 'assets/heroes/wolf.png',
    nameKey: 'hero.wolf.name',
    roleKey: 'hero.wolf.role',
    loreKey: 'hero.wolf.lore',
    quoteKey: 'hero.wolf.quote',
    skill1Key: 'hero.wolf.skill1',
    skill2Key: 'hero.wolf.skill2',
    accent: '#9db4cc',
    voicePitch: 0.78,
    voiceRate: 0.94,
    voiceGender: 'male',
    bonusHp: 28,
    bonusSpeed: -4,
    bonusFireRate: 0.0,
    bonusDmg: 1.06
  },
  {
    id: 'eagle',
    portrait: 'assets/heroes/eagle.png',
    nameKey: 'hero.eagle.name',
    roleKey: 'hero.eagle.role',
    loreKey: 'hero.eagle.lore',
    quoteKey: 'hero.eagle.quote',
    skill1Key: 'hero.eagle.skill1',
    skill2Key: 'hero.eagle.skill2',
    accent: '#f5ca5a',
    voicePitch: 1.04,
    voiceRate: 1.0,
    voiceGender: 'female',
    bonusHp: 6,
    bonusSpeed: 6,
    bonusFireRate: 0.1,
    bonusDmg: 1.1
  },
  {
    id: 'owl',
    portrait: 'assets/heroes/owl.png',
    nameKey: 'hero.owl.name',
    roleKey: 'hero.owl.role',
    loreKey: 'hero.owl.lore',
    quoteKey: 'hero.owl.quote',
    skill1Key: 'hero.owl.skill1',
    skill2Key: 'hero.owl.skill2',
    accent: '#6edcff',
    voicePitch: 0.92,
    voiceRate: 0.95,
    voiceGender: 'female',
    bonusHp: 12,
    bonusSpeed: 2,
    bonusFireRate: 0.08,
    bonusDmg: 1.04
  }
];

export function getHeroDef(id: string): HeroDef {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}
