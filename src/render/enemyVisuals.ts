import { Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy, PooledProjectile } from '../core/simTypes';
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

export function drawSeaPlatform(gg: Graphics, x: number, y: number, r: number, time = 0): void {
  const wave = (time * 0.55) % 1;
  gg.circle(x, y, r + 4 + wave * 18).stroke({ width: 2.0, color: 0xdcf4ff, alpha: (1 - wave) * 0.42 });
  const w2 = (wave + 0.5) % 1;
  gg.circle(x, y, r + 4 + w2 * 18).stroke({ width: 1.5, color: 0x9ee6f8, alpha: (1 - w2) * 0.30 });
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

export function drawAaGroundExtras(gg: Graphics, pg: Graphics, e: PooledEnemy, px: number, py: number, time: number): void {
  if (e.seaPlatform) {
    drawSeaPlatform(gg, e.x, e.y, 36, time);
  } else {
    // Recessed earthen/concrete foundation berm so bunker looks unmistakably embedded in ground
    gg.circle(e.x, e.y, 40).fill({ color: 0x262820, alpha: 0.38 });
    gg.circle(e.x, e.y, 33).fill({ color: 0x4b4e44, alpha: 0.55 }).stroke({ width: 2, color: 0x282c26, alpha: 0.65 });
  }
  // Tight 3px ground contact shadow (contrasts starkly with distant flying shadows!)
  gg.circle(e.x + 3, e.y + 3, 29).fill({ color: 0x0a120c, alpha: 0.5 });

  const dist = Math.hypot(px - e.x, py - e.y);
  const near = dist < 250;
  const pulse = 0.5 + 0.5 * Math.sin(time * (near ? 10 : 4));
  dashedCircle(gg, e.x, e.y, near ? 58 + pulse * 4 : 52, 12, near ? 0xffe060 : 0xf0ae3e, near ? 2.4 : 1.5, near ? 0.62 + pulse * 0.3 : 0.25 + pulse * 0.14);

  // Bomb-run collimator brackets + discrete vector bomb icon above target when close
  if (near) {
    const br = 44 + pulse * 3;
    const bl = 10;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = e.x + sx * br; const cy = e.y + sy * br;
        gg.moveTo(cx - sx * bl, cy).lineTo(cx, cy).lineTo(cx, cy - sy * bl);
      }
    }
    gg.stroke({ width: 2.2, color: 0xffe478, alpha: 0.78 });
    const by = e.y - 54 - pulse * 3;
    pg.ellipse(e.x, by, 4.5, 6.5).fill({ color: 0xffe066, alpha: 0.85 }).stroke({ width: 1.2, color: 0x1e1608 });
    pg.poly([e.x - 4, by - 6, e.x + 4, by - 6, e.x + 2, by - 10, e.x - 2, by - 10], true).fill({ color: 0xff9836, alpha: 0.9 });
  }

  // Rising sightline from ground bunker up to fixed sky lock reticle while aiming!
  if (e.aimTimer > 0) {
    const ap = 1 - e.aimTimer / 0.72;
    const ca = Math.cos(e.turretAngle); const sa = Math.sin(e.turretAngle);
    const lx = -sa; const ly = ca;
    for (const side of [-5, 5]) {
      gg.circle(e.x + ca * 24 + lx * side, e.y + sa * 24 + ly * side, 3 + ap * 4).fill({ color: 0xff4e34, alpha: 0.5 + ap * 0.48 });
    }
    dashedLine(pg, e.x, e.y, e.lockX, e.lockY, 8, 8, -time * 90, 0xff8c3a, 1.5, 0.35 + ap * 0.35);
    pg.circle(e.lockX, e.lockY, 24).stroke({ width: 1.5, color: 0xffa23a, alpha: 0.38 + ap * 0.35 });
    pg.circle(e.lockX, e.lockY, 56 - ap * 10).stroke({ width: 1.2, color: 0xffbe55, alpha: 0.25 + ap * 0.25 });
  }
  drawSegmentedPips(gg, e.x, e.y + 38, e.pips, e.maxPips);
}

export function drawFallingBombFx(gg: Graphics, pg: Graphics, pr: PooledProjectile, time: number): void {
  const ir = 8 + 26 * pr.z;
  gg.circle(pr.tx, pr.ty, ir).stroke({ width: 2.0, color: 0xffe066, alpha: 0.42 + (1 - pr.z) * 0.5 });
  gg.moveTo(pr.tx - 6, pr.ty).lineTo(pr.tx + 6, pr.ty).moveTo(pr.tx, pr.ty - 6).lineTo(pr.tx, pr.ty + 6)
    .stroke({ width: 1.4, color: 0xffbe54, alpha: 0.55 });
  gg.ellipse(pr.x + 26 * pr.z, pr.y + 30 * pr.z, 6 + 6 * pr.z, 4 + 4 * pr.z).fill({ color: 0x0a0e0c, alpha: 0.28 + (1 - pr.z) * 0.25 });
  dashedLine(pg, pr.x, pr.y, pr.tx, pr.ty, 5, 5, time * 40, 0xffe066, 1.3, 0.42);
}

export function drawRisingFlak(gg: Graphics, pg: Graphics, pr: PooledProjectile, time: number): void {
  if (pr.z > 1.08) return;
  const zn = clamp(pr.z, 0, 1);
  const danger = zn >= 0.72;

  // 1. Ground-to-sky ascent tether + ground shadow dot underneath clouds
  dashedLine(gg, pr.x0, pr.y0, pr.x, pr.y, 7, 6, -time * 80, danger ? 0xff4832 : 0xff9a38, 1.6, 0.45);
  gg.circle(pr.x0 + (pr.tx - pr.x0) * zn * 0.55, pr.y0 + (pr.ty - pr.y0) * zn * 0.55, 3 + zn * 2).fill({ color: 0x0a1014, alpha: 0.28 });

  // 2. Fixed sky-altitude danger zone crosshair at exact intercept point (pr.tx, pr.ty)
  const hitR = 24;
  const fillCol = danger ? 0xff3828 : 0xffa23a;
  const rimCol = danger ? 0xfff4c2 : 0xffc864;
  pg.circle(pr.tx, pr.ty, hitR).fill({ color: fillCol, alpha: 0.08 + zn * (danger ? 0.28 : 0.16) }).stroke({ width: danger ? 2.4 : 1.7, color: rimCol, alpha: 0.65 + zn * 0.3 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    pg.moveTo(pr.tx + Math.cos(a) * (hitR - 5), pr.ty + Math.sin(a) * (hitR - 5))
      .lineTo(pr.tx + Math.cos(a) * (hitR + 6), pr.ty + Math.sin(a) * (hitR + 6));
  }
  pg.stroke({ width: 1.8, color: rimCol, alpha: 0.8 });

  // 3. Shrinking hit-timing ring: contracts from 56px at z=0 to EXACTLY hitR (24px) at z=1.0!
  const ringR = hitR + (1 - zn) * 32;
  pg.circle(pr.tx, pr.ty, ringR).stroke({ width: danger ? 2.6 : 1.8, color: danger ? 0xff4632 : 0xffc254, alpha: 0.48 + zn * 0.48 });

  // 4. Cloud-pierce shock ring bursting right as flak climbs through the cloud deck
  if (pr.z >= 0.44 && pr.z <= 0.68) {
    const cp = (pr.z - 0.44) / 0.24;
    pg.circle(pr.x, pr.y, 10 + cp * 34).stroke({ width: 2.6 * (1 - cp) + 0.8, color: 0xfff0d4, alpha: (1 - cp) * 0.72 });
  }

  // 5. Depth-sorted shell: z < 0.48 UNDER clouds (gg); z >= 0.48 BREAKING ABOVE clouds (pg)!
  const targetG = pr.z < 0.48 ? gg : pg;
  const r = pr.z < 0.48 ? 2.5 + pr.z * 7.2 : 6 + (pr.z - 0.48) * 14.2;
  targetG.moveTo(pr.x0 + (pr.x - pr.x0) * Math.max(0, pr.z - 0.32), pr.y0 + (pr.y - pr.y0) * Math.max(0, pr.z - 0.32))
    .lineTo(pr.x, pr.y).stroke({ width: Math.max(1.8, r * 0.65), color: 0xffc480, alpha: 0.4 + zn * 0.3 });
  targetG.circle(pr.x, pr.y, r * 1.65).fill({ color: 0xff6622, alpha: 0.44 });
  targetG.circle(pr.x, pr.y, r).fill({ color: 0x2d1c14 }).stroke({ width: 1.6, color: danger ? 0xfff4c2 : 0xff9836 });
  targetG.circle(pr.x, pr.y, r * 0.45).fill({ color: 0xfff8c8 });
}

export function drawCrabTelegraphsAndChain(pg: Graphics, e: PooledEnemy): void {
  if (e.defeated) return;
  const locked = e.turretLockTimer > 0;
  const ca = Math.cos(e.turretAngle); const sa = Math.sin(e.turretAngle);
  const mx = e.x + ca * 70; const my = e.y + sa * 70;
  const ex = mx + ca * 580; const ey = my + sa * 580;
  pg.moveTo(mx, my).lineTo(ex, ey).stroke({ width: locked ? 10 : 6, color: locked ? 0xff3a24 : 0xff7e30, alpha: locked ? 0.28 + Math.sin(e.hoverPhase * 34) * 0.14 : 0.14 });
  dashedLine(pg, mx, my, ex, ey, 12, 9, e.hoverPhase * (locked ? 150 : 65), locked ? 0xffe482 : 0xff7638, locked ? 2.4 : 1.7, locked ? 0.92 : 0.56);
  if (locked) pg.circle(mx + ca * 260, my + sa * 260, 12 + Math.sin(e.hoverPhase * 30) * 3).stroke({ width: 2, color: 0xff5c34, alpha: 0.85 });

  if (e.state === CRAB_CHARGE_DASH) {
    const len = 410; const hw = e.radius * 0.9;
    const hca = Math.cos(e.angle); const hsa = Math.sin(e.angle);
    const px = -hsa; const py = hca;
    const x0 = e.x + hca * 27; const y0 = e.y + hsa * 27;
    const x1 = e.x + hca * (27 + len); const y1 = e.y + hsa * (27 + len);
    pg.poly([x0 + px * hw, y0 + py * hw, x1 + px * hw, y1 + py * hw, x1 - px * hw, y1 - py * hw, x0 - px * hw, y0 - py * hw], true)
      .fill({ color: 0xff5624, alpha: 0.22 + 0.14 * Math.sin(e.hoverPhase * 28) }).stroke({ width: 2.5, color: 0xffc65c, alpha: 0.85 });
    for (let k = 0; k < 4; k++) {
      const cx = 80 + k * 85 + ((e.hoverPhase * 160) % 85);
      if (cx > len) continue;
      pg.moveTo(e.x + hca * (cx - 18) + px * 22, e.y + hsa * (cx - 18) + py * 22).lineTo(e.x + hca * cx, e.y + hsa * cx)
        .lineTo(e.x + hca * (cx - 18) - px * 22, e.y + hsa * (cx - 18) - py * 22).stroke({ width: 3, color: 0xfff0af, alpha: 0.85 });
    }
  }
  if (e.state === CRAB_HOOK_WINDUP) dashedLine(pg, e.x, e.y, e.x + Math.cos(e.hookAngle) * 470, e.y + Math.sin(e.hookAngle) * 470, 8, 8, 0, 0xffd452, 4, 0.45 + Math.sin(e.hoverPhase * 32) * 0.25);
  if (e.state === CRAB_HOOK_FLYING || e.state === CRAB_HOOK_REELING || e.state === CRAB_HOOK_RETRACT) {
    const ox = e.x + Math.cos(e.hookAngle) * 59; const oy = e.y + Math.sin(e.hookAngle) * 59;
    const dx = e.hookX - ox; const dy = e.hookY - oy;
    const links = Math.max(2, Math.floor(Math.hypot(dx, dy) / 16));
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      pg.circle(ox + dx * t, oy + dy * t, i % 2 === 0 ? 5.5 : 4.2).fill({ color: i % 2 === 0 ? 0x3a3c42 : 0x8a734c }).stroke({ width: 1.4, color: 0x181412 });
    }
  }
}

export function drawCentipedeTelegraph(pg: Graphics, e: PooledEnemy): void {
  if (e.state !== CENT_TELEGRAPH || e.defeated) return;
  const head = e.segments[0];
  const ca = Math.cos(e.swoopBaseAngle); const sa = Math.sin(e.swoopBaseAngle);
  const px = -sa; const py = ca;
  for (let i = 0; i < 28; i += 2) {
    const t0 = i / 28; const t1 = (i + 1) / 28;
    const a0 = 28 + t0 * 540; const l0 = Math.sin(t0 * Math.PI * 4.2) * 36 * e.zigDir;
    const a1 = 28 + t1 * 540; const l1 = Math.sin(t1 * Math.PI * 4.2) * 36 * e.zigDir;
    pg.moveTo(head.x + ca * a0 + px * l0, head.y + sa * a0 + py * l0).lineTo(head.x + ca * a1 + px * l1, head.y + sa * a1 + py * l1);
  }
  pg.stroke({ width: 4.5, color: 0x84ff4e, alpha: 0.48 + 0.32 * Math.sin(e.phase * 28) });
}

export function drawKamikazeTelegraph(pg: Graphics, e: PooledEnemy, time: number): void {
  if (e.state !== 1 && e.state !== 2) return;
  const isLaunch = e.state === 2;
  const prog = isLaunch ? 1 : clamp(e.timer / 0.92, 0, 1);
  const pulse = 0.55 + 0.35 * Math.sin(time * (isLaunch ? 24 : 16) + e.id);
  for (let i = 0; i < 18; i += 2) {
    const t0 = i / 18; const u0 = 1 - t0; const t1 = (i + 1) / 18; const u1 = 1 - t1;
    pg.moveTo(u0 * u0 * e.sx + 2 * u0 * t0 * e.cx + t0 * t0 * e.lockX, u0 * u0 * e.sy + 2 * u0 * t0 * e.cy + t0 * t0 * e.lockY)
      .lineTo(u1 * u1 * e.sx + 2 * u1 * t1 * e.cx + t1 * t1 * e.lockX, u1 * u1 * e.sy + 2 * u1 * t1 * e.cy + t1 * t1 * e.lockY);
  }
  pg.stroke({ width: isLaunch ? 3.8 : 2.8, color: isLaunch ? 0xff7630 : 0xff5c2a, alpha: isLaunch ? 0.72 : 0.35 + prog * 0.45 });
  const fillA = (isLaunch ? 0.16 : 0.08 + prog * 0.1) * pulse;
  pg.circle(e.lockX, e.lockY, KAMIKAZE_BLAST_RADIUS).fill({ color: 0xff4420, alpha: fillA });
  dashedCircle(pg, e.lockX, e.lockY, KAMIKAZE_BLAST_RADIUS, 20, 0xffa844, 2, 0.45 + pulse * 0.35, time * 0.6);
  pg.circle(e.lockX, e.lockY, KAMIKAZE_CORE_RADIUS).fill({ color: 0xff6024, alpha: fillA * 1.4 }).stroke({ width: 1.6, color: 0xffe88a, alpha: 0.85 });
}

export function drawFlybyPass(fg: Graphics, sim: GameSimulation, camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
  if (sim.lensFlashAlpha > 0.01) fg.rect(0, 0, viewW, viewH).stroke({ width: Math.min(viewW, viewH) * 0.08, color: 0xff8630, alpha: sim.lensFlashAlpha * 0.5 });
  for (const pr of sim.projPool.items) {
    if (!pr.active || pr.kind !== 'flak' || pr.z <= 1.08) continue;
    const persp = 1 / Math.max(0.08, 1 - (pr.z - 1) * 0.56);
    const sx = viewW * 0.5 + (pr.x - camX) * zoom * persp; const sy = viewH * 0.5 + (pr.y - camY) * zoom * persp;
    const gx = viewW * 0.5 + (pr.x0 - camX) * zoom; const gy = viewH * 0.5 + (pr.y0 - camY) * zoom;
    const r = Math.min(180, 9.5 * persp); const fade = pr.z > 2.05 ? clamp(1 - (pr.z - 2.05) / 0.5, 0, 1) : 1;
    fg.moveTo(sx + (gx - sx) * 0.36, sy + (gy - sy) * 0.36).lineTo(sx, sy).stroke({ width: Math.max(4, r * 0.65), color: 0xffa84c, alpha: 0.36 * fade });
    fg.circle(sx, sy, r * 1.8).fill({ color: 0xff7e28, alpha: 0.38 * fade });
    fg.circle(sx, sy, r * 0.58).fill({ color: 0x2c1e16, alpha: 0.9 * fade }).stroke({ width: Math.max(2, r * 0.14), color: 0xffbc48, alpha: fade });
    fg.circle(sx + r * 0.12, sy - r * 0.1, r * 0.28).fill({ color: 0xfff9d6, alpha: fade });
  }
}
