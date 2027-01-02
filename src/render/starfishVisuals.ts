import { Graphics } from 'pixi.js';
import type { PooledEnemy } from '../core/simTypes';
import { drawEnemyArcHp } from './arcBars';
import { clamp } from '../core/math';

const ARM_COUNT = 5;
const ARM_STEP = (Math.PI * 2) / ARM_COUNT;

function drawRadialPlume(
  g: Graphics, ang: number, rStart: number, len: number, halfW: number, phase: number, hot: boolean
): void {
  const ca = Math.cos(ang); const sa = Math.sin(ang);
  const px = -sa; const py = ca;
  const f1 = 0.84 + 0.24 * Math.sin(phase * 36) + 0.1 * Math.cos(phase * 58);
  const f2 = 0.88 + 0.18 * Math.cos(phase * 44);
  const bx = ca * rStart; const by = sa * rStart;
  const tipX = ca * (rStart + len * f1); const tipY = sa * (rStart + len * f1);
  const midX = ca * (rStart + len * 0.72 * f2); const midY = sa * (rStart + len * 0.72 * f2);
  const coreX = ca * (rStart + len * 0.42 * f2); const coreY = sa * (rStart + len * 0.42 * f2);

  g.poly([bx + px * halfW, by + py * halfW, bx - px * halfW, by - py * halfW, tipX, tipY], true)
    .fill({ color: hot ? 0xff3b18 : 0xff621c, alpha: hot ? 0.92 : 0.8 });
  g.poly([bx + px * halfW * 0.66, by + py * halfW * 0.66, bx - px * halfW * 0.66, by - py * halfW * 0.66, midX, midY], true)
    .fill({ color: 0xffd048, alpha: 0.92 });
  g.poly([bx + px * halfW * 0.34, by + py * halfW * 0.34, bx - px * halfW * 0.34, by - py * halfW * 0.34, coreX, coreY], true)
    .fill({ color: 0xfffce0, alpha: 0.98 });
}

function drawDashedLine(
  g: Graphics, x0: number, y0: number, x1: number, y1: number,
  dash: number, gap: number, color: number, width: number, alpha: number, offset = 0
): void {
  const dx = x1 - x0; const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len; const uy = dy / len;
  const period = dash + gap;
  let d = ((offset % period) + period) % period - period;
  while (d < len) {
    const s = Math.max(0, d);
    const e = Math.min(len, d + dash);
    if (e > s) g.moveTo(x0 + ux * s, y0 + uy * s).lineTo(x0 + ux * e, y0 + uy * e);
    d += period;
  }
  g.stroke({ width, color, alpha });
}

/** Local-space 5 tip rockets, spinning vortex ring, cannon flashes & P2 flamethrower jets. */
export function drawStarfishLocalFx(underFx: Graphics, overFx: Graphics, e: PooledEnemy, t: number): void {
  if (e.defeated) return;
  const charge = e.state === 2;
  const windup = e.state === 1;
  const hot = e.phase2 || charge || windup;

  // Blazing spin-vortex ring around tips during high-speed spinning charge
  if (charge) {
    underFx.circle(0, 0, 96).stroke({ width: 12, color: 0xff5a18, alpha: 0.34 });
    underFx.circle(0, 0, 92).stroke({ width: 4, color: 0xffe478, alpha: 0.72 });
  }

  // 5 animated tip rocket plumes radiating straight out of the painted iron nozzles (r ≈ 91px)
  const rLen = charge ? 52 : (windup ? 40 : (e.phase2 ? 32 : 24));
  const rW = charge ? 9.5 : (hot ? 7.5 : 6.2);
  for (let k = 0; k < ARM_COUNT; k++) {
    const a = -Math.PI * 0.5 + k * ARM_STEP;
    drawRadialPlume(underFx, a, 90, rLen, rW, t * (charge ? 1.6 : 1) + k * 0.9, hot);
  }

  // Central turbine boiler core glow (brighter cracked molten orange in Phase 2)
  const pulse = 0.5 + 0.5 * Math.sin(t * (e.phase2 ? 16 : 9));
  overFx.circle(0, 0, (e.phase2 ? 24 : 18) + pulse * 5)
    .fill({ color: e.phase2 ? 0xff4c18 : 0xff9228, alpha: (e.phase2 ? 0.36 : 0.2) + pulse * 0.14 });

  if (!e.phase2) {
    // Phase 1: Golden muzzle flashes on all 5 arm cannons when firing
    if (e.recoil > 0.15) {
      const f = clamp(e.recoil, 0, 1);
      for (let k = 0; k < ARM_COUNT; k++) {
        const a = -Math.PI * 0.5 + k * ARM_STEP;
        const mx = Math.cos(a) * 78; const my = Math.sin(a) * 78;
        overFx.circle(mx, my, 6 + f * 7).fill({ color: 0xffa428, alpha: f * 0.72 });
        overFx.circle(mx, my, 3 + f * 4).fill({ color: 0xfffce0, alpha: f * 0.95 });
      }
    }
  } else {
    // Phase 2: Molten pilot igniters & 5 roaring spiral flamethrower jet cones!
    for (let k = 0; k < ARM_COUNT; k++) {
      const a = -Math.PI * 0.5 + k * ARM_STEP;
      const nx = Math.cos(a) * 76; const ny = Math.sin(a) * 76;
      overFx.circle(nx, ny, 7 + pulse * 2).fill({ color: 0xffae28, alpha: 0.78 });
      if (e.state === 0) {
        drawRadialPlume(overFx, a, 74, 102, 16, t * 1.35 + k * 1.15, true);
      }
    }
  }
}

/** World-space charge telegraph lock line & curved HP bar for Iron Starfish. */
export function drawStarfishWorldFx(pg: Graphics, ag: Graphics, e: PooledEnemy, bob: number, t: number): void {
  if (e.defeated) return;
  if (e.state === 1) {
    drawDashedLine(pg, e.x, e.y + bob, e.lockX, e.lockY, 14, 10, 0xff5a28, 3.6, 0.88, -t * 190);
    pg.circle(e.x, e.y + bob, 132 + Math.sin(t * 28) * 8).stroke({ width: 2.8, color: 0xffd058, alpha: 0.65 });
  }
  drawEnemyArcHp(ag, e.x, e.y + bob, 105, e.hp / Math.max(1, e.maxHp));
}
