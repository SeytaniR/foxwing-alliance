import { Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy } from '../core/simTypes';
import { drawEnemyArcHp } from './arcBars';
import { clamp } from '../core/math';

function drawHexPlate(g: Graphics, cx: number, cy: number, ang: number, r: number, color: number, alpha: number): void {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ang + (i * Math.PI) / 3;
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.poly(pts, true).fill({ color, alpha: alpha * 0.42 }).stroke({ width: 2.6, color: 0xe6fff8, alpha });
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

/** Draw world-space boss hazard telegraph zones (mortars + toxic clouds). */
export function drawBossHazards(pg: Graphics, sim: GameSimulation): void {
  const t = sim.time;
  for (const m of sim.bossHazards.mortars) {
    if (!m.active) continue;
    const u = clamp(m.timer / Math.max(0.01, m.warnDur), 0, 1);
    pg.circle(m.x, m.y, m.radius).fill({ color: 0xff3b28, alpha: 0.12 + u * 0.22 }).stroke({ width: 2.6, color: 0xff6238, alpha: 0.65 + u * 0.3 });
    pg.circle(m.x, m.y, m.radius * u).stroke({ width: 2, color: 0xffe068, alpha: 0.72 });
    pg.moveTo(m.x - 16, m.y).lineTo(m.x + 16, m.y).moveTo(m.x, m.y - 16).lineTo(m.x, m.y + 16).stroke({ width: 2, color: 0xffd068, alpha: 0.8 });
  }
  for (const c of sim.bossHazards.toxicClouds) {
    if (!c.active) continue;
    const fade = c.life > c.maxLife - 1.2 ? clamp((c.maxLife - c.life) / 1.2, 0, 1) : 1;
    const pulse = 0.94 + 0.06 * Math.sin(t * 5 + c.x * 0.04);
    if (c.kind === 'honey') {
      pg.circle(c.x, c.y, c.radius * pulse).fill({ color: 0xf0a818, alpha: 0.28 * fade }).stroke({ width: 2.2, color: 0xb2ff48, alpha: 0.56 * fade });
      pg.circle(c.x + Math.sin(t * 2.4 + c.y) * 14, c.y + Math.cos(t * 2.1 + c.x) * 12, c.radius * 0.34).fill({ color: 0xffd248, alpha: 0.38 * fade });
      pg.circle(c.x - 10, c.y - 8, 6).fill({ color: 0xfff2a8, alpha: 0.45 * fade });
    } else {
      pg.circle(c.x, c.y, c.radius * pulse).fill({ color: 0x48e048, alpha: 0.22 * fade }).stroke({ width: 1.6, color: 0xa4ff68, alpha: 0.42 * fade });
      pg.circle(c.x + Math.sin(t * 3 + c.y) * 14, c.y + Math.cos(t * 2.5 + c.x) * 12, c.radius * 0.32).fill({ color: 0x8dff58, alpha: 0.28 * fade });
    }
  }
}

/** Multi-layer flickering rocket flame plume pointing down (+Y in local boss space). */
export function drawFlamePlume(
  g: Graphics, x: number, y: number, len: number, halfW: number, phase: number, hot: boolean
): void {
  const f1 = 0.84 + 0.22 * Math.sin(phase * 34) + 0.12 * Math.cos(phase * 57 + x);
  const f2 = 0.88 + 0.18 * Math.cos(phase * 42 + y);
  const sw = Math.sin(phase * 48 + x) * halfW * 0.16;
  const tip = y + len * f1;
  // Outer crimson-orange envelope
  g.poly([x - halfW, y, x + halfW, y, x + sw, tip], true)
    .fill({ color: hot ? 0xff3b18 : 0xff621c, alpha: hot ? 0.9 : 0.78 });
  // Mid bright gold flame
  g.poly([x - halfW * 0.68, y, x + halfW * 0.68, y, x + sw * 0.6, y + len * 0.74 * f2], true)
    .fill({ color: 0xffd048, alpha: 0.92 });
  // White-hot inner core
  g.poly([x - halfW * 0.36, y, x + halfW * 0.36, y, x, y + len * 0.42 * f2], true)
    .fill({ color: 0xfffce0, alpha: 0.98 });
  g.circle(x, y + 2, halfW * 0.75).fill({ color: 0xffe48a, alpha: 0.48 });
}

/** Local-space animated engines, spinning propellers, furnace core & broadside flashes for Leviathan. */
export function drawLeviathanLocalFx(underFx: Graphics, overFx: Graphics, e: PooledEnemy, t: number): void {
  if (e.defeated) return;
  const hot = e.phase2;
  // 2 large main stern rocket plumes
  for (const sx of [-15, 15]) {
    drawFlamePlume(underFx, sx, 114, hot ? 48 : 34, hot ? 10 : 8, t + sx * 0.2, hot);
  }
  // 4 lateral turbine pod exhausts
  for (const [px, py] of [[-56, -39], [56, -39], [-56, 80], [56, 80]]) {
    drawFlamePlume(underFx, px, py, hot ? 30 : 21, hot ? 7 : 5.5, t * 1.1 + px * 0.1 + py * 0.05, hot);
  }
  // 4 spinning propeller discs + rotating blades
  const propSpd = hot ? 40 : 28;
  for (const [px, py] of [[-56, -85], [56, -85], [-56, 34], [56, 34]]) {
    const a = t * propSpd + px * 0.09 + py * 0.04;
    const span = 18 * Math.cos(a);
    const span2 = 18 * Math.sin(a);
    underFx.ellipse(px, py, 20, 4.5).fill({ color: 0xe6f0fa, alpha: 0.26 });
    underFx.moveTo(px - span, py - 1.5).lineTo(px + span, py + 1.5).stroke({ width: 3.4, color: 0xfff0c8, alpha: 0.88, cap: 'round' });
    underFx.moveTo(px - span2 * 0.85, py + 1).lineTo(px + span2 * 0.85, py - 1).stroke({ width: 2.2, color: 0xc2b090, alpha: 0.68, cap: 'round' });
  }
  // Pulsing molten furnace core + rotating heat spokes at (0, -4)
  const pulse = 0.5 + 0.5 * Math.sin(t * (hot ? 14 : 8));
  overFx.circle(0, -4, (hot ? 24 : 18) + pulse * 6).fill({ color: hot ? 0xff4818 : 0xff9a28, alpha: (hot ? 0.34 : 0.2) + pulse * 0.14 });
  for (let i = 0; i < 4; i++) {
    const a = t * (hot ? 4.5 : 2.2) + (i * Math.PI) / 2;
    overFx.moveTo(Math.cos(a) * 6, -4 + Math.sin(a) * 6).lineTo(Math.cos(a) * 18, -4 + Math.sin(a) * 18)
      .stroke({ width: 2.4, color: 0xffe48a, alpha: 0.55 + pulse * 0.3 });
  }
  // Broadside turret muzzle flashes during dual-helix fire burst
  if (e.state === 1 && Math.sin(t * 26) > 0.25) {
    for (const [gx, gy] of [[-48, -22], [48, -22], [-48, 14], [48, 14]]) {
      overFx.circle(gx, gy, 7 + Math.random() * 4).fill({ color: 0xfff0a0, alpha: 0.88 });
      overFx.circle(gx, gy, 13).fill({ color: 0xff8c28, alpha: 0.38 });
    }
  }
}

/** World-space Leviathan thermal beam & arc HP bar. */
export function drawLeviathanWorldFx(afx: Graphics, ag: Graphics, e: PooledEnemy, bob: number, t: number): void {
  if (e.defeated) return;
  if (e.state === 2) {
    const bx = e.x + Math.cos(e.beamAngle) * 760;
    const by = e.y + bob + Math.sin(e.beamAngle) * 760;
    if (e.beamTimer < 0.95) {
      const p = e.beamTimer / 0.95;
      drawDashedLine(afx, e.x, e.y + bob, bx, by, 14, 10, 0xff5832, 2.5 + p * 3, 0.5 + p * 0.45, -t * 160);
      afx.circle(e.x, e.y + bob, 16 + p * 18).fill({ color: 0xffc852, alpha: 0.45 + p * 0.4 });
    } else {
      afx.moveTo(e.x, e.y + bob).lineTo(bx, by).stroke({ width: 44, color: 0xff541e, alpha: 0.35, cap: 'round' });
      afx.moveTo(e.x, e.y + bob).lineTo(bx, by).stroke({ width: 22, color: 0xffb638, alpha: 0.85, cap: 'round' });
      afx.moveTo(e.x, e.y + bob).lineTo(bx, by).stroke({ width: 9, color: 0xfffce0, alpha: 0.98, cap: 'round' });
      afx.circle(e.x, e.y + bob, 30 + Math.sin(t * 42) * 5).fill({ color: 0xfff4c0, alpha: 0.9 });
    }
  }
  drawEnemyArcHp(ag, e.x, e.y + bob, 96, e.hp / Math.max(1, e.maxHp));
}

/** Local-space high-speed wingbeat motion-blur fans, air vortex, stinger thruster & eye shimmer. */
export function drawWaspLocalFx(underFx: Graphics, overFx: Graphics, e: PooledEnemy, t: number): void {
  if (e.defeated) return;
  const freq = e.state === 2 ? 158 : (e.phase2 ? 138 : 118);
  const flap = Math.sin(t * freq + e.id * 1.3);
  const sweep = Math.cos(t * freq + e.id * 1.3);
  const vCol = e.phase2 ? 0x8dff58 : 0x98ffe8;
  // Translucent high-speed wing-buzz motion-blur fans behind both wings
  const blurA = 0.14 + 0.08 * Math.abs(sweep);
  const fanY = -20 + flap * 6;
  underFx.ellipse(-44, fanY, 34, 21 + Math.abs(sweep) * 5).fill({ color: vCol, alpha: blurA });
  underFx.ellipse(44, fanY, 34, 21 + Math.abs(sweep) * 5).fill({ color: vCol, alpha: blurA });
  underFx.ellipse(-42, fanY + 4, 28, 12).fill({ color: 0xeafff6, alpha: blurA * 0.65 });
  underFx.ellipse(42, fanY + 4, 28, 12).fill({ color: 0xeafff6, alpha: blurA * 0.65 });
  // Crisp wingbeat wind-gust arcs
  const arcA = 0.22 + 0.18 * Math.abs(flap);
  underFx.moveTo(-72, -16 + sweep * 12).quadraticCurveTo(-50, -38 - flap * 8, -24, -24)
    .stroke({ width: 2.8, color: vCol, alpha: arcA, cap: 'round' });
  underFx.moveTo(72, -16 + sweep * 12).quadraticCurveTo(50, -38 - flap * 8, 24, -24)
    .stroke({ width: 2.8, color: vCol, alpha: arcA, cap: 'round' });
  underFx.moveTo(-66, -2 - sweep * 10).quadraticCurveTo(-46, 18 + flap * 6, -22, 4)
    .stroke({ width: 2.4, color: vCol, alpha: arcA * 0.82, cap: 'round' });
  underFx.moveTo(66, -2 - sweep * 10).quadraticCurveTo(46, 18 + flap * 6, 22, 4)
    .stroke({ width: 2.4, color: vCol, alpha: arcA * 0.82, cap: 'round' });
  // Glowing emerald crystal stinger & dash thruster jet
  const sp = 0.5 + 0.5 * Math.sin(t * 14);
  overFx.circle(0, 53, 8 + sp * 4).fill({ color: 0x6affdc, alpha: 0.28 + sp * 0.18 });
  const dashHot = e.state === 2 || e.state === 1;
  const jLen = e.state === 2 ? 42 : (e.state === 1 ? 24 : 15);
  const jTip = 55 + jLen * (0.85 + 0.25 * Math.sin(t * 48));
  overFx.poly([-6, 54, 6, 54, 0, jTip], true).fill({ color: e.phase2 ? 0x58ff44 : 0x38ffda, alpha: dashHot ? 0.88 : 0.58 });
  overFx.poly([-3, 54, 3, 54, 0, 54 + jLen * 0.58], true).fill({ color: 0xeaffff, alpha: dashHot ? 0.96 : 0.72 });
  // Compound emerald eyes shimmer
  const eyeA = 0.22 + 0.22 * Math.sin(t * 7 + e.id);
  overFx.circle(-11, -50, 4.5).fill({ color: 0x8dff72, alpha: eyeA });
  overFx.circle(11, -50, 4.5).fill({ color: 0x8dff72, alpha: eyeA });
}

/** World-space Wasp Queen dash lock line, 3 hex shields & arc HP bar. */
export function drawWaspWorldFx(pg: Graphics, afx: Graphics, ag: Graphics, e: PooledEnemy, bob: number, t: number): void {
  if (e.defeated) return;
  if (e.state === 1) {
    drawDashedLine(pg, e.x, e.y + bob, e.lockX, e.lockY, 12, 8, 0x84ff48, 3, 0.85, -t * 140);
    pg.circle(e.lockX, e.lockY, 18).stroke({ width: 2, color: 0xa6ff68, alpha: 0.75 });
  }
  for (let k = 0; k < 3; k++) {
    const pAng = e.turretAngle + k * ((Math.PI * 2) / 3);
    drawHexPlate(afx, e.x + Math.cos(pAng) * 62, e.y + bob + Math.sin(pAng) * 62, pAng + Math.PI * 0.5, 16, e.phase2 ? 0x62ff9e : 0xffe066, 0.86);
  }
  drawEnemyArcHp(ag, e.x, e.y + bob, 58, e.hp / Math.max(1, e.maxHp));
}

/** Local-space rolling treads, rear rocket exhausts, muzzle flashes, reactor iris & searchlights for Colossus. */
export function drawColossusLocalFx(underFx: Graphics, overFx: Graphics, e: PooledEnemy, t: number): void {
  if (e.defeated) return;
  // Twin rear rocket/diesel booster exhaust flames
  for (const sx of [-22, 22]) {
    drawFlamePlume(underFx, sx, 90, e.phase2 ? 42 : 30, e.phase2 ? 9.5 : 7.5, t * 1.2 + sx * 0.15, e.phase2);
  }
  // Dust / water-wake streaks trailing behind both rear tracks
  const wakeA = 0.22 + 0.1 * Math.sin(t * 12);
  for (const tx of [-66, 66]) {
    const wOff = (e.phase * 0.8) % 16;
    underFx.rect(tx - 12, 88 + wOff * 0.5, 24, 14).fill({ color: e.seaPlatform ? 0xbce6ff : 0x807860, alpha: wakeA });
  }
  // 4 rolling armored tank treads (front & rear on left/right sides)
  const cleatOff = e.phase % 12;
  const bands: [number, number, number][] = [
    [-66, -82, -22], [66, -82, -22], [-66, 18, 88], [66, 18, 88]
  ];
  for (const [cx, y0, y1] of bands) {
    for (let y = y0 + cleatOff; y < y1 - 2; y += 12) {
      overFx.rect(cx - 11, y, 22, 3.2).fill({ color: 0x0e1214, alpha: 0.62 });
      if (y + 4.5 < y1 - 1) {
        overFx.rect(cx - 10, y + 4.2, 20, 1.8).fill({ color: 0xd0be96, alpha: 0.36 });
      }
    }
  }
  // Quad AA gun barrel muzzle flashes while firing flak
  if (e.recoil > 0.08) {
    const f = clamp(e.recoil, 0, 1);
    for (const bx of [-28, -19, 19, 28]) {
      overFx.circle(bx, -99, 6 + f * 9).fill({ color: 0xff9228, alpha: f * 0.68 });
      overFx.circle(bx, -99, 3.5 + f * 5).fill({ color: 0xfffce0, alpha: f * 0.96 });
      overFx.poly([bx, -118 * f - 86 * (1 - f), bx - 4, -99, bx + 4, -99], true).fill({ color: 0xffe88c, alpha: f * 0.85 });
    }
  }
  // Central Reactor Hatch aligned directly on the painted core at (0, +21)
  if (e.state === 1) {
    const p = 0.5 + 0.5 * Math.sin(t * 11);
    overFx.circle(0, 21, 28 + p * 6).fill({ color: 0xff8c20, alpha: 0.38 + p * 0.22 });
    overFx.circle(0, 21, 16 + p * 4).fill({ color: 0xfff2a6, alpha: 0.68 });
    overFx.circle(0, 21, 40 + p * 6).stroke({ width: 3.4, color: 0xffe46a, alpha: 0.9 });
    overFx.circle(0, 21, 72 + p * 6).stroke({ width: 2.2, color: 0xffd058, alpha: 0.65 });
  } else {
    overFx.circle(0, 21, 24).stroke({ width: 1.8, color: 0x6c808c, alpha: 0.52 });
    for (let i = 0; i < 6; i++) {
      const a = t * 1.1 + (i * Math.PI) / 3;
      overFx.moveTo(Math.cos(a) * 9, 21 + Math.sin(a) * 9).lineTo(Math.cos(a) * 22, 21 + Math.sin(a) * 22)
        .stroke({ width: 2.2, color: 0xffa638, alpha: 0.42 });
    }
  }
  // Blinking red rear beacon lamps
  const lampA = Math.sin(t * 8) > 0 ? 0.9 : 0.2;
  for (const lx of [-36, 36]) {
    overFx.circle(lx, 46, 4.5).fill({ color: 0xff3b28, alpha: lampA });
    overFx.circle(lx, 46, 9).fill({ color: 0xff3b28, alpha: lampA * 0.32 });
  }
  // Phase 2 sweeping crimson searchlight cones from the front turrets
  if (e.phase2) {
    for (const side of [-1, 1]) {
      const sAng = -Math.PI * 0.5 + Math.sin(t * 2.5 + side) * 0.52 + side * 0.28;
      const ox = side * 34; const oy = -28;
      const x1 = ox + Math.cos(sAng - 0.16) * 250; const y1 = oy + Math.sin(sAng - 0.16) * 250;
      const x2 = ox + Math.cos(sAng + 0.16) * 250; const y2 = oy + Math.sin(sAng + 0.16) * 250;
      overFx.poly([ox, oy, x1, y1, x2, y2], true).fill({ color: 0xff3b28, alpha: 0.2 });
    }
  }
}
