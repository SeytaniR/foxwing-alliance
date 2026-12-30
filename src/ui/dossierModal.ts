import type { GameSimulation } from '../core/simulation';
import {
  claimAllDossierRewards,
  claimDossierEntry,
  countClaimableDossier,
  countDiscoveredDossier,
  isDossierClaimable,
  isDossierDiscovered
} from '../core/dossierSystem';
import {
  getDossierEntries,
  PRESTIGE_META,
  REBEL_DOSSIER_BUILD,
  type DossierCategory,
  type DossierEntry,
  type DossierPrestige
} from '../data/dossierData';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { getHeroDef } from '../data/heroes';
import { ITEMS } from '../data/items';
import { hasKey, t } from '../i18n';
import type { SpriteBank } from '../render/spriteBaker';

declare const __APP_VERSION__: string;

type DossierFilter = 'all' | DossierCategory;

function buildCornerOrnament(prestige: DossierPrestige): string {
  if (prestige < 3) return '';
  const color = PRESTIGE_META[prestige].color;
  const strokeW = prestige === 5 ? 2 : 1.5;
  const crown = prestige >= 4
    ? `<svg class="fw-dos-orn-top" viewBox="0 0 64 14" aria-hidden="true"><path d="M4 11 L20 11 L32 2 L44 11 L60 11" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="7" r="2.2" fill="${color}"/></svg>`
    : '';
  const c = (cls: string) =>
    `<svg class="fw-dos-corner ${cls}" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 16 L2 4 Q2 2 4 2 L16 2" fill="none" stroke="${color}" stroke-width="${strokeW}"/><circle cx="4.5" cy="4.5" r="1.4" fill="${color}"/></svg>`;
  return `${crown}${c('tl')}${c('tr')}${c('bl')}${c('br')}`;
}

function makeVisualEl(entry: DossierEntry, sprites: SpriteBank, size: number, locked: boolean): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = `fw-dos-art${locked ? ' locked' : ''}`;
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;

  if (entry.visual.kind === 'img') {
    const img = document.createElement('img');
    img.src = entry.visual.src;
    img.alt = locked ? t('dossier.unknown_name') : t(entry.nameKey);
    img.loading = 'lazy';
    img.onerror = () => {
      img.onerror = null;
      img.src = `assets/dossier/dossier_emblem.png?v=${__APP_VERSION__}`;
    };
    wrap.appendChild(img);
    return wrap;
  }

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  if (entry.visual.kind === 'rebel_plane') {
    const baked = sprites.bakeAircraft(REBEL_DOSSIER_BUILD);
    const pad = size * 0.08;
    ctx.drawImage(baked.canvas, pad, pad, size - pad * 2, size - pad * 2);
  } else {
    const drawLayer = (key: string) => {
      if (!sprites.isReady(key)) return;
      const src = sprites.images[key];
      const sc = Math.min((size * 0.88) / src.width, (size * 0.88) / src.height);
      const dw = src.width * sc;
      const dh = src.height * sc;
      ctx.drawImage(src, (size - dw) * 0.5, (size - dh) * 0.5, dw, dh);
    };
    drawLayer(entry.visual.key);
    if (entry.visual.overlayKey) drawLayer(entry.visual.overlayKey);
  }
  wrap.appendChild(c);
  return wrap;
}

function resolveText(key: string, fallbackKey: string): string {
  return hasKey(key) ? t(key) : t(fallbackKey);
}

/**
 * Automatic Threat Dossier ("Bestiário") modal with 5-tier prestige borders,
 * silhouette mystery entries, survival tips, discovery rewards, and zero emojis.
 */
export function createDossierModal(
  sim: GameSimulation,
  sprites: SpriteBank,
  onChanged: () => void,
  onClose: () => void
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'fw-modal-bg';
  const shell = document.createElement('div');
  shell.className = 'fw-panel fw-dos-shell';

  let filter: DossierFilter = 'all';
  let selectedId = '';

  const renderInspector = (entry: DossierEntry | undefined, container: HTMLElement) => {
    container.innerHTML = '';
    if (!entry) {
      container.className = 'fw-dos-inspector empty';
      container.textContent = t('dossier.select_hint');
      return;
    }
    const unlocked = isDossierDiscovered(sim.dossier, entry.id);
    const claimable = isDossierClaimable(sim.dossier, entry.id);
    const claimed = !!sim.dossier.claimed[entry.id];
    const pMeta = PRESTIGE_META[entry.prestige];
    container.className = `fw-dos-inspector prestige-${entry.prestige}${unlocked ? '' : ' locked'}`;
    container.innerHTML = buildCornerOrnament(unlocked ? entry.prestige : 1);

    const artWrap = document.createElement('div');
    artWrap.className = 'fw-dos-insp-art';
    artWrap.appendChild(makeVisualEl(entry, sprites, 92, !unlocked));

    const body = document.createElement('div');
    body.className = 'fw-dos-insp-body';

    const fbKind = entry.fallbackKind ?? 'enemy';
    const title = unlocked ? t(entry.nameKey) : t('dossier.unknown_name');
    const desc = unlocked
      ? resolveText(entry.descKey, `dossier.fallback.${fbKind}.desc`)
      : t('dossier.unknown_desc');
    const tip = unlocked
      ? resolveText(entry.tipKey, `dossier.fallback.${fbKind}.tip`)
      : t('dossier.unknown_tip');

    let extraTag = '';
    if (unlocked && entry.enemyKind) {
      const a = ENEMY_ARCHETYPES[entry.enemyKind];
      extraTag = a.isGround
        ? `<span class="fw-dos-stat">${a.maxPips ?? a.maxHp} HP</span>`
        : `<span class="fw-dos-stat">${a.maxHp.toLocaleString()} HP</span>`;
    } else if (unlocked && entry.heroId) {
      const h = getHeroDef(entry.heroId);
      extraTag = `<span class="fw-dos-stat">${t(h.roleKey)}</span>`;
    }

    const itemsHtml = entry.reward.items.map((it) =>
      `<span class="fw-meta-chip"><img src="${ITEMS[it.id].icon}" alt="" />x${it.qty}</span>`
    ).join('');

    body.innerHTML = `
      <div class="fw-dos-insp-head">
        <strong>${title}</strong>
        <span class="fw-dos-prestige-tag p${entry.prestige}">${t(pMeta.labelKey)}</span>
        ${extraTag}
      </div>
      <p class="fw-dos-desc">${desc}</p>
      <div class="fw-dos-tip"><span>${t('dossier.tip_label')}:</span> ${tip}</div>
      <div class="fw-dos-insp-foot">
        <div class="fw-meta-rewards">
          <span class="fw-meta-chip rivet"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" />+${entry.reward.rivets}</span>
          <span class="fw-meta-chip xp">+${entry.reward.xp} ${t('dossier.xp_label')}</span>
          ${itemsHtml}
        </div>
        <div class="fw-dos-insp-act"></div>
      </div>
    `;

    const actSlot = body.querySelector('.fw-dos-insp-act')!;
    if (claimable) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fw-btn small fw-meta-claim';
      btn.textContent = t('dossier.claim');
      btn.addEventListener('click', () => {
        if (claimDossierEntry(sim, entry.id)) { onChanged(); render(); }
      });
      actSlot.appendChild(btn);
    } else if (claimed) {
      const tag = document.createElement('span');
      tag.className = 'fw-dos-status done';
      tag.textContent = t('dossier.claimed');
      actSlot.appendChild(tag);
    } else {
      const tag = document.createElement('span');
      tag.className = 'fw-dos-status';
      tag.textContent = t('dossier.unknown_tag');
      actSlot.appendChild(tag);
    }

    container.append(artWrap, body);
  };

  const render = () => {
    const allEntries = getDossierEntries(sim.heroId);
    const discCount = countDiscoveredDossier(sim);
    const claimableCount = countClaimableDossier(sim);
    const totalCount = allEntries.length;
    const pct = totalCount > 0 ? Math.round((discCount / totalCount) * 100) : 0;

    const list = allEntries
      .filter((e) => filter === 'all' || e.category === filter)
      .sort((a, b) => {
        const ca = isDossierClaimable(sim.dossier, a.id) ? 1 : 0;
        const cb = isDossierClaimable(sim.dossier, b.id) ? 1 : 0;
        if (ca !== cb) return cb - ca;
        const da = isDossierDiscovered(sim.dossier, a.id) ? 1 : 0;
        const db = isDossierDiscovered(sim.dossier, b.id) ? 1 : 0;
        if (da !== db) return db - da;
        return b.prestige - a.prestige;
      });

    if (!list.some((e) => e.id === selectedId)) {
      selectedId = list.find((e) => isDossierDiscovered(sim.dossier, e.id))?.id ?? list[0]?.id ?? '';
    }
    const selected = list.find((e) => e.id === selectedId);

    const tabs: Array<{ id: DossierFilter; label: string }> = [
      { id: 'all', label: t('dossier.tab_all') },
      { id: 'enemies', label: t('dossier.tab_enemies') },
      { id: 'bosses', label: t('dossier.tab_bosses') },
      { id: 'mega_bosses', label: t('dossier.tab_mega_bosses') },
      { id: 'rivals', label: t('dossier.tab_rivals') },
      { id: 'hazards', label: t('dossier.tab_hazards') }
    ];

    shell.innerHTML = `
      <div class="fw-modal-head fw-dos-head">
        <div class="fw-dos-title-wrap">
          <img class="fw-dos-emblem" src="assets/dossier/dossier_emblem.png?v=${__APP_VERSION__}" alt="" />
          <div>
            <div class="fw-modal-title">${t('dossier.title')}</div>
            <div class="fw-helper-text">${t('dossier.subtitle')}</div>
            <div class="fw-dos-prog">
              <div class="fw-meta-bar"><i style="width:${pct}%"></i></div>
              <span>${t('dossier.progress', { cur: discCount, tot: totalCount })}</span>
            </div>
          </div>
        </div>
        <div class="fw-modal-head-actions">
          ${claimableCount > 0 ? `<button type="button" class="fw-btn small fw-meta-claim" data-claim-all="1">${t('dossier.claim_all', { n: claimableCount })}</button>` : ''}
          <button type="button" class="fw-btn small" data-close="1">${t('settings.close')}</button>
        </div>
      </div>
      <div class="fw-dos-tabs">
        ${tabs.map((tb) => `<button type="button" class="fw-btn small${filter === tb.id ? ' primary' : ''}" data-tab="${tb.id}">${tb.label}</button>`).join('')}
      </div>
      <div class="fw-dos-inspector"></div>
      <div class="fw-dos-grid"></div>
    `;

    shell.querySelector('[data-close="1"]')?.addEventListener('click', onClose);
    shell.querySelector('[data-claim-all="1"]')?.addEventListener('click', () => {
      if (claimAllDossierRewards(sim) > 0) { onChanged(); render(); }
    });
    shell.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => { filter = (b.dataset.tab as DossierFilter) || 'all'; render(); });
    });

    const inspEl = shell.querySelector('.fw-dos-inspector') as HTMLElement;
    renderInspector(selected, inspEl);

    const grid = shell.querySelector('.fw-dos-grid') as HTMLElement;
    for (const entry of list) {
      const unlocked = isDossierDiscovered(sim.dossier, entry.id);
      const claimable = isDossierClaimable(sim.dossier, entry.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `fw-dos-card prestige-${entry.prestige}${unlocked ? ' unlocked' : ' locked'}${entry.id === selectedId ? ' selected' : ''}${claimable ? ' claimable' : ''}`;
      card.innerHTML = `${buildCornerOrnament(unlocked ? entry.prestige : 1)}${claimable ? '<span class="fw-dos-alert">!</span>' : ''}`;

      card.appendChild(makeVisualEl(entry, sprites, 64, !unlocked));
      const meta = document.createElement('div');
      meta.className = 'fw-dos-card-meta';
      meta.innerHTML = `
        <div class="fw-dos-card-name">${unlocked ? t(entry.nameKey) : t('dossier.unknown_name')}</div>
        <div class="fw-dos-card-sub p${entry.prestige}">${unlocked ? t(PRESTIGE_META[entry.prestige].labelKey).split(' · ')[0] : t('dossier.unknown_tag')}</div>
      `;
      card.appendChild(meta);
      card.addEventListener('click', () => { selectedId = entry.id; render(); });
      grid.appendChild(card);
    }
  };

  render();
  backdrop.appendChild(shell);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) onClose(); });
  return backdrop;
}
