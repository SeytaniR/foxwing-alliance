import { t } from '../i18n';
import { AMMO_CRAFT_RECIPES, ITEMS, type OreId } from '../data/items';
import { craftAmmo } from '../core/inventorySystem';
import type { GameSimulation } from '../core/simulation';

/** Renders the Ammo Forge tab inside BaseHubModal (1 ore bar -> 100 matching front-weapon rounds). */
export function renderForgeTab(
  sim: GameSimulation,
  card: HTMLElement,
  onCrafted: (msg: string, isErr?: boolean) => void
): void {
  const hint = document.createElement('div');
  hint.className = 'fw-inv-banner';
  hint.textContent = t('forge.sub');
  card.appendChild(hint);

  const grid = document.createElement('div');
  grid.className = 'fw-forge-grid';

  for (const r of AMMO_CRAFT_RECIPES) {
    const oreDef = ITEMS[r.ore];
    const ammoDef = ITEMS[r.ammo];
    const oreQty = sim.inventory.items[r.ore] ?? 0;
    const ammoQty = sim.inventory.items[r.ammo] ?? 0;

    const box = document.createElement('div');
    box.className = 'fw-forge-card';
    box.style.borderColor = ammoDef.accent;
    box.innerHTML = `<div class="fw-forge-icons">
        <img src="${oreDef.icon}" alt="${t(oreDef.nameKey)}" />
        <span class="fw-forge-arrow">→</span>
        <img src="${ammoDef.icon}" alt="${t(ammoDef.nameKey)}" />
      </div>
      <div class="fw-shop-name">${t(ammoDef.nameKey)}</div>
      <div class="fw-forge-bonus" style="color:${ammoDef.accent}">${t('forge.bonus', { pct: r.bonusPct })}</div>
      <div class="fw-ws-meta">${t('forge.owned_ore', { n: oreQty })} · ${t('forge.owned_ammo', { n: ammoQty })}</div>`;

    const btns = document.createElement('div');
    btns.className = 'fw-forge-btns';
    const mkBtn = (lbl: string, batches: number, primary: boolean) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fw-btn small${primary ? ' primary' : ''}`;
      b.disabled = oreQty < 1;
      b.textContent = lbl;
      b.addEventListener('click', () => {
        const made = craftAmmo(sim.inventory, r.ore as OreId, batches);
        if (made <= 0) { onCrafted(t('forge.no_ore'), true); return; }
        sim.events.push({ type: 'ui', kind: 'forge' });
        onCrafted(t('forge.crafted', { n: made, name: t(ammoDef.nameKey) }));
      });
      btns.appendChild(b);
    };
    mkBtn(t('forge.craft_100'), 1, true);
    if (oreQty > 1) mkBtn(t('forge.craft_all', { n: oreQty * r.yieldCount }), oreQty, false);
    box.appendChild(btns);
    grid.appendChild(box);
  }
  card.appendChild(grid);
}
