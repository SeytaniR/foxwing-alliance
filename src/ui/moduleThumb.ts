import type { SlotId } from '../data/modules';
import { getUltimateDef } from '../data/ultimates';
import type { SpriteBank } from '../render/spriteBaker';

/** Maps a module slot and ID to its SpriteBank atlas key when backed by a painted sprite. */
export function getModuleSpriteKey(slot: SlotId, id: string): string | null {
  if (id === 'none') return null;
  if (slot === 'hull') return `mod_hull_${id}`;
  if (slot === 'cabin') return `mod_cabin_${id}`;
  if (slot === 'lift') return `mod_lift_${id}`;
  if (slot === 'prop') return id === 'propeller' ? null : `mod_prop_${id}`;
  if (slot === 'front') return `mod_wpn_${id}`;
  if (slot === 'side') return id === 'missiles' ? 'mod_wpn_side_pod' : id === 'wing_guns' ? 'mod_wpn_mg' : `mod_wpn_${id}`;
  if (slot === 'rear') return id === 'shield' ? 'mod_wpn_shield_gen' : id === 'turret' ? 'mod_wpn_turret' : null;
  return null;
}

function drawPropellerCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  const m = size * 0.5;
  ctx.translate(m, m);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 3 - 0.35);
    const g = ctx.createLinearGradient(0, 0, 0, -m * 0.8);
    g.addColorStop(0, '#c89b44');
    g.addColorStop(0.55, '#685038');
    g.addColorStop(1, '#ffe49e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -m * 0.44, size * 0.095, m * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 196, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#e6b85c';
  ctx.beginPath(); ctx.arc(0, 0, size * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2612'; ctx.lineWidth = 1.5; ctx.stroke();
  return c;
}

function drawMineCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  const m = size * 0.5;
  const r = size * 0.25;
  ctx.translate(m, m);
  ctx.strokeStyle = '#7e8a94';
  ctx.lineWidth = Math.max(2, size * 0.07);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
    ctx.lineTo(Math.cos(a) * (r + size * 0.15), Math.sin(a) * (r + size * 0.15)); ctx.stroke();
  }
  ctx.fillStyle = '#2c343d';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d6ae60'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#ffb83c';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.fill();
  return c;
}

/** Shared visual module thumbnail used by both Hangar and Workshop upgrade lists (zero emojis). */
export function createModuleThumb(
  sprites: SpriteBank,
  slot: SlotId,
  id: string,
  size = 46,
  className = 'fw-mod-thumb'
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = className;
  if (slot === 'ultimate') {
    wrap.innerHTML = `<img class="fw-ult-thumb-img" src="${getUltimateDef(id).icon}" alt="" />`;
    return wrap;
  }
  const key = getModuleSpriteKey(slot, id);
  if (key && sprites.isReady(key)) {
    const src = sprites.images[key];
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d')!;
    const pad = Math.round(size * 0.88);
    const scale = Math.min(pad / src.width, pad / src.height);
    const dw = src.width * scale; const dh = src.height * scale;
    ctx.drawImage(src, (size - dw) * 0.5, (size - dh) * 0.5, dw, dh);
    wrap.appendChild(c);
  } else if (slot === 'prop' && id === 'propeller') {
    wrap.appendChild(drawPropellerCanvas(size));
  } else if (slot === 'rear' && id === 'mines') {
    wrap.appendChild(drawMineCanvas(size));
  } else {
    wrap.innerHTML = `<svg viewBox="0 0 24 24" width="${Math.round(size * 0.48)}" height="${Math.round(size * 0.48)}" fill="none" stroke="#c8a862" stroke-width="2" stroke-linecap="round" opacity="0.65" aria-hidden="true"><circle cx="12" cy="12" r="8"/><line x1="6.4" y1="17.6" x2="17.6" y2="6.4"/></svg>`;
  }
  return wrap;
}
