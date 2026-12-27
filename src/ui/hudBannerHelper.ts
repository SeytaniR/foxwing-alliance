import { getLocale, t } from '../i18n';
import type { GameSimulation } from '../core/simulation';
import { getZoneAt, POIS_FOR_ASCENSION, toRomanTier } from '../data/worldZones';
import { getActivePoiSnapshot } from '../core/poiSystem';
import { getActiveSupremeBoss } from '../core/ascensionSystem';

export interface WorldBannerEls {
  zoneBtn: HTMLButtonElement;
  zoneToast: HTMLElement;
  poiBanner: HTMLElement;
}

export interface WorldBannerState {
  lastZoneKey: string;
  lastPoiKey: string;
  lastRing: number;
  toastTimer: number;
}

/**
 * Updates the top-right danger-zone pill, transient ring-crossing toast,
 * and the top-center banner (Supreme Sovereign HP bar OR active POI wave).
 */
export function updateWorldAndBannerHud(
  sim: GameSimulation,
  dt: number,
  els: WorldBannerEls,
  st: WorldBannerState
): void {
  const p = sim.player;
  const z = getZoneAt(p.x, p.y, sim.worldTier);
  const ascReady = sim.pois.clearedCount >= POIS_FOR_ASCENSION || sim.ascension.active;
  const zoneKey = `${z.ring}:${z.enemyLevel}:${z.worldTier}:${ascReady}:${getLocale()}`;

  if (st.lastZoneKey !== zoneKey) {
    st.lastZoneKey = zoneKey;
    const tierTxt = t('world.tier_short', { t: z.worldTier });
    const zoneLabel = z.isSafe ? t(z.shortKey) : `${t(z.shortKey)} · ${t('hud.lvl_short', { n: z.enemyLevel })}`;
    els.zoneBtn.innerHTML = `<i class="fw-zone-dot" style="background:${z.color}"></i><span>${zoneLabel} · ${tierTxt}</span>${ascReady ? '<span class="fw-zone-up">↑</span>' : ''}`;
    if (st.lastRing !== -1 && st.lastRing !== z.ring) {
      els.zoneToast.textContent = z.isSafe ? t('zone.safe') : t('world.enter_zone', { name: t(z.nameKey), min: z.minLvl, max: z.maxLvl });
      els.zoneToast.style.borderColor = z.color;
      els.zoneToast.classList.add('visible');
      st.toastTimer = 2.4;
    }
    st.lastRing = z.ring;
  }

  if (st.toastTimer > 0) {
    st.toastTimer = Math.max(0, st.toastTimer - dt);
    if (st.toastTimer === 0) els.zoneToast.classList.remove('visible');
  }

  const boss = getActiveSupremeBoss(sim.ascension, sim.enemyPool);
  if (boss) {
    const pct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)));
    const p2 = boss.phase2 ? 1 : 0;
    const bKey = `boss:${boss.id}:${pct}:${p2}:${sim.worldTier}:${getLocale()}`;
    if (st.lastPoiKey !== bKey) {
      st.lastPoiKey = bKey;
      els.poiBanner.className = 'fw-poi-banner supreme visible';
      const title = t('world.boss_hud', { name: t('world.boss_name'), t: toRomanTier(sim.worldTier) });
      const sub = boss.phase2 ? `${t('world.boss_phase2')} · ${pct}%` : `${Math.ceil(boss.hp)} / ${Math.ceil(boss.maxHp)} HP (${pct}%)`;
      els.poiBanner.innerHTML = `<div class="fw-poi-title">${title}</div><div class="fw-boss-bar"><div class="fw-boss-fill" style="width:${pct}%"></div></div><div class="fw-poi-sub">${sub}</div>`;
    }
    return;
  }

  const poiSnap = getActivePoiSnapshot(sim.pois, sim.enemyPool);
  const poiKey = poiSnap ? `poi:${poiSnap.poi.id}:${poiSnap.poi.wave}:${poiSnap.remaining}:${getLocale()}` : 'none';
  if (st.lastPoiKey !== poiKey) {
    st.lastPoiKey = poiKey;
    els.poiBanner.className = poiSnap ? 'fw-poi-banner visible' : 'fw-poi-banner';
    if (poiSnap) {
      els.poiBanner.innerHTML = `<div class="fw-poi-title">${t('world.wave_hud', { name: t(`poi.${poiSnap.poi.kind}`), w: poiSnap.poi.wave, max: poiSnap.poi.maxWaves })}</div><div class="fw-poi-sub">${t('world.enemies_left', { n: poiSnap.remaining })}</div>`;
    }
  }
}
