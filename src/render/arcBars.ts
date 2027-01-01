import { Graphics } from 'pixi.js';

/**
 * Draw Steambirds-Alliance-style curved arc bars directly beneath an aircraft (Rule 5).
 * Outer bottom arc = HP (green/amber/red), inner thin cyan arc = Shield (if active),
 * lower gold arc = Special meter (pulses bright when 100% ready!).
 */
export function drawAircraftArcs(
  g: Graphics,
  x: number,
  y: number,
  hpRatio: number,
  shieldRatio: number,
  specialRatio: number,
  time: number
): void {
  const startA = Math.PI * 0.24;
  const endA = Math.PI * 0.76;
  const span = endA - startA;

  // HP background track
  const hpR = 46;
  g.moveTo(x + Math.cos(startA) * hpR, y + Math.sin(startA) * hpR);
  g.arc(x, y, hpR, startA, endA);
  g.stroke({ width: 5, color: 0x0b1218, alpha: 0.78, cap: 'round' });

  // HP fill
  const hpFill = Math.max(0.01, Math.min(1, hpRatio));
  const hpCol = hpFill > 0.5 ? 0x52e06b : hpFill > 0.25 ? 0xf5c042 : 0xf0483e;
  g.moveTo(x + Math.cos(startA) * hpR, y + Math.sin(startA) * hpR);
  g.arc(x, y, hpR, startA, startA + span * hpFill);
  g.stroke({ width: 3.4, color: hpCol, alpha: 0.94, cap: 'round' });

  // Shield arc (just inside HP when maxShield > 0)
  if (shieldRatio > 0.01) {
    const shR = 40;
    const sFill = Math.min(1, shieldRatio);
    g.moveTo(x + Math.cos(startA) * shR, y + Math.sin(startA) * shR);
    g.arc(x, y, shR, startA, startA + span * sFill);
    g.stroke({ width: 2.5, color: 0x72f0ff, alpha: 0.9, cap: 'round' });
  }

  // Special bar arc (outer bottom)
  const spR = 52;
  const spFill = Math.max(0, Math.min(1, specialRatio));
  g.moveTo(x + Math.cos(startA) * spR, y + Math.sin(startA) * spR);
  g.arc(x, y, spR, startA, endA);
  g.stroke({ width: 3.5, color: 0x101820, alpha: 0.7, cap: 'round' });

  if (spFill > 0.02) {
    const ready = spFill >= 0.99;
    const spCol = ready ? (Math.sin(time * 12) > 0 ? 0xfff09a : 0xffbe3b) : 0xdca43a;
    g.moveTo(x + Math.cos(startA) * spR, y + Math.sin(startA) * spR);
    g.arc(x, y, spR, startA, startA + span * spFill);
    g.stroke({ width: ready ? 3.2 : 2.3, color: spCol, alpha: 0.95, cap: 'round' });
  }
}

export function drawEnemyArcHp(g: Graphics, x: number, y: number, r: number, hpRatio: number): void {
  const startA = Math.PI * 0.25;
  const endA = Math.PI * 0.75;
  const span = endA - startA;
  g.moveTo(x + Math.cos(startA) * r, y + Math.sin(startA) * r);
  g.arc(x, y, r, startA, endA);
  g.stroke({ width: 4.5, color: 0x0b1218, alpha: 0.72, cap: 'round' });

  const f = Math.max(0.02, Math.min(1, hpRatio));
  g.moveTo(x + Math.cos(startA) * r, y + Math.sin(startA) * r);
  g.arc(x, y, r, startA, startA + span * f);
  g.stroke({ width: 2.8, color: 0xff5a42, alpha: 0.92, cap: 'round' });
}

export function drawAllyArcHp(g: Graphics, x: number, y: number, r: number, hpRatio: number, color = 0x4dff98): void {
  const startA = Math.PI * 0.24;
  const endA = Math.PI * 0.76;
  const span = endA - startA;
  g.moveTo(x + Math.cos(startA) * r, y + Math.sin(startA) * r);
  g.arc(x, y, r, startA, endA);
  g.stroke({ width: 5, color: 0x0b1118, alpha: 0.78, cap: 'round' });

  const c = Math.max(0, Math.min(1, hpRatio));
  if (c > 0.01) {
    g.moveTo(x + Math.cos(startA) * r, y + Math.sin(startA) * r);
    g.arc(x, y, r, startA, startA + span * c);
    g.stroke({ width: 3.2, color, alpha: 0.96, cap: 'round' });
  }
}

export function drawSegmentedPips(g: Graphics, x: number, y: number, pips: number, maxPips: number): void {
  const w = 15;
  const h = 6;
  const gap = 3;
  const total = maxPips * w + (maxPips - 1) * gap;
  const sx = x - total * 0.5;
  g.roundRect(sx - 2.5, y - 2, total + 5, h + 4, 3).fill({ color: 0x0c1014, alpha: 0.85 }).stroke({ width: 1, color: 0xd6ae60, alpha: 0.7 });
  for (let i = 0; i < maxPips; i++) {
    const px = sx + i * (w + gap);
    if (i < pips) g.roundRect(px, y, w, h, 2).fill({ color: 0xff9a36 });
    else g.roundRect(px, y, w, h, 2).fill({ color: 0x1c2026 });
  }
}
