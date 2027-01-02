import { t } from '../i18n';
import type { GameSimulation } from '../core/simulation';
import { DANGER_RINGS, formatCompassDir, getRingDef, getZoneAt, toRomanTier } from '../data/worldZones';
import { findNearestUnclearedPoi } from '../core/poiSystem';

/**
 * Dedicated Forward-Base Teleport Panel: filter by Danger Ring (1..5),
 * inspect coordinates/services/distance, and warp instantly (unless locked by a mining mission).
 */
export function createTeleportModal(
  sim: GameSimulation,
  onAfterTeleport: () => void,
  onClose: () => void
): HTMLElement {
  const bg = document.createElement('div');
  bg.className = 'fw-modal-bg';
  let ringFilter: number | 'all' = 'all';

  const render = () => {
    bg.innerHTML = '';
    const p = sim.player;
    const locked = sim.mining.mission !== null;
    const allCleared = sim.pois.pois.filter((q) => q.cleared);
    const countsByRing = new Map<number, number>();
    for (const q of allCleared) countsByRing.set(q.ring, (countsByRing.get(q.ring) ?? 0) + 1);

    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal fw-tp-modal';

    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div class="fw-world-head">
      <div class="fw-modal-title">${t('teleport.title')}</div>
      <span class="fw-tier-badge">${t('teleport.count_badge', { tier: toRomanTier(sim.worldTier), n: allCleared.length })}</span>
    </div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fw-btn small';
    closeBtn.textContent = t('settings.close');
    closeBtn.addEventListener('click', () => onClose());
    head.appendChild(closeBtn);
    card.appendChild(head);

    const banner = document.createElement('div');
    banner.className = locked ? 'fw-tp-banner locked' : 'fw-tp-banner';
    banner.textContent = t(locked ? 'teleport.locked_mission' : 'teleport.hint');
    card.appendChild(banner);

    const filters = document.createElement('div');
    filters.className = 'fw-tp-filters';
    const addFilterBtn = (val: number | 'all', label: string, count: number, color?: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const emptyCls = val !== 'all' && count === 0 ? ' empty' : '';
      btn.className = `fw-tp-pill${ringFilter === val ? ' active' : ''}${emptyCls}`;
      btn.innerHTML = `${color ? `<i class="fw-ring-dot" style="background:${color}"></i>` : ''}<span>${label}</span>`;
      btn.addEventListener('click', () => { ringFilter = val; render(); });
      filters.appendChild(btn);
    };
    addFilterBtn('all', t('teleport.filter_all', { n: 1 + allCleared.length }), 1 + allCleared.length);
    for (const r of DANGER_RINGS) {
      const k = countsByRing.get(r.id) ?? 0;
      addFilterBtn(r.id, t('teleport.filter_ring', { r: r.id, n: k }), k, r.color);
    }
    card.appendChild(filters);

    const list = document.createElement('div');
    list.className = 'fw-tp-list';

    const addDestination = (opts: {
      name: string;
      color: string;
      x: number;
      y: number;
      hereRadius: number;
      tag: string;
      meta: string;
      services: string;
    }) => {
      const dist = Math.hypot(p.x - opts.x, p.y - opts.y);
      const isHere = dist < opts.hereRadius;
      const row = document.createElement('div');
      row.className = `fw-tp-card${isHere ? ' active' : ''}`;
      row.style.borderColor = opts.color;
      row.innerHTML = `<i class="fw-ring-dot" style="background:${opts.color}"></i>
        <div class="fw-tp-info">
          <div class="fw-tp-top"><strong>${opts.name}</strong><span class="fw-tp-tag" style="border-color:${opts.color};color:${opts.color}">${opts.tag}</span></div>
          <span class="fw-tp-meta">${opts.meta} · ${(dist / 1000).toFixed(1)} km</span>
          <span class="fw-tp-services">${opts.services}</span>
        </div>`;
      if (isHere) {
        const here = document.createElement('span');
        here.className = 'fw-here-pill';
        here.textContent = t('world.here');
        row.appendChild(here);
      } else {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'fw-btn small primary fw-tp-go';
        go.disabled = locked;
        go.textContent = t('teleport.go');
        go.addEventListener('click', () => {
          if (sim.mining.mission !== null) return;
          sim.teleportTo(opts.x, opts.y, opts.name);
          onAfterTeleport();
          onClose();
        });
        row.appendChild(go);
      }
      list.appendChild(row);
    };

    if (ringFilter === 'all') {
      addDestination({
        name: t('zone.safe'),
        color: '#68e2ff',
        x: 0,
        y: 0,
        hereRadius: 380,
        tag: t('zone.safe_short'),
        meta: '0E 0N',
        services: t('teleport.base_services')
      });
    }

    const filtered = allCleared
      .filter((q) => ringFilter === 'all' || q.ring === ringFilter)
      .sort((a, b) => a.ring - b.ring || Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(p.x - b.x, p.y - b.y));

    for (const poi of filtered) {
      const rDef = getRingDef(poi.ring);
      const z = getZoneAt(poi.x, poi.y, sim.worldTier);
      const coords = `${Math.round(poi.x / 10)}E ${Math.round(-poi.y / 10)}N`;
      addDestination({
        name: t('teleport.outpost_name', { name: t(`poi.${poi.kind}`) }),
        color: rDef.color,
        x: poi.x,
        y: poi.y,
        hereRadius: 350,
        tag: t('teleport.ring_tag', { r: rDef.id, name: t(rDef.shortKey) }),
        meta: `${coords} · ${t('hud.lvl_short', { n: z.enemyLevel })}`,
        services: t('teleport.outpost_services')
      });
    }

    if (filtered.length === 0) {
      const targetRing = ringFilter === 'all' ? undefined : ringFilter;
      const nearest = findNearestUnclearedPoi(sim.pois, p.x, p.y, targetRing);
      const empty = document.createElement('div');
      empty.className = 'fw-tp-empty';
      const nearText = nearest
        ? t('teleport.nearest_ring_poi', {
            name: t(`poi.${nearest.poi.kind}`),
            dist: (nearest.dist / 1000).toFixed(1),
            dir: formatCompassDir(nearest.angle)
          })
        : t('teleport.ring_all_cleared');
      empty.innerHTML = `<p>${t('teleport.empty_hint')}</p><div class="fw-tp-nearest">${nearText}</div>`;
      list.appendChild(empty);
    }

    card.appendChild(list);
    bg.appendChild(card);
  };

  render();
  return bg;
}
