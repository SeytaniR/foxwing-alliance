import type { GameSimulation } from '../core/simulation';
import {
  claimDossierEntry,
  claimMetaForEntry,
  hasEntryMeta,
  isDossierClaimable,
  isDossierDiscovered,
  isEntryMetaClaimable
} from '../core/dossierSystem';
import { PRESTIGE_META, type DossierCategory, type DossierEntry } from '../data/dossierData';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { getHeroDef } from '../data/heroes';
import { ITEMS } from '../data/items';
import { getMetaReward, getMetaTarget } from '../data/metaMissions';
import { hasKey, t } from '../i18n';
import type { SpriteBank } from '../render/spriteBaker';
import {
  buildBlueprintReticleSvg,
  buildPrestigeOrnament,
  buildRubberStamp,
  formatArchiveNum,
  makeSpecimenEl
} from './dossierVisuals';

declare const __APP_VERSION__: string;

export type DossierFilter = 'all' | DossierCategory;

function resolveText(key: string, fallbackKey: string): string {
  return hasKey(key) ? t(key) : t(fallbackKey);
}

/** Renders the left aged-parchment page: folio strip, rubber stamp, hero specimen plate, title, and page-flip footer. */
export function renderDossierLeftPage(
  sim: GameSimulation,
  sprites: SpriteBank,
  entry: DossierEntry,
  idx: number,
  total: number,
  isFlip: boolean,
  onFlip: (dir: -1 | 1) => void
): HTMLElement {
  const page = document.createElement('section');
  page.className = `fw-book-page left${isFlip ? ' flipping' : ''}`;
  const unlocked = isDossierDiscovered(sim.dossier, entry.id);
  const claimed = !!sim.dossier.claimed[entry.id];
  const pMeta = PRESTIGE_META[entry.prestige];
  const stampHtml = !unlocked
    ? buildRubberStamp(t('dossier.stamp_secret'), 'secret')
    : buildRubberStamp(t(claimed ? 'dossier.stamp_claimed' : 'dossier.stamp_logged'), claimed ? 'claimed' : 'logged');

  const title = unlocked ? t(entry.nameKey) : t('dossier.unknown_name');
  const plateSize = window.innerWidth <= 760 ? 132 : 176;

  let statsHtml = '';
  if (unlocked && entry.enemyKind) {
    const a = ENEMY_ARCHETYPES[entry.enemyKind];
    const hpStr = a.isGround ? `${a.maxPips ?? a.maxHp} HP` : `${a.maxHp.toLocaleString()} HP`;
    const domStr = t(a.isGround ? 'dossier.domain_ground' : 'dossier.domain_air');
    statsHtml = `<span class="fw-book-stat">${hpStr}</span><span class="fw-book-stat">${domStr}</span>`;
  } else if (unlocked && entry.heroId) {
    const h = getHeroDef(entry.heroId);
    statsHtml = `<span class="fw-book-stat">${t(h.roleKey)}</span><span class="fw-book-stat">${t(`species.${h.species}`)}</span>`;
  }

  page.innerHTML = `
    <div class="fw-book-folio">
      <span class="fw-book-file-code">${t('dossier.file_code', { num: formatArchiveNum(idx + 1), tot: formatArchiveNum(total) })}</span>
      <span class="fw-book-cat-tag">${t(`dossier.tab_${entry.category}`)}</span>
      ${stampHtml}
    </div>
    <div class="fw-book-plate-wrap">
      <div class="fw-book-plate prestige-${entry.prestige}${unlocked ? ' unlocked' : ' locked'}">
        ${buildPrestigeOrnament(entry.prestige, unlocked)}
        ${buildBlueprintReticleSvg()}
        <div class="fw-book-plate-art"></div>
        ${unlocked ? '' : `<div class="fw-plate-secret-stamp">${buildRubberStamp(t('dossier.stamp_secret'), 'secret')}</div>`}
      </div>
    </div>
    <div class="fw-book-subject">
      <h2 class="fw-book-subject-name${unlocked ? '' : ' locked'}">${title}</h2>
      <div class="fw-book-rule"></div>
      <div class="fw-book-subject-meta">
        <span class="fw-dos-prestige-tag p${entry.prestige}">${t(pMeta.labelKey)}</span>
        ${statsHtml}
      </div>
    </div>
    <div class="fw-book-pager">
      <button type="button" class="fw-pager-btn" data-page="-1"${total <= 1 ? ' disabled' : ''}>&lsaquo; ${t('dossier.page_prev')}</button>
      <span class="fw-pager-count">${t('dossier.page_counter', { cur: formatArchiveNum(idx + 1), tot: formatArchiveNum(total) })}</span>
      <button type="button" class="fw-pager-btn" data-page="1"${total <= 1 ? ' disabled' : ''}>${t('dossier.page_next')} &rsaquo;</button>
    </div>
  `;

  page.querySelector('.fw-book-plate-art')!.appendChild(makeSpecimenEl(entry.visual, title, sprites, plateSize, !unlocked));
  page.querySelector('[data-page="-1"]')?.addEventListener('click', () => onFlip(-1));
  page.querySelector('[data-page="1"]')?.addEventListener('click', () => onFlip(1));
  return page;
}

function buildMetaBoxHtml(sim: GameSimulation, entry: DossierEntry, unlocked: boolean): string {
  if (!hasEntryMeta(entry) || !entry.enemyKind) return '';
  if (!unlocked) {
    return `
      <div class="fw-meta-box locked">
        <div class="fw-meta-box-top"><span>${t('dossier.meta_locked_title')}</span></div>
        <p class="fw-meta-locked-desc">${t('dossier.meta_locked_desc')}</p>
      </div>
    `;
  }
  const k = entry.enemyKind;
  const claimedTier = sim.meta.claimed[k] ?? 0;
  const kills = sim.meta.kills[k] ?? 0;
  const target = getMetaTarget(claimedTier);
  const pct = Math.min(100, Math.round((kills / target) * 100));
  const ready = kills >= target;
  const rwd = getMetaReward(k, claimedTier);
  const mItems = rwd.items.map((it) => `<span class="fw-meta-chip"><img src="${ITEMS[it.id].icon}" alt="" />x${it.qty}</span>`).join('');
  return `
    <div class="fw-meta-box${ready ? ' ready' : ''}">
      <div class="fw-meta-box-top">
        <span>${t('dossier.meta_box_title', { m: claimedTier + 1, n: target.toLocaleString() })}</span>
        <strong>${kills.toLocaleString()} / ${target.toLocaleString()}</strong>
      </div>
      <div class="fw-meta-track-bar"><i style="width:${pct}%"></i></div>
      <div class="fw-meta-box-bot">
        <div class="fw-meta-rewards">
          <span class="fw-meta-chip rivet"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" />+${rwd.rivets.toLocaleString()}</span>
          <span class="fw-meta-chip xp">+${rwd.xp.toLocaleString()} ${t('dossier.xp_label')}</span>
          ${mItems}
        </div>
        ${ready
          ? `<button type="button" class="fw-btn small fw-meta-claim" data-claim-meta="${k}">${t('dossier.claim_meta')}</button>`
          : `<span class="fw-meta-box-pct">${pct}%</span>`}
      </div>
    </div>
  `;
}

/** Renders the right aged-parchment page: report sheet, Discovery Reward, full Meta Quest box, and archive index. */
export function renderDossierRightPage(
  sim: GameSimulation,
  sprites: SpriteBank,
  entry: DossierEntry,
  list: DossierEntry[],
  dossierFilter: DossierFilter,
  selectedId: string,
  tabs: Array<{ id: DossierFilter; label: string }>,
  isFlip: boolean,
  cbs: {
    onChanged(): void;
    onRender(scrollMobileTop: boolean): void;
    onSelect(id: string): void;
    onFilter(filter: DossierFilter): void;
  }
): HTMLElement {
  const page = document.createElement('section');
  page.className = `fw-book-page right${isFlip ? ' flipping' : ''}`;
  const unlocked = isDossierDiscovered(sim.dossier, entry.id);
  const claimable = isDossierClaimable(sim.dossier, entry.id);
  const claimed = !!sim.dossier.claimed[entry.id];
  const fbKind = entry.fallbackKind ?? 'enemy';
  const desc = unlocked ? resolveText(entry.descKey, `dossier.fallback.${fbKind}.desc`) : t('dossier.unknown_desc');
  const tip = unlocked ? resolveText(entry.tipKey, `dossier.fallback.${fbKind}.tip`) : t('dossier.unknown_tip');

  const itemsHtml = entry.reward.items.map((it) =>
    `<span class="fw-meta-chip"><img src="${ITEMS[it.id].icon}" alt="" />x${it.qty}</span>`
  ).join('');

  page.innerHTML = `
    <div class="fw-report-sheet">
      <div class="fw-report-head">
        <span>${t('dossier.report_header')}</span>
        <span class="fw-report-status${claimed ? ' done' : ''}">${t(claimed ? 'dossier.claimed' : unlocked ? 'dossier.registered' : 'dossier.unknown_tag')}</span>
      </div>
      <p class="fw-report-desc">${desc}</p>
      <div class="fw-report-tip">
        <div class="fw-report-tip-lbl">${t('dossier.tip_label')}</div>
        <p>${tip}</p>
      </div>
      <div class="fw-report-reward">
        <div class="fw-report-reward-blk">
          <div class="fw-report-reward-lbl">${t('dossier.reward_label')}</div>
          <div class="fw-meta-rewards">
            <span class="fw-meta-chip rivet"><img src="assets/ui/rivet_icon.png?v=${__APP_VERSION__}" alt="" />+${entry.reward.rivets}</span>
            <span class="fw-meta-chip xp">+${entry.reward.xp} ${t('dossier.xp_label')}</span>
            ${itemsHtml}
          </div>
        </div>
        <div class="fw-report-act"></div>
      </div>
      ${buildMetaBoxHtml(sim, entry, unlocked)}
    </div>
    <div class="fw-index-section">
      <div class="fw-index-head">${t('dossier.index_header', { n: list.length })}</div>
      <div class="fw-index-tabs">
        ${tabs.map((tb) => `<button type="button" class="fw-idx-tab${dossierFilter === tb.id ? ' active' : ''}" data-tab="${tb.id}">${tb.label}</button>`).join('')}
      </div>
      <div class="fw-index-list"></div>
    </div>
  `;

  const actSlot = page.querySelector('.fw-report-act')!;
  if (claimable) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fw-btn small fw-meta-claim';
    btn.textContent = t('dossier.claim');
    btn.addEventListener('click', () => {
      if (claimDossierEntry(sim, entry.id)) { cbs.onChanged(); cbs.onRender(false); }
    });
    actSlot.appendChild(btn);
  } else if (claimed) {
    actSlot.innerHTML = `<span class="fw-dos-status done">${t('dossier.claimed')}</span>`;
  } else {
    actSlot.innerHTML = `<span class="fw-dos-status">${t('dossier.unknown_tag')}</span>`;
  }

  page.querySelector('[data-claim-meta]')?.addEventListener('click', () => {
    if (entry.enemyKind && claimMetaForEntry(sim, entry.enemyKind)) { cbs.onChanged(); cbs.onRender(false); }
  });
  page.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
    b.addEventListener('click', () => cbs.onFilter((b.dataset.tab as DossierFilter) || 'all'));
  });

  const idxList = page.querySelector('.fw-index-list') as HTMLElement;
  list.forEach((item, i) => {
    const u = isDossierDiscovered(sim.dossier, item.id);
    const hasAlert = isDossierClaimable(sim.dossier, item.id) || isEntryMetaClaimable(sim, item);
    const codeExtra = u && hasEntryMeta(item) && item.enemyKind
      ? ` · ${(sim.meta.kills[item.enemyKind] ?? 0).toLocaleString()}/${getMetaTarget(sim.meta.claimed[item.enemyKind] ?? 0).toLocaleString()}`
      : '';
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `fw-index-row p${item.prestige}${u ? ' unlocked' : ' locked'}${item.id === selectedId ? ' active' : ''}`;
    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'fw-index-thumb';
    thumbWrap.appendChild(makeSpecimenEl(item.visual, u ? t(item.nameKey) : t('dossier.unknown_name'), sprites, 32, !u));
    const info = document.createElement('span');
    info.className = 'fw-index-info';
    info.innerHTML = `<span class="fw-index-code">#${formatArchiveNum(i + 1)}${codeExtra}</span><span class="fw-index-name">${u ? t(item.nameKey) : t('dossier.unknown_name')}</span>`;
    row.append(thumbWrap, info);
    if (hasAlert) {
      const alert = document.createElement('span');
      alert.className = 'fw-dos-alert';
      alert.textContent = '!';
      row.appendChild(alert);
    }
    row.addEventListener('click', () => cbs.onSelect(item.id));
    idxList.appendChild(row);
  });
  return page;
}
