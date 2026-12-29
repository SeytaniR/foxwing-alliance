import { t } from '../i18n';
import { HERO_SPECIES, HEROES, getHeroDef, type HeroSpecies } from '../data/heroes';
import type { ItemId } from '../data/items';
import { adjustRelation } from './relationshipSystem';
import type { GameSimulation } from './simulation';
import type { VeilClanRank, VeilPilotRank, VeilResult } from './veilTypes';

function addItems(map: Map<ItemId, number>, entries: Array<[ItemId, number]>): void {
  for (const [id, q] of entries) map.set(id, (map.get(id) ?? 0) + q);
}

/** Computes rankings, awards fair Tournament / Global Boss prizes, and ends the Veil match. */
export function finishVeilMatch(sim: GameSimulation, bossKilled = false): void {
  const v = sim.veil;
  if (v.stage === 'ended') return;
  const pHero = getHeroDef(sim.heroId);
  const pName = t(pHero.nameKey);
  const itemMap = new Map<ItemId, number>();
  const tags: string[] = [];
  let rivets = 0; let xp = 0; let won = false; let placement = 1;
  const totalEntrants = v.mode === 'clan_vs_clan' ? 4 : 16;
  let result: VeilResult;

  if (v.mode === 'global_boss') {
    const allPilots: VeilPilotRank[] = [
      { heroId: sim.heroId, species: pHero.species, name: pName, damage: v.playerDamage, isPlayer: true, isLastHit: v.lastHitIsPlayer },
      ...v.fighters.map((f) => ({ heroId: f.heroId, species: f.species, name: t(getHeroDef(f.heroId).nameKey), damage: f.damageDealt, isPlayer: false, isLastHit: !v.lastHitIsPlayer && v.lastHitHeroId === f.heroId }))
    ].sort((a, b) => b.damage - a.damage);
    const clanTotals = new Map<HeroSpecies, number>();
    for (const sp of HERO_SPECIES) clanTotals.set(sp, 0);
    for (const pr of allPilots) clanTotals.set(pr.species, (clanTotals.get(pr.species) ?? 0) + pr.damage);
    const clanRankings: VeilClanRank[] = HERO_SPECIES.map((sp) => ({ species: sp, damage: clanTotals.get(sp) ?? 0 })).sort((a, b) => b.damage - a.damage);
    placement = allPilots.findIndex((x) => x.isPlayer) + 1;
    rivets += 35; xp += 100; addItems(itemMap, [['welding_kit', 1]]);
    if (clanRankings[0].species === pHero.species) {
      rivets += 65; xp += 180; addItems(itemMap, [['reinforced_metal', 2], ['ore_silver', 2]]); tags.push('veil.prize_top_clan');
    }
    if (placement === 1) {
      rivets += 220; xp += 520; addItems(itemMap, [['crystal_core', 3], ['carbon_fiber', 3], ['ore_gold', 2], ['ore_diamond', 1]]); tags.push('veil.prize_top_dps'); won = true;
    } else if (placement <= 3) {
      rivets += 110; xp += 260; addItems(itemMap, [['crystal_core', 1], ['carbon_fiber', 1], ['ore_gold', 1]]);
    }
    if (bossKilled && v.lastHitIsPlayer) {
      rivets += 240; xp += 480; addItems(itemMap, [['crystal_core', 3], ['carbon_fiber', 2], ['ore_gold', 2], ['ore_diamond', 1]]); tags.push('veil.prize_last_hit'); won = true;
    }
    result = { mode: v.mode, won, placement, totalEntrants: 16, playerKills: v.playerKills, playerDamage: v.playerDamage, winningClan: clanRankings[0].species, bossKind: v.bossKind ?? undefined, bossKilled, lastHitName: v.lastHitName || undefined, clanRankings, pilotRankings: allPilots.slice(0, 8), rewards: { rivets, xp, items: [...itemMap.entries()].map(([id, qty]) => ({ id, qty })), tags } };
  } else {
    const aliveFighters = v.fighters.filter((f) => f.alive);
    if (v.mode === 'clan_vs_clan') {
      const aliveClans = new Set<HeroSpecies>();
      if (v.playerAlive) aliveClans.add(pHero.species);
      for (const f of aliveFighters) aliveClans.add(f.species);
      won = v.phase === 2 && aliveClans.has(pHero.species);
      const winClan = won ? pHero.species : ([...aliveClans][0] ?? pHero.species);
      placement = won ? 1 : (v.phase === 2 ? 2 : 3);
      if (won) {
        rivets = 260; xp = 550; addItems(itemMap, [['crystal_core', 3], ['carbon_fiber', 3], ['reinforced_metal', 3], ['ore_gold', 2], ['ore_diamond', 1]]); tags.push('veil.prize_champion');
        for (const h of HEROES) if (h.species === pHero.species && h.id !== sim.heroId) adjustRelation(sim.relationships, sim.heroId, h.id, 6);
      } else if (placement === 2) {
        rivets = 130; xp = 280; addItems(itemMap, [['crystal_core', 1], ['reinforced_metal', 2], ['ore_silver', 2]]); tags.push('veil.prize_runnerup');
      } else { rivets = 55; xp = 120; addItems(itemMap, [['ore_bronze', 3], ['welding_kit', 1]]); }
      result = { mode: v.mode, won, placement, totalEntrants, playerKills: v.playerKills, playerDamage: v.playerDamage, winningClan: winClan, rewards: { rivets, xp, items: [...itemMap.entries()].map(([id, qty]) => ({ id, qty })), tags } };
    } else {
      won = v.playerAlive && aliveFighters.length === 0;
      placement = won ? 1 : aliveFighters.length + 1;
      const champ = won ? pName : (aliveFighters[0] ? t(getHeroDef(aliveFighters[0].heroId).nameKey) : pName);
      if (won) { rivets = 260; xp = 550; addItems(itemMap, [['crystal_core', 3], ['carbon_fiber', 3], ['ore_gold', 2], ['ore_diamond', 1]]); tags.push('veil.prize_champion'); }
      else if (placement <= 3) { rivets = 120; xp = 250; addItems(itemMap, [['crystal_core', 1], ['ore_silver', 2]]); tags.push('veil.prize_podium'); }
      else { rivets = 45; xp = 100; addItems(itemMap, [['ore_bronze', 2]]); }
      result = { mode: v.mode, won, placement, totalEntrants: 16, playerKills: v.playerKills, playerDamage: v.playerDamage, championName: champ, rewards: { rivets, xp, items: [...itemMap.entries()].map(([id, qty]) => ({ id, qty })), tags } };
    }
  }
  sim.player.rivets += rivets; sim.grantPilotXp(xp);
  for (const it of result.rewards.items) sim.inventory.items[it.id] = (sim.inventory.items[it.id] ?? 0) + it.qty;
  v.result = result; v.stage = 'ended';
}
