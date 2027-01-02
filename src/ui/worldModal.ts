import { t } from '../i18n';
import type { GameSimulation } from '../core/simulation';
import {
  DANGER_RINGS, formatCompassDir, getRingDef, getZoneAt,
  POIS_FOR_ASCENSION, TIER_LEVEL_STEP, toRomanTier
} from '../data/worldZones';
import { findNearestUnclearedPoi } from '../core/poiSystem';

/**
 * Threat Map, Supreme Boss Ascension Trial & Allied Fast-Travel Beacons Modal.
 */
export class WorldThreatModal {
  readonly el = document.createElement('div');
  private activeTab: 'threat' | 'beacons' = 'threat';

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
    const clearedList = this.sim.pois.pois.filter((q) => q.cleared).sort((a, b) => a.ring - b.ring);
    const beaconCount = 1 + clearedList.length;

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

    const tabs = document.createElement('div');
    tabs.className = 'fw-tree-tabs';
    for (const [id, lbl] of [
      ['threat', t('world.tab_threat')],
      ['beacons', t('world.tab_beacons', { n: beaconCount })]
    ] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `fw-tree-tab ${this.activeTab === id ? 'active' : ''}`;
      btn.textContent = lbl;
      btn.addEventListener('click', () => { this.activeTab = id; this.render(); });
      tabs.appendChild(btn);
    }

    card.append(head, tabs);
    if (this.activeTab === 'threat') this.renderThreatTab(card, p, tier);
    else this.renderBeaconsTab(card, p, clearedList);
    this.el.appendChild(card);
  }

  private renderThreatTab(card: HTMLElement, p: GameSimulation['player'], tier: number): void {
    const z = getZoneAt(p.x, p.y, tier);
    const cleared = this.sim.pois.clearedCount;
    const canChallenge = cleared >= POIS_FOR_ASCENSION;
    const bossActive = this.sim.ascension.active;
    const nearest = findNearestUnclearedPoi(this.sim.pois, p.x, p.y);
    const nextRoman = toRomanTier(tier + 1);
    const tierBonus = (tier - 1) * TIER_LEVEL_STEP;

    const ascCard = document.createElement('div');
    ascCard.className = `fw-asc-card ${canChallenge || bossActive ? 'ready' : ''}`;
    const pct = Math.min(100, Math.round((cleared / POIS_FOR_ASCENSION) * 100));
    ascCard.innerHTML = `<div class="fw-asc-top"><strong>${t('world.pois_cleared', { cur: cleared, req: POIS_FOR_ASCENSION })}</strong><span>${pct}%</span></div>
      <div class="fw-xp-track"><div class="fw-asc-fill" style="width:${pct}%"></div></div>
      <div class="fw-asc-desc">${t('world.ascend_desc')}</div>`;
    const ascBtn = document.createElement('button');
    ascBtn.type = 'button';
    ascBtn.className = `fw-btn small ${canChallenge && !bossActive ? 'primary' : ''}`;
    ascBtn.disabled = bossActive || !canChallenge;
    ascBtn.textContent = bossActive
      ? t('world.boss_active')
      : canChallenge
        ? t('world.challenge_boss', { t: nextRoman })
        : t('world.ascend_locked', { req: POIS_FOR_ASCENSION });
    ascBtn.addEventListener('click', () => {
      if (this.sim.startAscensionTrial()) this.onClose();
    });
    ascCard.appendChild(ascBtn);

    const nearBox = document.createElement('div');
    nearBox.className = 'fw-near-poi';
    nearBox.textContent = nearest
      ? t('world.nearest_poi', {
          name: t(`poi.${nearest.poi.kind}`),
          dist: (nearest.dist / 1000).toFixed(1),
          dir: formatCompassDir(nearest.angle)
        })
      : t('world.all_cleared');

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

    card.append(ascCard, nearBox, rHeading, list);
  }

  private renderBeaconsTab(card: HTMLElement, p: GameSimulation['player'], cleared: GameSimulation['pois']['pois']): void {
    const hint = document.createElement('div');
    hint.className = 'fw-beacon-hint';
    hint.textContent = t('world.beacon_hint');

    const list = document.createElement('div');
    list.className = 'fw-beacon-list';

    const addRow = (name: string, color: string, x: number, y: number, sub: string) => {
      const dist = Math.hypot(p.x - x, p.y - y);
      const isHere = dist < 350;
      const row = document.createElement('div');
      row.className = `fw-beacon-row ${isHere ? 'active' : ''}`;
      row.style.borderColor = color;
      row.innerHTML = `<i class="fw-ring-dot" style="background:${color}"></i>
        <div class="fw-ring-info"><strong>${name}</strong><span>${sub} · ${(dist / 1000).toFixed(1)} km</span></div>`;
      if (isHere) {
        const here = document.createElement('span');
        here.className = 'fw-here-pill';
        here.textContent = t('world.here');
        row.appendChild(here);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fw-btn small primary';
        btn.disabled = this.sim.mining.mission !== null;
        btn.textContent = t('world.teleport');
        btn.addEventListener('click', () => {
          if (this.sim.mining.mission !== null) return;
          this.sim.teleportTo(x, y, name);
          this.onSave();
          this.onClose();
        });
        row.appendChild(btn);
      }
      list.appendChild(row);
    };

    addRow(t('zone.safe'), '#68e2ff', 0, 0, '0E 0N');
    for (const poi of cleared) {
      const rDef = getRingDef(poi.ring);
      const coords = `${Math.round(poi.x / 10)}E ${Math.round(-poi.y / 10)}N`;
      addRow(t(`poi.${poi.kind}`), rDef.color, poi.x, poi.y, `${t(rDef.shortKey)} · ${coords}`);
    }

    card.append(hint, list);
  }
}
