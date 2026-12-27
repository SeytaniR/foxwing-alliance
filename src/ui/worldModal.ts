import { t } from '../i18n';
import type { GameSimulation } from '../core/simulation';
import {
  DANGER_RINGS, formatCompassDir, getZoneAt,
  POIS_FOR_ASCENSION, TIER_LEVEL_STEP, toRomanTier
} from '../data/worldZones';
import { findNearestUnclearedPoi } from '../core/poiSystem';

/**
 * Threat Map & Infinite World Ascension Modal.
 * Shows current World Tier (`Mundo I, II, III...`), cleared sectors progress,
 * nearest uncleared POI direction/distance, and all 5 concentric Danger Rings.
 */
export class WorldThreatModal {
  readonly el = document.createElement('div');

  constructor(
    private readonly sim: GameSimulation,
    private readonly onSave: () => void,
    private readonly onClose: () => void
  ) {
    this.el.className = 'fw-modal-bg';
    this.render();
  }

  private render(): void {
    this.el.innerHTML = '';
    const p = this.sim.player;
    const tier = this.sim.worldTier;
    const z = getZoneAt(p.x, p.y, tier);
    const cleared = this.sim.pois.clearedCount;
    const canAscend = cleared >= POIS_FOR_ASCENSION;
    const nearest = findNearestUnclearedPoi(this.sim.pois, p.x, p.y);
    const nextRoman = toRomanTier(tier + 1);
    const tierBonus = (tier - 1) * TIER_LEVEL_STEP;

    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal fw-world-modal';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div class="fw-world-head"><div class="fw-modal-title">${t('world.title')}</div><span class="fw-tier-badge">${t('world.tier_label', { t: toRomanTier(tier) })}</span></div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t('settings.close');
    closeBtn.addEventListener('click', () => this.onClose());
    head.appendChild(closeBtn);

    const ascCard = document.createElement('div');
    ascCard.className = `fw-asc-card ${canAscend ? 'ready' : ''}`;
    const pct = Math.min(100, Math.round((cleared / POIS_FOR_ASCENSION) * 100));
    ascCard.innerHTML = `<div class="fw-asc-top"><strong>${t('world.pois_cleared', { cur: cleared, req: POIS_FOR_ASCENSION })}</strong><span>${pct}%</span></div>
      <div class="fw-xp-track"><div class="fw-asc-fill" style="width:${pct}%"></div></div>
      <div class="fw-asc-desc">${t('world.ascend_desc')}</div>`;
    const ascBtn = document.createElement('button');
    ascBtn.type = 'button';
    ascBtn.className = `fw-btn small ${canAscend ? 'primary' : ''}`;
    ascBtn.disabled = !canAscend;
    ascBtn.textContent = canAscend
      ? t('world.ascend_btn', { t: nextRoman })
      : t('world.ascend_locked', { req: POIS_FOR_ASCENSION });
    ascBtn.addEventListener('click', () => {
      this.sim.ascendWorldTier();
      this.onSave();
      this.onClose();
    });
    ascCard.appendChild(ascBtn);

    const nearBox = document.createElement('div');
    nearBox.className = 'fw-near-poi';
    if (nearest) {
      const distKm = (nearest.dist / 1000).toFixed(1);
      const dir = formatCompassDir(nearest.angle);
      nearBox.textContent = t('world.nearest_poi', {
        name: t(`poi.${nearest.poi.kind}`), dist: distKm, dir
      });
    } else {
      nearBox.textContent = t('world.all_cleared');
    }

    const rHeading = document.createElement('div');
    rHeading.className = 'fw-modal-skills-title';
    rHeading.textContent = t('world.rings_heading');

    const list = document.createElement('div');
    list.className = 'fw-ring-list';

    const safeRow = document.createElement('div');
    safeRow.className = `fw-ring-row ${z.isSafe ? 'active' : ''}`;
    safeRow.style.borderColor = '#68e2ff';
    safeRow.innerHTML = `<i class="fw-ring-dot" style="background:#68e2ff"></i><div class="fw-ring-info"><strong>${t('zone.safe')}</strong><span>0.0 – 0.9 km</span></div><span class="fw-ring-lvl">${z.isSafe ? t('world.here') : '—'}</span>`;
    list.appendChild(safeRow);

    for (const r of DANGER_RINGS) {
      const isHere = !z.isSafe && z.ring === r.id;
      const row = document.createElement('div');
      row.className = `fw-ring-row ${isHere ? 'active' : ''}`;
      row.style.borderColor = r.color;
      row.innerHTML = `<i class="fw-ring-dot" style="background:${r.color}"></i>
        <div class="fw-ring-info"><strong>${t(r.key)}</strong><span>${(r.minDist / 1000).toFixed(1)} – ${(r.maxDist / 1000).toFixed(0)} km</span></div>
        <div class="fw-ring-right"><span class="fw-ring-lvl" style="color:${r.color}">Nv. ${r.baseMinLvl + tierBonus}–${r.baseMaxLvl + tierBonus}</span>${isHere ? `<span class="fw-here-pill">${t('world.here')}</span>` : ''}</div>`;
      list.appendChild(row);
    }

    card.append(head, ascCard, nearBox, rHeading, list);
    this.el.appendChild(card);
  }
}
