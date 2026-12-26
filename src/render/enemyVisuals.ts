import { Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy } from '../core/simTypes';
import { CRAB_CHARGE_DASH, CRAB_HOOK_FLYING, CRAB_HOOK_REELING, CRAB_HOOK_RETRACT, CRAB_HOOK_WINDUP } from '../core/bossCrabSystem';
import { CENT_TELEGRAPH } from '../core/bossCentipedeSystem';
import { KAMIKAZE_BLAST_RADIUS, KAMIKAZE_CORE_RADIUS } from '../core/enemyHelpers';
import { drawSegmentedPips } from './arcBars';
import { clamp } from '../core/math';

function dashedLine(g: Graphics, x0: number, y0: number, x1: number, y1: number, dash: number, gap: number, offset: number, color: number, width: number, alpha: number): void {
  const dx = x1 - x0; const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len; const uy = dy / len;
  const period = dash + gap;
  let dist = ((offset % period) + period) % period - period;
  while (dist < len) {
    const s = Math.max(0, dist);
    const e = Math.min(len, dist + dash);
    if (e > s) g.moveTo(x0 + ux * s, y0 + uy * s).lineTo(x0 + ux * e, y0 + uy * e);
    dist += period;
  }
  g.stroke({ width, color, alpha });
}

function dashedCircle(g: Graphics, cx: number, cy: number, r: number, segs: number, color: number, width: number, alpha: number, phase = 0): void {
  const step = (Math.PI * 2) / segs;
  for (let i = 0; i < segs; i++) {
    const a0 = i * step + phase;
    const a1 = a0 + step * 0.56;
    g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r).arc(cx, cy, r, a0, a1);
  }
  g.stroke({ width, color, alpha });
}

export function drawSeaPlatform(gg: Graphics, x: number, y: number, r: number): void {
  gg.circle(x + 4, y + 5, r + 5).fill({ color: 0x0a1a26, alpha: 0.35 });
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  gg.poly(pts, true).fill({ color: 0x38464f }).stroke({ width: 2.5, color: 0x9e8452 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    gg.circle(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2), 4.2).fill({ color: 0xc84a28 });
  }
}

export function drawAaGroundExtras(gg: Graphics, e: PooledEnemy, px: number, py: number, time: number): void {
  if (e.seaPlatform) drawSeaPlatform(gg, e.x, e.y, 34);
  const dist = Math.hypot(px - e.x, py - e.y);
  const near = dist < 145;
  const pulse = 0.5 + 0.5 * Math.sin(time * (near ? 10 : 4));
  dashedCircle(gg, e.x, e.y, near ? 62 + pulse * 4 : 56, 14, near ? 0xffe060 : 0xf0ae3e, near ? 2.6 : 1.7, near ? 0.58 + pulse * 0.32 : 0.28 + pulse * 0.16);
  gg.circle(e.x + 4, e.y + 5, 29).fill({ color: 0x0a120c, alpha: 0.42 });
  if (e.aimTimer > 0) {
    const ap = 1 - e.aimTimer / 0.72;
    const ca = Math.cos(e.turretAngle); const sa = Math.sin(e.turretAngle);
    const lx = -sa; const ly = ca;
    for (const side of [-5, 5]) {
      gg.circle(e.x + ca * 24 + lx * side, e.y + sa * 24 + ly * side, 3 + ap * 4).fill({ color: 0xff4e34, alpha: 0.45 + ap * 0.5 });
    }
  }
  drawSegmentedPips(gg, e.x, e.y + 34, e.pips, e.maxPips);
}

export function drawCrabTelegraphsAndChain(pg: Graphics, e: PooledEnemy): void {
  if (e.defeated) return;
  const locked = e.turretLockTimer > 0;
  const ca = Math.cos(e.turretAngle); const sa = Math.sin(e.turretAngle);
  const mx = e.x + ca * 52; const my = e.y + sa * 52;
  const ex = mx + ca * 580; const ey = my + sa * 580;

  // 1. Live guided turret aiming laser trajectory ("mira teleguiada")
  pg.moveTo(mx, my).lineTo(ex, ey).stroke({
    width: locked ? 10 : 6,
    color: locked ? 0xff3a24 : 0xff7e30,
    alpha: locked ? 0.28 + Math.sin(e.hoverPhase * 34) * 0.14 : 0.14
  });
  dashedLine(pg, mx, my, ex, ey, 12, 9, e.hoverPhase * (locked ? 150 : 65), locked ? 0xffe482 : 0xff7638, locked ? 2.4 : 1.7, locked ? 0.92 : 0.56);
  if (locked) {
    pg.circle(mx + ca * 260, my + sa * 260, 12 + Math.sin(e.hoverPhase * 30) * 3).stroke({ width: 2, color: 0xff5c34, alpha: 0.85 });
  }

  // 2. Propulsion Charge dash corridor + animated forward chevrons
  if (e.state === CRAB_CHARGE_DASH) {
    const len = 410; const hw = e.radius * 0.9;
    const hca = Math.cos(e.angle); const hsa = Math.sin(e.angle);
    const px = -hsa; const py = hca;
    const x0 = e.x + hca * 20; const y0 = e.y + hsa * 20;
    const x1 = e.x + hca * (20 + len); const y1 = e.y + hsa * (20 + len);
    const polyPts = [x0 + px * hw, y0 + py * hw, x1 + px * hw, y1 + py * hw, x1 - px * hw, y1 - py * hw, x0 - px * hw, y0 - py * hw];
    pg.poly(polyPts, true).fill({ color: 0xff5624, alpha: 0.22 + 0.14 * Math.sin(e.hoverPhase * 28) })
      .stroke({ width: 2.5, color: 0xffc65c, alpha: 0.85 });
    for (let k = 0; k < 4; k++) {
      const cx = 80 + k * 85 + ((e.hoverPhase * 160) % 85);
      if (cx > len) continue;
      const tipX = e.x + hca * cx; const tipY = e.y + hsa * cx;
      const bx = e.x + hca * (cx - 18); const by = e.y + hsa * (cx - 18);
      pg.moveTo(bx + px * 22, by + py * 22).lineTo(tipX, tipY).lineTo(bx - px * 22, by - py * 22)
        .stroke({ width: 3, color: 0xfff0af, alpha: 0.85 });
    }
  }

  // 3. Grappling hook sightline windup telegraph
  if (e.state === CRAB_HOOK_WINDUP) {
    dashedLine(pg, e.x, e.y, e.x + Math.cos(e.hookAngle) * 470, e.y + Math.sin(e.hookAngle) * 470, 8, 8, 0, 0xffd452, 4, 0.45 + Math.sin(e.hoverPhase * 32) * 0.25);
  }

  // 4. Heavy iron/brass chain links connecting crab hull to flying grappling hook
  if (e.state === CRAB_HOOK_FLYING || e.state === CRAB_HOOK_REELING || e.state === CRAB_HOOK_RETRACT) {
    const ox = e.x + Math.cos(e.hookAngle) * 44; const oy = e.y + Math.sin(e.hookAngle) * 44;
    const dx = e.hookX - ox; const dy = e.hookY - oy;
    const dist = Math.hypot(dx, dy);
    const links = Math.max(2, Math.floor(dist / 16));
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      const lx = ox + dx * t; const ly = oy + dy * t;
      pg.circle(lx, ly, i % 2 === 0 ? 5.5 : 4.2).fill({ color: i % 2 === 0 ? 0x3a3c42 : 0x8a734c }).stroke({ width: 1.4, color: 0x181412 });
    }
  }
}

export function drawCentipedeTelegraph(pg: Graphics, e: PooledEnemy): void {
  if (e.state !== CENT_TELEGRAPH || e.defeated) return;
  const head = e.segments[0];
  const ca = Math.cos(e.swoopBaseAngle); const sa = Math.sin(e.swoopBaseAngle);
  const px = -sa; const py = ca;
  const pulse = 0.48 + 0.32 * Math.sin(e.phase * 28);
  const steps = 28;
  for (let i = 0; i < steps; i++) {
    if (i % 2 === 1) continue;
    const t0 = i / steps; const t1 = (i + 1) / steps;
    const a0 = 28 + t0 * 540; const l0 = Math.sin(t0 * Math.PI * 4.2) * 36 * e.zigDir;
    const a1 = 28 + t1 * 540; const l1 = Math.sin(t1 * Math.PI * 4.2) * 36 * e.zigDir;
    pg.moveTo(head.x + ca * a0 + px * l0, head.y + sa * a0 + py * l0)
      .lineTo(head.x + ca * a1 + px * l1, head.y + sa * a1 + py * l1);
  }
  pg.stroke({ width: 4.5, color: 0x84ff4e, alpha: pulse });
}

export function drawKamikazeTelegraph(pg: Graphics, e: PooledEnemy, time: number): void {
  if (e.state !== 1 && e.state !== 2) return;
  const isLaunch = e.state === 2;
  const prog = isLaunch ? 1 : clamp(e.timer / 0.92, 0, 1);
  const pulse = 0.55 + 0.35 * Math.sin(time * (isLaunch ? 24 : 16) + e.id);
  const steps = 18;
  for (let i = 0; i < steps; i++) {
    if (i % 2 === 1) continue;
    const t0 = i / steps; const u0 = 1 - t0;
    const t1 = (i + 1) / steps; const u1 = 1 - t1;
    const x0 = u0 * u0 * e.sx + 2 * u0 * t0 * e.cx + t0 * t0 * e.lockX;
    const y0 = u0 * u0 * e.sy + 2 * u0 * t0 * e.cy + t0 * t0 * e.lockY;
    const x1 = u1 * u1 * e.sx + 2 * u1 * t1 * e.cx + t1 * t1 * e.lockX;
    const y1 = u1 * u1 * e.sy + 2 * u1 * t1 * e.cy + t1 * t1 * e.lockY;
    pg.moveTo(x0, y0).lineTo(x1, y1);
  }
  pg.stroke({ width: isLaunch ? 3.8 : 2.8, color: isLaunch ? 0xff7630 : 0xff5c2a, alpha: isLaunch ? 0.72 : 0.35 + prog * 0.45 });

  // Outer blast radius fill & rim + inner max-damage core zone
  const fillA = (isLaunch ? 0.16 : 0.08 + prog * 0.1) * pulse;
  pg.circle(e.lockX, e.lockY, KAMIKAZE_BLAST_RADIUS).fill({ color: 0xff4420, alpha: fillA });
  dashedCircle(pg, e.lockX, e.lockY, KAMIKAZE_BLAST_RADIUS, 20, 0xffa844, 2, 0.45 + pulse * 0.35, time * 0.6);
  pg.circle(e.lockX, e.lockY, KAMIKAZE_CORE_RADIUS).fill({ color: 0xff6024, alpha: fillA * 1.4 }).stroke({ width: 1.6, color: 0xffe88a, alpha: 0.85 });
}

export function drawFlybyPass(fg: Graphics, sim: GameSimulation, camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
  if (sim.lensFlashAlpha > 0.01) {
    fg.rect(0, 0, viewW, viewH).stroke({ width: Math.min(viewW, viewH) * 0.08, color: 0xff8630, alpha: sim.lensFlashAlpha * 0.5 });
  }
  for (const pr of sim.projPool.items) {
    if (!pr.active || pr.kind !== 'flak' || pr.z <= 1.08) continue;
    const persp = 1 / Math.max(0.08, 1 - (pr.z - 1) * 0.56);
    const sx = viewW * 0.5 + (pr.x - camX) * zoom * persp;
    const sy = viewH * 0.5 + (pr.y - camY) * zoom * persp;
    const gx = viewW * 0.5 + (pr.x0 - camX) * zoom;
    const gy = viewH * 0.5 + (pr.y0 - camY) * zoom;
    const r = Math.min(180, 9.5 * persp);
    const fade = pr.z > 2.05 ? clamp(1 - (pr.z - 2.05) / 0.5, 0, 1) : 1;
    fg.moveTo(sx + (gx - sx) * 0.36, sy + (gy - sy) * 0.36).lineTo(sx, sy).stroke({ width: Math.max(4, r * 0.65), color: 0xffa84c, alpha: 0.36 * fade });
    fg.circle(sx, sy, r * 1.8).fill({ color: 0xff7e28, alpha: 0.38 * fade });
    fg.circle(sx, sy, r * 0.58).fill({ color: 0x2c1e16, alpha: 0.9 * fade }).stroke({ width: Math.max(2, r * 0.14), color: 0xffbc48, alpha: fade });
    fg.circle(sx + r * 0.12, sy - r * 0.1, r * 0.28).fill({ color: 0xfff9d6, alpha: fade });
  }
}
