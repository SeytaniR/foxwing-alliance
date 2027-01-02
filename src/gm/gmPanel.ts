import { t } from '../i18n';
import { pilotXpForNextLevel, RARITY_ORDER } from '../data/balance';
import type { GameSimulation } from '../core/simulation';
import { HEROES } from '../data/heroes';
import { SLOT_ORDER } from '../data/modules';
import { cycleTimeOfDay, cycleWeather } from '../core/weatherSystem';
import { shiftAllRelations } from '../core/relationshipSystem';
import { damageAllEquippedDurability, grantGmTestPack } from '../core/inventorySystem';
import { MINING_TIER_ORDER } from '../data/miningStation';
import { spawnMiningStation } from '../core/miningSystem';
import { spawnVaultAirship } from '../core/bossAirshipSystem';
import { finishVeilMatch, triggerVeilInvite } from '../core/veilSystem';
import { discoverDossier, grantDossierTestSample } from '../core/dossierSystem';

/**
 * Isolated GM QA Panel (Rule 17).
 * Dynamically imported ONLY when __GM_ENABLED__ === true so Vite/Rollup
 * completely strips this entire module from production / APK builds!
 */
export function mountGmPanel(host: HTMLElement, getSim: () => GameSimulation | null, onBuildChange: () => void): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;bottom:calc(12px + env(safe-area-inset-bottom,0px));left:42%;transform:translateX(-50%);z-index:25;pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:4px;';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'fw-btn small';
  toggle.style.cssText = 'background:rgba(120,28,92,0.88);border-color:#ff94df;color:#ffe6f8;';
  toggle.textContent = t('gm.title');

  const tray = document.createElement('div');
  tray.className = 'fw-panel';
  tray.style.cssText = 'display:none;flex-wrap:wrap;justify-content:center;gap:4px;padding:6px;max-width:min(440px,58vw);';
  let open = false;
  let rarityIdx = 0;
  let miningTierIdx = 0;

  toggle.addEventListener('click', () => { open = !open; tray.style.display = open ? 'flex' : 'none'; });

  const mk = (lbl: string, fn: (sim: GameSimulation) => void) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fw-btn small'; b.textContent = lbl;
    b.addEventListener('click', () => { const s = getSim(); if (s) fn(s); });
    tray.appendChild(b);
  };

  mk(t('gm.god'), (s) => { s.player.godMode = !s.player.godMode; });
  mk(t('gm.heal'), (s) => { s.player.hp = s.player.maxHp; s.player.shield = s.player.maxShield; s.player.poisonTimer = 0; });
  mk(t('gm.fill_special'), (s) => { s.player.special = 100; });
  mk(t('gm.reset_skills'), (s) => { s.player.skill1Cd = 0; s.player.skill2Cd = 0; s.player.dashCooldown = 0; });
  mk(t('gm.next_pilot'), (s) => {
    const idx = HEROES.findIndex((h) => h.id === s.heroId);
    const next = HEROES[(idx + 1) % HEROES.length];
    s.player.skill1Cd = 0; s.player.skill2Cd = 0;
    s.applyBuild(s.build, next.id);
    onBuildChange();
  });
  mk(t('gm.spawn_aa'), (s) => s.spawnKind('aa_turret'));
  mk(t('gm.spawn_drone'), (s) => { s.spawnKind('kamikaze'); s.spawnKind('kamikaze'); });
  mk(t('gm.spawn_crab'), (s) => s.spawnKind('crab'));
  mk(t('gm.spawn_centipede'), (s) => s.spawnKind('centipede'));
  mk(t('gm.spawn_leviathan'), (s) => s.spawnKind('leviathan'));
  mk(t('gm.spawn_wasp'), (s) => s.spawnKind('wasp_queen'));
  mk(t('gm.spawn_colossus'), (s) => s.spawnKind('colossus'));
  mk(t('gm.spawn_hive'), (s) => s.spawnKind('hive_carrier'));
  mk(t('gm.spawn_bee_queen'), (s) => s.spawnKind('bee_queen'));
  mk(t('gm.spawn_starfish'), (s) => s.spawnKind('starfish'));
  mk(t('gm.spawn_airship'), (s) => { spawnVaultAirship(s, undefined, undefined, true); });
  mk(t('gm.veil_cvc'), (s) => { triggerVeilInvite(s, 'clan_vs_clan'); });
  mk(t('gm.veil_ffa'), (s) => { triggerVeilInvite(s, 'free_for_all'); });
  mk(t('gm.veil_boss'), (s) => { triggerVeilInvite(s, 'global_boss'); });
  mk(t('gm.veil_finish'), (s) => { if (s.veil.active) finishVeilMatch(s, s.veil.mode === 'global_boss'); });
  mk(t('gm.enc_clan'), (s) => s.spawnEncounter('same', 1));
  mk(t('gm.enc_rival'), (s) => s.spawnEncounter('enemy', 1));
  mk(t('gm.enc_rival_squad'), (s) => s.spawnEncounter('enemy', 2));
  mk(t('gm.enc_ace_squad'), (s) => s.spawnEncounter('enemy', 3, 5, true));
  mk(t('gm.spawn_mining_ally'), (s) => { spawnMiningStation(s, { forceSameClan: true, forceTier: MINING_TIER_ORDER[miningTierIdx++ % MINING_TIER_ORDER.length], dist: 380 }); });
  mk(t('gm.spawn_mining_rival'), (s) => { spawnMiningStation(s, { forceSameClan: false, forceTier: MINING_TIER_ORDER[miningTierIdx++ % MINING_TIER_ORDER.length], dist: 380 }); });
  mk(t('gm.rel_up'), (s) => { shiftAllRelations(s.relationships, s.heroId, 25, false); onBuildChange(); });
  mk(t('gm.rel_down'), (s) => { shiftAllRelations(s.relationships, s.heroId, -30, true); onBuildChange(); });
  mk(t('gm.clear'), (s) => s.clearEnemies());
  mk(t('gm.pilot_lvl_1'), (s) => { s.grantPilotXp(pilotXpForNextLevel(s.player.pilotLevel)); onBuildChange(); });
  mk(t('gm.pilot_lvl_20'), (s) => { s.player.pilotLevel += 20; onBuildChange(); });
  mk(t('gm.kill_player'), (s) => { s.player.godMode = false; s.player.shield = 0; s.player.hp = 0; });
  mk(t('gm.add_rivets'), (s) => { s.player.rivets += 100; onBuildChange(); });
  mk(t('gm.meta_kills'), (s) => { for (const k of ['kamikaze', 'aa_turret', 'crab', 'mining_crane'] as const) { discoverDossier(s, `enemy:${k}`); s.meta.kills[k] = (s.meta.kills[k] ?? 0) + 10; } onBuildChange(); });
  mk(t('gm.dossier_sample'), (s) => { grantDossierTestSample(s); onBuildChange(); });
  mk(t('gm.give_items'), (s) => { grantGmTestPack(s.inventory); onBuildChange(); });
  mk(t('gm.wear_modules'), (s) => { damageAllEquippedDurability(s.build, 0.5); s.recomputeStats(false); onBuildChange(); });
  mk(t('gm.goto_poi'), (s) => {
    const q = s.pois.pois.find((x) => !x.cleared);
    if (q) { s.player.x = q.x - 160; s.player.y = q.y; s.player.angle = 0; }
  });
  mk(t('gm.clear_3_pois'), (s) => {
    for (const r of [1, 2, 3]) {
      const q = s.pois.pois.find((x) => !x.cleared && x.ring === r) ?? s.pois.pois.find((x) => !x.cleared);
      if (q) q.cleared = true;
    }
    s.pois.clearedCount = s.pois.pois.filter((q) => q.cleared).length;
    onBuildChange();
  });
  mk(t('gm.spawn_supreme'), (s) => { s.startAscensionTrial(); });
  mk(t('gm.next_world'), (s) => { s.ascendWorldTier(); onBuildChange(); });
  mk(t('gm.next_time'), (s) => { cycleTimeOfDay(s.weather); });
  mk(t('gm.next_weather'), (s) => { cycleWeather(s.weather); });
  mk(t('gm.level_up'), (s) => {
    for (const sl of SLOT_ORDER) {
      const k = `${sl}:${s.build.slots[sl]}`;
      if (s.build.states[k]) s.build.states[k].level += 1;
    }
    s.applyBuild(s.build);
    onBuildChange();
  });
  mk(t('gm.cycle_rarity'), (s) => {
    rarityIdx = (rarityIdx + 1) % RARITY_ORDER.length;
    const r = RARITY_ORDER[rarityIdx];
    for (const sl of SLOT_ORDER) {
      const k = `${sl}:${s.build.slots[sl]}`;
      if (s.build.states[k]) s.build.states[k].rarity = r;
    }
    s.applyBuild(s.build);
    onBuildChange();
  });

  wrap.append(tray, toggle);
  host.appendChild(wrap);
  return wrap;
}
