import { migrateAircraftBuild, type AircraftBuild } from '../data/modules';
import type { HeroId } from '../data/heroes';
import type { LocaleId } from '../i18n';
import type { WeatherKind } from '../data/weather';
import type { InventoryState } from '../data/items';

export const MAX_SAVE_SLOTS = 5;
export const SAVE_SCHEMA_VERSION = 1;

export interface ControlPosition {
  x: number; // % of viewport width (0..100)
  y: number; // % of viewport height (0..100)
  scale: number;
}

export interface KeyBinds {
  boost: string;
  dash: string;
  special: string;
  skill1: string;
  skill2: string;
}

export interface GameSettings {
  locale: LocaleId;
  audioOn: boolean;
  sfxVolume: number;
  ambientVolume: number;
  bgmVolume: number;
  keybinds: KeyBinds;
  controlLayout: Record<string, ControlPosition>;
}

export interface SaveSlotData {
  slot: number; // 0..4
  schemaVersion: number;
  heroId: HeroId;
  pilotLevel: number;
  pilotXp: number;
  rivets?: number;
  talents?: Record<string, number>;
  playTimeSec: number;
  kills: number;
  posX: number;
  posY: number;
  worldSeed: number;
  worldTier?: number;
  clearedPoiIds?: string[];
  dayProgress?: number;
  weather?: WeatherKind;
  relationships?: Record<string, number>;
  inventory?: InventoryState;
  introSeen?: boolean;
  enemyKills?: Record<string, number>;
  metaClaimed?: Record<string, number>;
  dossierDiscovered?: Record<string, number>;
  dossierClaimed?: Record<string, boolean>;
  build: AircraftBuild;
  updatedAt: number;
}

export const DEFAULT_KEYBINDS: KeyBinds = {
  boost: 'ShiftLeft',
  dash: 'Space',
  special: 'KeyQ',
  skill1: 'KeyE',
  skill2: 'KeyR'
};

export function createDefaultSettings(): GameSettings {
  return {
    locale: 'pt-BR',
    audioOn: true,
    sfxVolume: 0.85,
    ambientVolume: 0.65,
    bgmVolume: 0.60,
    keybinds: { ...DEFAULT_KEYBINDS },
    controlLayout: {}
  };
}

const DB_NAME = 'foxwing_alliance_db';
const DB_VER = 1;
const STORE_SAVES = 'saves';
const STORE_SETTINGS = 'settings';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SAVES)) db.createObjectStore(STORE_SAVES, { keyPath: 'slot' });
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) db.createObjectStore(STORE_SETTINGS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllSaves(): Promise<(SaveSlotData | null)[]> {
  const out: (SaveSlotData | null)[] = Array(MAX_SAVE_SLOTS).fill(null);
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_SAVES, 'readonly');
      const req = tx.objectStore(STORE_SAVES).getAll();
      req.onsuccess = () => {
        for (const row of (req.result as SaveSlotData[]) || []) {
          if (row.slot >= 0 && row.slot < MAX_SAVE_SLOTS) {
            row.build = migrateAircraftBuild(row.build);
            out[row.slot] = row;
          }
        }
        resolve();
      };
      req.onerror = () => resolve();
    });
  } catch { /* fallback empty slots */ }
  return out;
}

export async function saveSlot(data: SaveSlotData): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_SAVES, 'readwrite');
      tx.objectStore(STORE_SAVES).put({ ...data, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { /* ignore private mode quota */ }
}

export async function deleteSlot(slot: number): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_SAVES, 'readwrite');
      tx.objectStore(STORE_SAVES).delete(slot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { /* ignore */ }
}

export async function loadSettings(): Promise<GameSettings> {
  try {
    const db = await openDb();
    return await new Promise<GameSettings>((resolve) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get('main');
      req.onsuccess = () => {
        const val = req.result as Partial<GameSettings> | undefined;
        resolve({
          ...createDefaultSettings(),
          ...(val ?? {}),
          keybinds: { ...DEFAULT_KEYBINDS, ...(val?.keybinds ?? {}) }
        });
      };
      req.onerror = () => resolve(createDefaultSettings());
    });
  } catch {
    return createDefaultSettings();
  }
}

export async function saveSettings(settings: GameSettings): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_SETTINGS, 'readwrite');
      tx.objectStore(STORE_SETTINGS).put(settings, 'main');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch { /* ignore */ }
}
