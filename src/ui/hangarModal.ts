import { t } from '../i18n';
import { RARITY_META } from '../data/balance';
import { AircraftBuild, MODULES, SLOT_ORDER, computeAircraftStats, getModuleState } from '../data/modules';
import type { HeroDef } from '../data/heroes';
import type { SpriteBank } from '../render/spriteBaker';

/**
 * Modular Hangar modal (Rule 13):
 * All 23 modules unlocked for every player; ONLY the item border changes color by rarity:
 * Common = Green, Rare = Blue, Epic = Purple, Legendary = Orange, Mythic = Red.
 */
export class HangarModal {
  readonly el = document.createElement('div');
  private draft: AircraftBuild;
  private previewCanvas = document.createElement('canvas');
  private previewCtx: CanvasRenderingContext2D;
  private raf = 0;

  constructor(
    current: AircraftBuild,
    private readonly hero: HeroDef,
    private readonly sprites: SpriteBank,
    private readonly onApply: (b: AircraftBuild) => void,
    private readonly onClose: () => void
  ) {
    this.draft = JSON.parse(JSON.stringify(current)) as AircraftBuild;
    this.el.className = 'fw-modal-bg';
    this.previewCanvas.width = 200;
    this.previewCanvas.height = 200;
    this.previewCanvas.className = 'fw-hangar-preview';
    this.previewCtx = this.previewCanvas.getContext('2d')!;
    this.render();
    this.startLoop();
  }

  private startLoop(): void {
    const baked = this.sprites.bakeAircraft(this.draft);
    const tick = (now: number) => {
      if (!this.el.isConnected) return;
      const ctx = this.previewCtx;
      const time = now / 1000;
      ctx.clearRect(0, 0, 200, 200);
      ctx.save();
      ctx.translate(100, 100);
      ctx.rotate(Math.sin(time * 0.9) * 0.08);
      ctx.drawImage(baked.canvas, -76, -76, 152, 152);
      const shield = this.draft.slots.rear === 'shield' ? 1 : 0;
      this.sprites.drawOverlays2D(ctx, this.draft, baked.sockets, 152 / 192, time, 0.45, Math.PI + Math.sin(time * 1.6) * 1.2, shield);
      ctx.restore();
      this.raf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(tick);
  }

  private render(): void {
    this.el.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'fw-panel fw-modal';
    const head = document.createElement('div');
    head.className = 'fw-modal-head';
    head.innerHTML = `<div><div class="fw-modal-title">${t('hangar.title')}</div><div class="fw-subtitle" style="margin:0">${t('hangar.sub')}</div></div>`;
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'fw-btn small'; close.textContent = t('settings.close');
    close.addEventListener('click', () => { cancelAnimationFrame(this.raf); this.onClose(); });
    head.appendChild(close);

    const body = document.createElement('div');
    body.className = 'fw-hangar-body';
    const left = document.createElement('div');
    left.appendChild(this.previewCanvas);

    const st = computeAircraftStats(this.draft, this.hero);
    const stats = document.createElement('div');
    stats.className = 'fw-stats';
    const addStat = (label: string, pct: number, val: string | number) => {
      const r = document.createElement('div');
      r.className = 'fw-stat-row';
      r.innerHTML = `<span>${label}</span><div class="fw-stat-bar"><div class="fw-stat-fill" style="width:${pct}%"></div></div><span style="text-align:right">${val}</span>`;
      stats.appendChild(r);
    };
    addStat(t('stat.speed'), st.speedPct, Math.round(st.cruiseSpeed * 0.62));
    addStat(t('stat.maneuver'), st.maneuverPct, st.turnRate.toFixed(1));
    addStat(t('stat.armor'), st.armorPct, st.maxShield > 0 ? `${st.maxHp}+${st.maxShield}` : st.maxHp);
    addStat(t('stat.firepower'), st.firepowerPct, st.firepowerPct);
    const wTag = document.createElement('div');
    wTag.className = 'fw-subtitle'; wTag.style.textAlign = 'center'; wTag.style.margin = '4px 0 0';
    wTag.textContent = t('hangar.weight', { w: st.totalWeight.toFixed(1) });
    left.append(stats, wTag);

    const right = document.createElement('div');
    right.className = 'fw-slots-wrap';
    for (const slot of SLOT_ORDER) {
      const lbl = document.createElement('div');
      lbl.style.fontSize = '10px'; lbl.style.fontWeight = '900'; lbl.style.color = '#e6c16c'; lbl.style.textTransform = 'uppercase';
      lbl.textContent = t(`slot.${slot}`);
      const grid = document.createElement('div');
      grid.className = 'fw-slot-grid';
      for (const m of MODULES[slot]) {
        const ms = getModuleState(this.draft, slot, m.id);
        const rMeta = RARITY_META[ms.rarity];
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `fw-chip ${this.draft.slots[slot] === m.id ? 'selected' : ''}`;
        // ONLY the border reflects rarity color (Rule 13!)
        chip.style.borderColor = rMeta.border;
        chip.innerHTML = `<div class="fw-chip-top"><span>${t(m.nameKey)}</span><span style="opacity:.8">${t('hangar.lvl', { n: ms.level })}</span></div><span class="fw-chip-tag">${t(m.tagKey)}</span>`;
        chip.addEventListener('click', () => {
          this.draft.slots[slot] = m.id;
          this.render();
          this.startLoop();
        });
        grid.appendChild(chip);
      }
      right.append(lbl, grid);
    }

    body.append(left, right);
    const foot = document.createElement('div');
    foot.style.display = 'flex'; foot.style.justifyContent = 'flex-end';
    const fly = document.createElement('button');
    fly.type = 'button'; fly.className = 'fw-btn primary'; fly.textContent = t('hangar.fly');
    fly.addEventListener('click', () => { cancelAnimationFrame(this.raf); this.onApply(this.draft); });
    foot.appendChild(fly);

    card.append(head, body, foot);
    this.el.appendChild(card);
  }
}
