import { getDossierEntries, type DossierEntry } from '../data/dossierData';
import { ENEMY_ARCHETYPES, type EnemyKind } from '../data/enemies';
import { getHeroDef } from '../data/heroes';
import { claimMetaMilestone, isMetaClaimable } from '../data/metaMissions';
import { t } from '../i18n';
import type { GameSimulation } from './simulation';

export interface DossierState {
  discovered: Record<string, number>;
  claimed: Record<string, boolean>;
  scanTimer: number;
  lastToast: { text: string; color: string; ttl: number } | null;
}

export function createDossierState(
  discovered?: Record<string, number>,
  claimed?: Record<string, boolean>,
  enemyKills?: Record<string, number>
): DossierState {
  const disc: Record<string, number> = discovered ? { ...discovered } : {};
  // Back-fill older saves that already killed enemies before Dossier v0.26.0
  if (enemyKills) {
    for (const [kind, qty] of Object.entries(enemyKills)) {
      if (qty > 0 && !disc[`enemy:${kind}`]) disc[`enemy:${kind}`] = Date.now();
    }
  }
  return {
    discovered: disc,
    claimed: claimed ? { ...claimed } : {},
    scanTimer: 0.25,
    lastToast: null
  };
}

function findEntry(sim: GameSimulation, id: string): DossierEntry | undefined {
  return getDossierEntries(sim.heroId).find((e) => e.id === id);
}

/** Records first encounter of any threat/hazard and queues a discrete discovery toast. */
export function discoverDossier(sim: GameSimulation, id: string): boolean {
  if (sim.dossier.discovered[id]) return false;
  sim.dossier.discovered[id] = Date.now();
  const entry = findEntry(sim, id);
  const name = entry ? t(entry.nameKey) : id;
  sim.dossier.lastToast = {
    text: t('dossier.discovered_toast', { name }),
    color: '#ffe078',
    ttl: 3.1
  };
  sim.events.push({ type: 'skill_fx', fx: 'tactical' });
  return true;
}

/** Proximity encounter scanner executed in both open-world and inside The Veil. */
export function scanDossierEncounters(sim: GameSimulation, dt: number): void {
  const ds = sim.dossier;
  if (ds.lastToast) {
    ds.lastToast.ttl -= dt;
    if (ds.lastToast.ttl <= 0) ds.lastToast = null;
  }
  ds.scanTimer -= dt;
  if (ds.scanTimer > 0) return;
  ds.scanTimer = 0.45;

  const p = sim.player;
  if (p.hp <= 0) return;
  const pSp = getHeroDef(sim.heroId).species;

  // Enemies, Bosses, Mega Bosses & Munitions
  for (const e of sim.enemyPool.items) {
    if (!e.active) continue;
    const range = e.radius > 40 ? 1250 : 980;
    if (Math.hypot(e.x - p.x, e.y - p.y) <= range) discoverDossier(sim, `enemy:${e.kind}`);
  }

  // Encounter NPCs: Rebel scouts & rival-clan pilots
  for (const n of sim.encounters.pilots) {
    if (n.hp <= 0 || Math.hypot(n.x - p.x, n.y - p.y) > 950) continue;
    if (n.isRebel) discoverDossier(sim, 'unit:rebel_scout');
    else if (n.species !== pSp) discoverDossier(sim, `rival:${n.heroId}`);
  }

  // Veil rival fighters & shrinking Acid Storm
  if (sim.veil.active) {
    for (const f of sim.veil.fighters) {
      if (!f.alive || f.species === pSp) continue;
      if (Math.hypot(f.x - p.x, f.y - p.y) <= 980) discoverDossier(sim, `rival:${f.heroId}`);
    }
    if (sim.veil.mode !== 'global_boss' && sim.veil.stage === 'active' && sim.veil.matchTime >= sim.veil.stormDelay) {
      discoverDossier(sim, 'hazard:veil_acid');
    }
  }

  // Weather hazards (radioactive debris, lightning, solar beam)
  for (const d of sim.weather.radDebris) {
    if (d.active && Math.hypot(d.x - p.x, d.y - p.y) <= 950) discoverDossier(sim, `hazard:${d.spriteKey}`);
  }
  for (const s of sim.weather.lightningStrikes) {
    if (s.active && Math.hypot(s.x - p.x, s.y - p.y) <= 980) discoverDossier(sim, 'hazard:lightning');
  }
  for (const b of sim.weather.solarBeams) {
    if (b.active && Math.hypot(b.x - p.x, b.y - p.y) <= 1120) discoverDossier(sim, 'hazard:solar_beam');
  }

  // Combat ground/air hazard pools
  for (const m of sim.bossHazards.mortars) {
    if (m.active && Math.hypot(m.x - p.x, m.y - p.y) <= 960) discoverDossier(sim, 'hazard:mortar');
  }
  for (const c of sim.bossHazards.toxicClouds) {
    if (c.active && Math.hypot(c.x - p.x, c.y - p.y) <= 960) {
      discoverDossier(sim, c.kind === 'honey' ? 'hazard:honey_trap' : 'hazard:toxic_cloud');
    }
  }
}

export function isDossierDiscovered(ds: DossierState, id: string): boolean {
  return !!ds.discovered[id];
}

export function isDossierClaimable(ds: DossierState, id: string): boolean {
  return !!ds.discovered[id] && !ds.claimed[id];
}

export function hasEntryMeta(entry: DossierEntry): boolean {
  return !!(entry.enemyKind && !ENEMY_ARCHETYPES[entry.enemyKind].isMunition);
}

export function isEntryMetaUnlocked(sim: GameSimulation, entry: DossierEntry): boolean {
  return hasEntryMeta(entry) && isDossierDiscovered(sim.dossier, entry.id);
}

export function isEntryMetaClaimable(sim: GameSimulation, entry: DossierEntry): boolean {
  return isEntryMetaUnlocked(sim, entry) && !!entry.enemyKind && isMetaClaimable(sim.meta, entry.enemyKind);
}

export function countDiscoveredDossier(sim: GameSimulation): number {
  let n = 0;
  for (const e of getDossierEntries(sim.heroId)) if (sim.dossier.discovered[e.id]) n++;
  return n;
}

export function countClaimableDossier(sim: GameSimulation): number {
  let n = 0;
  for (const e of getDossierEntries(sim.heroId)) {
    if (sim.dossier.discovered[e.id] && !sim.dossier.claimed[e.id]) n++;
  }
  return n;
}

/** Counts ready procedural Meta milestones ONLY for entries already discovered in the Dossier. */
export function countClaimableUnlockedMeta(sim: GameSimulation): number {
  let n = 0;
  for (const e of getDossierEntries(sim.heroId)) {
    if (isEntryMetaClaimable(sim, e)) n++;
  }
  return n;
}

export function countTotalArchiveClaimable(sim: GameSimulation): number {
  return countClaimableDossier(sim) + countClaimableUnlockedMeta(sim);
}

export function claimDossierEntry(sim: GameSimulation, id: string): boolean {
  if (!isDossierClaimable(sim.dossier, id)) return false;
  const entry = findEntry(sim, id);
  if (!entry) return false;
  sim.dossier.claimed[id] = true;
  sim.player.rivets += entry.reward.rivets;
  sim.sortie.rivetsEarned += entry.reward.rivets;
  sim.grantPilotXp(entry.reward.xp);
  for (const it of entry.reward.items) {
    sim.inventory.items[it.id] = (sim.inventory.items[it.id] ?? 0) + it.qty;
  }
  sim.events.push({ type: 'skill_fx', fx: 'tactical' });
  return true;
}

/** Claims a procedural Meta milestone reward for a discovered enemy entry. */
export function claimMetaForEntry(sim: GameSimulation, kind: EnemyKind): boolean {
  if (!isDossierDiscovered(sim.dossier, `enemy:${kind}`)) return false;
  const reward = claimMetaMilestone(sim.meta, kind);
  if (!reward) return false;
  sim.player.rivets += reward.rivets;
  sim.sortie.rivetsEarned += reward.rivets;
  sim.grantPilotXp(reward.xp);
  for (const it of reward.items) {
    sim.inventory.items[it.id] = (sim.inventory.items[it.id] ?? 0) + it.qty;
  }
  sim.events.push({ type: 'skill_fx', fx: 'tactical' });
  return true;
}

export function claimAllDossierRewards(sim: GameSimulation): number {
  let count = 0;
  for (const e of getDossierEntries(sim.heroId)) {
    if (claimDossierEntry(sim, e.id)) count++;
  }
  return count;
}

/** Claims every ready Discovery Reward and unlocked Meta Quest reward in the Archive. */
export function claimAllArchiveRewards(sim: GameSimulation): number {
  let count = claimAllDossierRewards(sim);
  for (const e of getDossierEntries(sim.heroId)) {
    if (hasEntryMeta(e) && e.enemyKind && isDossierDiscovered(sim.dossier, e.id)) {
      while (claimMetaForEntry(sim, e.enemyKind)) count++;
    }
  }
  return count;
}

/** QA helper invoked exclusively from isolated GM panel (Rule 17). */
export function grantDossierTestSample(sim: GameSimulation): void {
  const entries = getDossierEntries(sim.heroId);
  const firstRival = entries.find((e) => e.category === 'rivals')?.id;
  const sample = ['enemy:kamikaze', 'enemy:crab', 'enemy:vault_airship', 'unit:rebel_scout', 'hazard:rad_barrel', 'hazard:lightning'];
  if (firstRival) sample.push(firstRival);
  for (const id of sample) discoverDossier(sim, id);
}
