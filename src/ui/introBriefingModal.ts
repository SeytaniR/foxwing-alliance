import { getHeroDef, HEROES, type HeroId } from '../data/heroes';
import { t } from '../i18n';

const TOTAL_STEPS = 4;

/**
 * First-campaign allied clan briefing dialogue.
 * Appears paused over the rendered Base Central world on any new campaign
 * until the player finishes the 4 tips or clicks Skip ("Pular").
 */
export function createIntroBriefingModal(heroId: HeroId, onFinish: () => void): HTMLElement {
  const playerHero = getHeroDef(heroId);
  const ally = HEROES.find((h) => h.species === playerHero.species && h.id !== playerHero.id) ?? HEROES[0];
  const clanName = t(`species.${ally.species}`);
  const pilotName = t(playerHero.nameKey);

  const backdrop = document.createElement('div');
  backdrop.className = 'fw-modal-backdrop fw-intro-backdrop';

  const card = document.createElement('div');
  card.className = 'fw-intro-card';

  let step = 0;

  const render = () => {
    const isFirst = step === 0;
    const isLast = step === TOTAL_STEPS - 1;
    const title = t(`intro.step${step + 1}_title`);
    const body = t(`intro.step${step + 1}_body`, { pilot: pilotName, clan: clanName });
    const dots = Array.from({ length: TOTAL_STEPS }, (_, i) =>
      `<span class="fw-intro-dot${i === step ? ' active' : ''}"></span>`
    ).join('');

    card.innerHTML = `
      <div class="fw-intro-portrait" style="--ally-accent:${ally.accent}">
        <div class="fw-intro-frame">
          <img src="${ally.portrait}" alt="${t(ally.nameKey)}" />
        </div>
        <div class="fw-intro-name">${t(ally.nameKey)}</div>
        <div class="fw-intro-clan">${clanName} · ${t('intro.ally_tag')}</div>
      </div>
      <div class="fw-intro-bubble">
        <div class="fw-intro-top">
          <span class="fw-intro-title">${title}</span>
          <span class="fw-intro-counter">${step + 1} / ${TOTAL_STEPS}</span>
        </div>
        <p class="fw-intro-text">${body}</p>
        <div class="fw-intro-dots">${dots}</div>
        <div class="fw-intro-actions">
          <button type="button" class="fw-btn small" data-act="skip">${t('intro.skip')}</button>
          <div class="fw-intro-nav">
            ${isFirst ? '' : `<button type="button" class="fw-btn small" data-act="prev">${t('menu.back')}</button>`}
            <button type="button" class="fw-btn small${isLast ? ' primary' : ''}" data-act="next">${t(isLast ? 'intro.start' : 'intro.next')}</button>
          </div>
        </div>
      </div>
    `;

    card.querySelector('[data-act="skip"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onFinish();
    });
    card.querySelector('[data-act="prev"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (step > 0) { step--; render(); }
    });
    card.querySelector('[data-act="next"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isLast) onFinish();
      else { step++; render(); }
    });
  };

  render();
  backdrop.appendChild(card);
  return backdrop;
}
