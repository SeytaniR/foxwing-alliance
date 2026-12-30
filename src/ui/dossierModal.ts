import type { GameSimulation } from '../core/simulation';
import {
  claimAllDossierRewards,
  countClaimableDossier,
  countDiscoveredDossier,
  isDossierClaimable,
  isDossierDiscovered
} from '../core/dossierSystem';
import { getDossierEntries, type DossierEntry } from '../data/dossierData';
import { countClaimableMeta } from '../data/metaMissions';
import { t } from '../i18n';
import type { SpriteBank } from '../render/spriteBaker';
import { renderDossierLeftPage, renderDossierRightPage, type DossierFilter } from './dossierPages';
import { claimAllMetaRewards, renderMetaBookView, type MetaFilter } from './metaMissionsModal';

declare const __APP_VERSION__: string;

type BookSection = 'dossier' | 'meta';

/**
 * Unified Open-Book Classified Archive modal ("Arquivo da Aliança").
 * Hosts both the Threat Dossier (two-page leather-and-parchment intelligence report)
 * and the procedural "Metas de Caça" bounty ledger under raised brass bookmark tabs.
 * Strictly zero emojis.
 */
export function createDossierModal(
  sim: GameSimulation,
  sprites: SpriteBank,
  onChanged: () => void,
  onClose: () => void
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'fw-modal-bg fw-book-backdrop';
  const shell = document.createElement('div');
  shell.className = 'fw-book-shell';

  let section: BookSection =
    countClaimableDossier(sim) === 0 && countClaimableMeta(sim.meta) > 0 ? 'meta' : 'dossier';
  let dossierFilter: DossierFilter = 'all';
  let metaFilter: MetaFilter = 'all';
  let selectedId = '';
  let lastRenderedId = '';
  let lastFilter: DossierFilter = 'all';
  let currentList: DossierEntry[] = [];

  const handleClose = () => {
    window.removeEventListener('keydown', handleKeyDown);
    onClose();
  };

  const flipPage = (dir: -1 | 1) => {
    if (currentList.length <= 1) return;
    const idx = Math.max(0, currentList.findIndex((e) => e.id === selectedId));
    const next = (idx + dir + currentList.length) % currentList.length;
    selectedId = currentList[next].id;
    render(true);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!backdrop.isConnected) { window.removeEventListener('keydown', handleKeyDown); return; }
    if (e.key === 'Escape') { e.preventDefault(); handleClose(); return; }
    if (section === 'dossier' && currentList.length > 1) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); flipPage(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); flipPage(1); }
    }
  };

  const render = (scrollMobileTop: boolean) => {
    const prevIndexScroll = lastFilter === dossierFilter
      ? (shell.querySelector('.fw-index-list')?.scrollTop ?? 0)
      : 0;
    lastFilter = dossierFilter;

    const allEntries = getDossierEntries(sim.heroId);
    const discCount = countDiscoveredDossier(sim);
    const dossierClaimable = countClaimableDossier(sim);
    const metaClaimable = countClaimableMeta(sim.meta);
    const totalCount = allEntries.length;
    const pct = totalCount > 0 ? Math.round((discCount / totalCount) * 100) : 0;
    const activeClaimable = section === 'dossier' ? dossierClaimable : metaClaimable;

    shell.innerHTML = `
      <header class="fw-book-header">
        <div class="fw-book-title-wrap">
          <img class="fw-dos-emblem" src="assets/dossier/dossier_emblem.png?v=${__APP_VERSION__}" alt="" />
          <div class="fw-book-title-meta">
            <div class="fw-book-serial">${t('dossier.book_serial')}</div>
            <div class="fw-book-title">${t('dossier.book_title')}</div>
            <div class="fw-book-prog">
              <div class="fw-meta-bar"><i style="width:${pct}%"></i></div>
              <span>${t('dossier.progress', { cur: discCount, tot: totalCount })}</span>
            </div>
          </div>
        </div>
        <nav class="fw-book-bookmarks" aria-label="${t('dossier.book_title')}">
          <button type="button" class="fw-book-tab${section === 'dossier' ? ' active' : ''}" data-section="dossier">
            <span>${t('dossier.section_dossier')}</span>
            ${dossierClaimable > 0 ? '<span class="fw-book-tab-badge">!</span>' : ''}
          </button>
          <button type="button" class="fw-book-tab${section === 'meta' ? ' active' : ''}" data-section="meta">
            <span>${t('dossier.section_meta')}</span>
            ${metaClaimable > 0 ? '<span class="fw-book-tab-badge">!</span>' : ''}
          </button>
        </nav>
        <div class="fw-book-head-actions">
          ${activeClaimable > 0 ? `<button type="button" class="fw-btn small fw-meta-claim" data-claim-all="1">${t('dossier.claim_all', { n: activeClaimable })}</button>` : ''}
          <button type="button" class="fw-btn small fw-book-close" data-close="1">${t('settings.close')}</button>
        </div>
      </header>
      <div class="fw-book-body"></div>
    `;

    shell.querySelector('[data-close="1"]')?.addEventListener('click', handleClose);
    shell.querySelector('[data-claim-all="1"]')?.addEventListener('click', () => {
      const n = section === 'dossier' ? claimAllDossierRewards(sim) : claimAllMetaRewards(sim);
      if (n > 0) { onChanged(); render(false); }
    });
    shell.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((b) => {
      b.addEventListener('click', () => {
        const next = b.dataset.section as BookSection;
        if (next && next !== section) { section = next; render(false); }
      });
    });

    const bodyEl = shell.querySelector('.fw-book-body') as HTMLElement;
    if (section === 'meta') {
      const ledger = document.createElement('div');
      renderMetaBookView(ledger, sim, sprites, metaFilter, {
        onFilter: (f) => { metaFilter = f; render(false); },
        onChanged: () => { onChanged(); render(false); },
        onInspectEnemy: (kind) => {
          section = 'dossier';
          dossierFilter = 'all';
          selectedId = `enemy:${kind}`;
          render(true);
        }
      });
      bodyEl.appendChild(ledger);
      return;
    }

    const list = allEntries
      .filter((e) => dossierFilter === 'all' || e.category === dossierFilter)
      .sort((a, b) => {
        const ca = isDossierClaimable(sim.dossier, a.id) ? 1 : 0;
        const cb = isDossierClaimable(sim.dossier, b.id) ? 1 : 0;
        if (ca !== cb) return cb - ca;
        const da = isDossierDiscovered(sim.dossier, a.id) ? 1 : 0;
        const db = isDossierDiscovered(sim.dossier, b.id) ? 1 : 0;
        if (da !== db) return db - da;
        return b.prestige - a.prestige;
      });
    currentList = list;

    if (!list.some((e) => e.id === selectedId)) {
      selectedId = list.find((e) => isDossierDiscovered(sim.dossier, e.id))?.id ?? list[0]?.id ?? '';
    }
    const selIdx = Math.max(0, list.findIndex((e) => e.id === selectedId));
    const selected = list[selIdx];
    const isFlip = lastRenderedId !== '' && lastRenderedId !== selectedId;
    lastRenderedId = selectedId;

    const tabs: Array<{ id: DossierFilter; label: string }> = [
      { id: 'all', label: t('dossier.tab_all') },
      { id: 'enemies', label: t('dossier.tab_enemies') },
      { id: 'bosses', label: t('dossier.tab_bosses') },
      { id: 'mega_bosses', label: t('dossier.tab_mega_bosses') },
      { id: 'rivals', label: t('dossier.tab_rivals') },
      { id: 'hazards', label: t('dossier.tab_hazards') }
    ];

    const spread = document.createElement('div');
    spread.className = 'fw-book-spread';
    if (selected) {
      const spine = document.createElement('div');
      spine.className = 'fw-book-spine';
      spine.innerHTML = '<span></span><span></span><span></span>';
      spread.append(
        renderDossierLeftPage(sim, sprites, selected, selIdx, list.length, isFlip, flipPage),
        spine,
        renderDossierRightPage(sim, sprites, selected, list, dossierFilter, selectedId, tabs, isFlip, {
          onChanged,
          onRender: render,
          onSelect: (id) => { selectedId = id; render(true); },
          onFilter: (f) => { dossierFilter = f; render(false); },
          onJumpMeta: () => { section = 'meta'; render(false); }
        })
      );
    }
    bodyEl.appendChild(spread);

    const newIdxList = spread.querySelector('.fw-index-list') as HTMLElement | null;
    if (newIdxList && prevIndexScroll > 0) newIdxList.scrollTop = prevIndexScroll;
    if (scrollMobileTop && window.innerWidth <= 760) spread.scrollTop = 0;
  };

  render(false);
  backdrop.appendChild(shell);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) handleClose(); });
  window.addEventListener('keydown', handleKeyDown);
  return backdrop;
}
