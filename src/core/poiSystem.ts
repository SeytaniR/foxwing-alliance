import { ObjectPool } from './pool';
import type { EnemyKind } from '../data/enemies';
import { DANGER_RINGS, getZoneAt } from '../data/worldZones';
import type { PlayerState, PooledEnemy } from './simTypes';
import type { FiniteWorldMap } from './worldGen';
import { snapPointToDryLand } from './landPlacement';

export type PoiKind = 'aa_battery' | 'wasp_nest' | 'armored_convoy' | 'hive_lair';

export interface WorldPoi {
  id: string;
  kind: PoiKind;
  ring: number;
  x: number;
  y: number;
  radius: number;
  cleared: boolean;
  active: boolean;
  wave: number;
  maxWaves: number;
  waveDelay: number;
}

export interface PoiSystemState {
  pois: WorldPoi[];
  activePoiId: string | null;
  clearedCount: number;
  worldTier: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickPoiKind(ring: number, rng: () => number): PoiKind {
  const r = rng();
  if (ring <= 1) return r < 0.55 ? 'aa_battery' : 'wasp_nest';
  if (ring === 2) return r < 0.35 ? 'aa_battery' : r < 0.7 ? 'wasp_nest' : 'armored_convoy';
  if (ring === 3) return r < 0.25 ? 'aa_battery' : r < 0.55 ? 'wasp_nest' : r < 0.85 ? 'armored_convoy' : 'hive_lair';
  return r < 0.35 ? 'armored_convoy' : r < 0.55 ? 'wasp_nest' : 'hive_lair';
}

function resolvePoiOnLand(kind: PoiKind, x: number, y: number, world?: FiniteWorldMap): { kind: PoiKind; x: number; y: number } {
  if (!world || (kind !== 'aa_battery' && kind !== 'armored_convoy')) return { kind, x, y };
  const land = snapPointToDryLand(world, x, y, 56, 950);
  if (land) return { kind, x: land.x, y: land.y };
  return { kind: kind === 'aa_battery' ? 'wasp_nest' : kind, x, y };
}

export function createPoiState(worldSeed: number, worldTier = 1, clearedPoiIds: string[] = [], world?: FiniteWorldMap): PoiSystemState {
  const clearedSet = new Set(clearedPoiIds);
  const pois: WorldPoi[] = [];

  // 2 guaranteed starter POIs close to Safe Base so players discover events right away
  const starters: Array<{ id: string; kind: PoiKind; ang: number; dist: number }> = [
    { id: `t${worldTier}_r1_s0`, kind: 'aa_battery', ang: -Math.PI * 0.22, dist: 1550 },
    { id: `t${worldTier}_r1_s1`, kind: 'wasp_nest', ang: Math.PI * 0.24, dist: 2450 }
  ];
  for (const s of starters) {
    const r = resolvePoiOnLand(s.kind, Math.round(Math.cos(s.ang) * s.dist), Math.round(Math.sin(s.ang) * s.dist), world);
    pois.push({
      id: s.id, kind: r.kind, ring: 1, x: r.x, y: r.y,
      radius: 460, cleared: clearedSet.has(s.id), active: false, wave: 0, maxWaves: 3, waveDelay: 0
    });
  }

  // Remaining POIs distributed across all 5 Danger Rings (denser in outer zones & higher worlds)
  const baseCounts = [4, 10, 16, 24, 32];
  const minSep2 = 1800 * 1800;
  DANGER_RINGS.forEach((ringDef, idx) => {
    const rRng = mulberry32((worldSeed ^ Math.imul(worldTier, 2654435761) ^ Math.imul(ringDef.id, 374761393)) >>> 0);
    const tierExtra = ringDef.id >= 2 ? Math.min(6, (worldTier - 1) * 2) : 0;
    const n = baseCounts[idx] + tierExtra;
    const innerPad = ringDef.id === 1 ? 1900 : 800;
    const outerPad = ringDef.id === 1 ? 2300 : 1600;
    const spanR = Math.max(800, ringDef.maxDist - ringDef.minDist - outerPad);
    const bands = ringDef.id <= 2 ? 2 : 3;
    const bandW = spanR / bands;
    for (let i = 0; i < n; i++) {
      const id = `t${worldTier}_r${ringDef.id}_${i}`;
      const band = i % bands;
      const dist = ringDef.minDist + innerPad + band * bandW + rRng() * bandW * 0.85;
      const baseAng = (i / n) * Math.PI * 2 + rRng() * (Math.PI * 2 / n) * 0.65;
      const rawKind = pickPoiKind(ringDef.id, rRng);
      let placed = resolvePoiOnLand(rawKind, Math.round(Math.cos(baseAng) * dist), Math.round(Math.sin(baseAng) * dist), world);
      for (let attempt = 1; attempt <= 4; attempt++) {
        const tooClose = pois.some((q) => (q.x - placed.x) ** 2 + (q.y - placed.y) ** 2 < minSep2);
        if (!tooClose) break;
        const altAng = baseAng + (attempt % 2 === 0 ? -1 : 1) * Math.ceil(attempt / 2) * (Math.PI / Math.max(6, n));
        placed = resolvePoiOnLand(rawKind, Math.round(Math.cos(altAng) * dist), Math.round(Math.sin(altAng) * dist), world);
      }
      pois.push({
        id, kind: placed.kind, ring: ringDef.id, x: placed.x, y: placed.y,
        radius: 460, cleared: clearedSet.has(id), active: false, wave: 0, maxWaves: 3, waveDelay: 0
      });
    }
  });

  const clearedCount = pois.filter((p) => p.cleared).length;
  return { pois, activePoiId: null, clearedCount, worldTier };
}

function getWaveComposition(poi: WorldPoi, wave: number): EnemyKind[] {
  if (wave === 1) {
    if (poi.kind === 'aa_battery') return ['aa_turret', 'aa_turret', 'kamikaze'];
    if (poi.kind === 'wasp_nest') return ['kamikaze', 'kamikaze', 'kamikaze'];
    if (poi.kind === 'armored_convoy') return ['aa_turret', 'kamikaze', 'kamikaze'];
    return ['aa_turret', 'kamikaze', 'kamikaze', 'kamikaze'];
  }
  if (wave === 2) {
    if (poi.kind === 'aa_battery') return ['aa_turret', 'kamikaze', 'kamikaze'];
    if (poi.kind === 'wasp_nest') return ['kamikaze', 'kamikaze', 'kamikaze', 'kamikaze'];
    if (poi.kind === 'armored_convoy') return ['aa_turret', 'aa_turret', 'kamikaze', 'kamikaze'];
    return ['aa_turret', 'aa_turret', 'kamikaze', 'kamikaze', 'kamikaze'];
  }
  // Wave 3: Guaranteed Boss (+ escort on higher rings)
  if (poi.kind === 'aa_battery') {
    return poi.ring >= 2 ? ['colossus', 'aa_turret', 'kamikaze'] : ['crab', 'kamikaze'];
  }
  if (poi.kind === 'wasp_nest') {
    if (poi.ring >= 3) return ['hive_carrier', 'kamikaze'];
    return poi.ring >= 2 ? ['wasp_queen', 'kamikaze', 'kamikaze'] : ['centipede', 'kamikaze', 'kamikaze'];
  }
  if (poi.kind === 'armored_convoy') {
    if (poi.ring >= 3) return ['starfish', 'kamikaze', 'kamikaze'];
    return poi.ring >= 2 ? ['leviathan', 'kamikaze', 'kamikaze'] : ['crab', 'kamikaze'];
  }
  if (poi.kind === 'hive_lair' && poi.ring >= 4) {
    return poi.ring >= 5 ? ['hive_carrier', 'kamikaze', 'kamikaze'] : ['starfish', 'aa_turret', 'kamikaze'];
  }
  if (poi.kind === 'hive_lair') return poi.ring >= 3 ? ['hive_carrier', 'aa_turret'] : ['leviathan', 'aa_turret', 'kamikaze'];
  return ['crab', 'kamikaze'];
}

function countPoiAlive(enemyPool: ObjectPool<PooledEnemy>, poiId: string): number {
  let n = 0;
  for (let i = 0; i < enemyPool.items.length; i++) {
    const e = enemyPool.items[i];
    if (e.active && !e.defeated && e.poiId === poiId) n++;
  }
  return n;
}

function spawnWaveForPoi(
  poi: WorldPoi, wave: number,
  spawnPoiEnemy: (kind: EnemyKind, x: number, y: number, poiId: string) => void
): void {
  const kinds = getWaveComposition(poi, wave);
  for (let i = 0; i < kinds.length; i++) {
    const ang = (i / Math.max(1, kinds.length)) * Math.PI * 2 + wave * 0.5;
    const rad = (kinds[i] === 'aa_turret' || kinds[i] === 'colossus') ? 140 + (i % 2) * 85 : 230 + (i % 3) * 45;
    spawnPoiEnemy(kinds[i], poi.x + Math.cos(ang) * rad, poi.y + Math.sin(ang) * rad, poi.id);
  }
}

export function updatePoiSystem(
  dt: number, state: PoiSystemState, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>,
  spawnPoiEnemy: (kind: EnemyKind, x: number, y: number, poiId: string) => void,
  onPoiCleared: (poi: WorldPoi, xp: number, rivets: number) => void,
  blockNewPoi = false
): void {
  if (player.hp <= 0) return;

  if (!state.activePoiId) {
    if (blockNewPoi) return;
    for (const poi of state.pois) {
      if (poi.cleared) continue;
      if (Math.hypot(player.x - poi.x, player.y - poi.y) < poi.radius) {
        poi.active = true;
        poi.wave = 1;
        poi.waveDelay = 0;
        state.activePoiId = poi.id;
        spawnWaveForPoi(poi, 1, spawnPoiEnemy);
        return;
      }
    }
    return;
  }

  const active = state.pois.find((q) => q.id === state.activePoiId);
  if (!active) { state.activePoiId = null; return; }

  // Reset POI cleanly if the player retreats far away
  if (Math.hypot(player.x - active.x, player.y - active.y) > 1250) {
    for (let i = 0; i < enemyPool.items.length; i++) {
      const e = enemyPool.items[i];
      if (e.active && e.poiId === active.id) enemyPool.release(e);
    }
    active.active = false;
    active.wave = 0;
    active.waveDelay = 0;
    state.activePoiId = null;
    return;
  }

  const alive = countPoiAlive(enemyPool, active.id);
  if (alive > 0) return;

  if (active.wave < active.maxWaves) {
    active.waveDelay += dt;
    if (active.waveDelay >= 1.1) {
      active.waveDelay = 0;
      active.wave += 1;
      spawnWaveForPoi(active, active.wave, spawnPoiEnemy);
    }
    return;
  }

  // POI Cleared! Grant scaled XP & Rebites
  active.cleared = true;
  active.active = false;
  state.activePoiId = null;
  state.clearedCount += 1;
  const z = getZoneAt(active.x, active.y, state.worldTier);
  const tierPow = Math.max(0, state.worldTier - 1);
  const xp = Math.round((110 + z.enemyLevel * 12) * Math.pow(1.3, tierPow));
  const rivets = Math.round((14 + active.ring * 12 + z.enemyLevel * 0.8) * Math.pow(1.35, tierPow));
  onPoiCleared(active, xp, rivets);
}

export function findNearestUnclearedPoi(
  state: PoiSystemState, x: number, y: number, ringFilter?: number
): { poi: WorldPoi; dist: number; angle: number } | null {
  let best: WorldPoi | null = null;
  let bestD = Infinity;
  for (const poi of state.pois) {
    if (poi.cleared) continue;
    if (ringFilter !== undefined && poi.ring !== ringFilter) continue;
    const d = Math.hypot(poi.x - x, poi.y - y);
    if (d < bestD) { bestD = d; best = poi; }
  }
  if (!best) return null;
  return { poi: best, dist: bestD, angle: Math.atan2(best.y - y, best.x - x) };
}

export function getActivePoiSnapshot(
  state: PoiSystemState, enemyPool: ObjectPool<PooledEnemy>
): { poi: WorldPoi; remaining: number } | null {
  if (!state.activePoiId) return null;
  const poi = state.pois.find((q) => q.id === state.activePoiId);
  if (!poi) return null;
  return { poi, remaining: countPoiAlive(enemyPool, poi.id) };
}
