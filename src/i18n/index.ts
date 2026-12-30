import ptBR from './pt-BR.json';
import enUS from './en-US.json';
import heroesPtBR from './heroes-pt-BR.json';
import heroesEnUS from './heroes-en-US.json';
import skillsPtBR from './skills-pt-BR.json';
import skillsEnUS from './skills-en-US.json';
import ultimatesPtBR from './ultimates-pt-BR.json';
import ultimatesEnUS from './ultimates-en-US.json';
import talentsPtBR from './talents-pt-BR.json';
import talentsEnUS from './talents-en-US.json';
import worldPtBR from './world-pt-BR.json';
import worldEnUS from './world-en-US.json';
import weatherPtBR from './weather-pt-BR.json';
import weatherEnUS from './weather-en-US.json';
import dockPtBR from './dock-pt-BR.json';
import dockEnUS from './dock-en-US.json';
import bossesPtBR from './bosses-pt-BR.json';
import bossesEnUS from './bosses-en-US.json';
import encountersPtBR from './encounters-pt-BR.json';
import encountersEnUS from './encounters-en-US.json';
import itemsPtBR from './items-pt-BR.json';
import itemsEnUS from './items-en-US.json';
import miningPtBR from './mining-pt-BR.json';
import miningEnUS from './mining-en-US.json';
import metaPtBR from './meta-pt-BR.json';
import metaEnUS from './meta-en-US.json';
import veilPtBR from './veil-pt-BR.json';
import veilEnUS from './veil-en-US.json';
import dossierPtBR from './dossier-pt-BR.json';
import dossierEnUS from './dossier-en-US.json';

export type LocaleId = 'pt-BR' | 'en-US';

const DICTS: Record<LocaleId, Record<string, string>> = {
  'pt-BR': { ...ptBR, ...heroesPtBR, ...skillsPtBR, ...ultimatesPtBR, ...talentsPtBR, ...worldPtBR, ...weatherPtBR, ...dockPtBR, ...bossesPtBR, ...encountersPtBR, ...itemsPtBR, ...miningPtBR, ...metaPtBR, ...veilPtBR, ...dossierPtBR },
  'en-US': { ...enUS, ...heroesEnUS, ...skillsEnUS, ...ultimatesEnUS, ...talentsEnUS, ...worldEnUS, ...weatherEnUS, ...dockEnUS, ...bossesEnUS, ...encountersEnUS, ...itemsEnUS, ...miningEnUS, ...metaEnUS, ...veilEnUS, ...dossierEnUS }
};

let currentLocale: LocaleId = 'pt-BR';
const listeners = new Set<(loc: LocaleId) => void>();

export function getLocale(): LocaleId {
  return currentLocale;
}

export function setLocale(loc: LocaleId): void {
  if (!DICTS[loc] || loc === currentLocale) return;
  currentLocale = loc;
  document.documentElement.lang = loc;
  listeners.forEach((cb) => cb(loc));
}

export function onLocaleChange(cb: (loc: LocaleId) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function hasKey(key: string): boolean {
  return key in DICTS[currentLocale] || key in DICTS['pt-BR'];
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const dict = DICTS[currentLocale];
  let str = dict[key] ?? DICTS['pt-BR'][key] ?? key;
  if (vars) {
    for (const k of Object.keys(vars)) {
      str = str.replaceAll(`{${k}}`, String(vars[k]));
    }
  }
  return str;
}
