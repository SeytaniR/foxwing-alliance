import { Graphics, Sprite } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PlayerState } from '../core/simTypes';
import { getEnemyClosestPoint } from '../core/enemyHelpers';
import { LEVEL_UP_FX_DURATION, PLAYER_DEATH_DURATION, PLAYER_DEATH_IMPACT_AT } from '../core/sortieStats';

/**
 * Clean, readable VFX for all 32 pilot skills (Rule 6: never obscure bullet-hell projectiles).
 */
export function drawSkillVisuals(gg: Graphics, pg: Graphics, ag: Graphics, sim: GameSimulation): void {
  const s = sim.skills;
  const p = sim.player;
  const t = sim.time;

  // 1. World zones (smoke, flares, beacon, napalm, cluster, shrapnel, medkit)
  for (const z of s.zones) {
    const u = Math.min(1, z.life / z.maxLife);
    const inv = 1 - u;
    if (z.kind === 'smoke') {
      pg.circle(z.x, z.y, z.radius).fill({ color: 0xd0d8de, alpha: inv * 0.24 });
      pg.circle(z.x, z.y, z.radius * 0.72).stroke({ width: 2, color: 0xe6edf2, alpha: inv * 0.42 });
    } else if (z.kind === 'flare') {
      const f = 0.7 + Math.sin(t * 28 + z.x) * 0.25;
      pg.circle(z.x, z.y, 16).fill({ color: 0xff9e32, alpha: inv * 0.35 * f });
      pg.circle(z.x, z.y, 6).fill({ color: 0xfff5c0, alpha: inv * 0.92 });
    } else if (z.kind === 'beacon') {
      const pulse = 0.55 + Math.sin(t * 22) * 0.35;
      gg.circle(z.x, z.y, z.radius).stroke({ width: 2.2, color: 0xff6848, alpha: 0.45 + pulse * 0.35 });
      gg.circle(z.x, z.y, z.radius * (1 - u)).stroke({ width: 2, color: 0xffd278, alpha: 0.75 });
      pg.circle(z.x, z.y, 8).fill({ color: 0xff4c38, alpha: 0.85 }).stroke({ width: 2, color: 0xfff2d2 });
    } else if (z.kind === 'napalm') {
      const pulse = 0.88 + Math.sin(t * 14 + z.x) * 0.1;
      gg.circle(z.x, z.y, z.radius * pulse).fill({ color: 0xff5a18, alpha: inv * 0.34 });
      gg.circle(z.x, z.y, z.radius * 0.65 * pulse).fill({ color: 0xffb832, alpha: inv * 0.28 });
      gg.circle(z.x, z.y, z.radius).stroke({ width: 2, color: 0xffa638, alpha: inv * 0.65 });
    } else if (z.kind === 'cluster') {
      pg.circle(z.x, z.y, 12).fill({ color: 0x42382c }).stroke({ width: 2, color: 0xffb84a });
      pg.circle(z.x, z.y, 6 + u * 26).stroke({ width: 1.5, color: 0xffd268, alpha: 0.55 });
    } else if (z.kind === 'shrapnel') {
      pg.circle(z.x, z.y, 10 + u * 16).fill({ color: 0xffb44a, alpha: 0.45 });
      pg.circle(z.x, z.y, 6).fill({ color: 0xfff6d2 });
    } else if (z.kind === 'medkit') {
      // Descending winged parachute crate
      pg.circle(z.x, z.y - 18, 16).fill({ color: 0xf4f8fc, alpha: 0.9 }).stroke({ width: 1.6, color: 0x72c88e });
      pg.moveTo(z.x - 14, z.y - 12).lineTo(z.x - 6, z.y + 4).stroke({ width: 1.2, color: 0xd8e2ec });
      pg.moveTo(z.x + 14, z.y - 12).lineTo(z.x + 6, z.y + 4).stroke({ width: 1.2, color: 0xd8e2ec });
      pg.rect(z.x - 9, z.y - 2, 18, 14).fill({ color: 0xfbf8f2 }).stroke({ width: 1.6, color: 0x388e58 });
      pg.rect(z.x - 2, z.y + 1, 4, 8).fill({ color: 0xe63c32 });
      pg.rect(z.x - 5, z.y + 3, 10, 4).fill({ color: 0xe63c32 });
    }
  }

  // 2. Radar Lock diamond reticle on marked enemy
  if (s.radarTargetId > 0 && s.radarTimer > 0) {
    const e = sim.enemyPool.items.find((it) => it.active && !it.defeated && it.id === s.radarTargetId);
    if (e) {
      const pt = getEnemyClosestPoint(e, p.x, p.y);
      const r = 34 + Math.sin(t * 14) * 5;
      ag.moveTo(pt.x, pt.y - r).lineTo(pt.x + r, pt.y).lineTo(pt.x, pt.y + r).lineTo(pt.x - r, pt.y).closePath()
        .stroke({ width: 2.2, color: 0x66efff, alpha: 0.92 });
      ag.circle(pt.x, pt.y, r * 0.45).stroke({ width: 1.4, color: 0xffe07a, alpha: 0.72 });
    }
  }

  if (p.hp <= 0) return;
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);
  const perpX = -sin;
  const perpY = cos;

  // 3. Active defensive/offensive auras on player
  if (s.bulwarkTimer > 0) {
    const r = 56;
    const a0 = p.angle - 1.15;
    const a1 = p.angle - 1.05;
    ag.moveTo(p.x + Math.cos(a0) * r, p.y + Math.sin(a0) * r)
      .arc(p.x, p.y, r, a0, p.angle + 1.15)
      .stroke({ width: 6, color: 0xc8d9ea, alpha: 0.85, cap: 'round' });
    ag.moveTo(p.x + Math.cos(a1) * (r + 3), p.y + Math.sin(a1) * (r + 3))
      .arc(p.x, p.y, r + 3, a1, p.angle + 1.05)
      .stroke({ width: 2, color: 0xffe48c, alpha: 0.9, cap: 'round' });
  }
  if (s.domeTimer > 0 && s.domeHp > 0) {
    const ratio = s.domeMaxHp > 0 ? s.domeHp / s.domeMaxHp : 1;
    ag.circle(p.x, p.y, 58).fill({ color: 0xffd25e, alpha: 0.14 + ratio * 0.1 });
    ag.circle(p.x, p.y, 58).stroke({ width: 2.6, color: 0xffe48c, alpha: 0.78 });
  }
  if (s.ramTimer > 0 || s.diveTimer > 0) {
    const nx = p.x + cos * 56; const ny = p.y + sin * 56;
    const col = s.ramTimer > 0 ? 0xffaa38 : 0x8ef2ff;
    ag.moveTo(nx, ny)
      .lineTo(p.x + cos * 6 + perpX * 36, p.y + sin * 6 + perpY * 36)
      .moveTo(nx, ny)
      .lineTo(p.x + cos * 6 - perpX * 36, p.y + sin * 6 - perpY * 36)
      .stroke({ width: 3.5, color: col, alpha: 0.88 });
  }
  if (s.overdriveTimer > 0 || s.retuneTimer > 0 || s.commandTimer > 0 || s.focusTimer > 0) {
    const col = s.focusTimer > 0 ? 0xffe47a : (s.overdriveTimer > 0 ? 0xff842e : (s.commandTimer > 0 ? 0x9effa8 : 0x78e8ff));
    const r = 46 + Math.sin(t * 10) * 3;
    ag.circle(p.x, p.y, r).stroke({ width: 1.8, color: col, alpha: 0.6 });
  }

  // 4. Independent 360° dorsal Auto Turret barrels
  if (s.turretTimer > 0) {
    const tc = Math.cos(s.turretAngle); const ts = Math.sin(s.turretAngle);
    const tpX = -ts; const tpY = tc;
    ag.circle(p.x, p.y, 13).fill({ color: 0x2d353e }).stroke({ width: 2, color: 0xf0c86e });
    for (const off of [-4, 4]) {
      ag.moveTo(p.x + tpX * off, p.y + tpY * off)
        .lineTo(p.x + tc * 26 + tpX * off, p.y + ts * 26 + tpY * off)
        .stroke({ width: 3, color: 0xffe29c });
    }
  }

  // 5. Allied V-formation Wingmen
  if (s.wingmanTimer > 0) {
    for (const side of [-1, 1]) {
      const wx = p.x - cos * 30 + perpX * (side * 58);
      const wy = p.y - sin * 30 + perpY * (side * 58);
      // Simple sleek dieselpunk fighter silhouette
      pg.moveTo(wx + cos * 16, wy + sin * 16)
        .lineTo(wx - cos * 12 + perpX * 16, wy - sin * 12 + perpY * 16)
        .lineTo(wx - cos * 6, wy - sin * 6)
        .lineTo(wx - cos * 12 - perpX * 16, wy - sin * 12 - perpY * 16)
        .closePath()
        .fill({ color: 0x568262 }).stroke({ width: 1.5, color: 0xd8f0c8 });
      pg.circle(wx + cos * 4, wy + sin * 4, 3).fill({ color: 0xfff0b2 });
    }
  }

  // 6. Celebratory Pilot Level-Up aura, light pillar, double shockwaves & rotating golden rays
  if (p.levelUpTimer > 0) {
    const u = Math.max(0, Math.min(1, 1 - p.levelUpTimer / LEVEL_UP_FX_DURATION));
    const fade = Math.min(1, p.levelUpTimer / 0.45);
    if (u < 0.42) {
      const bFade = (1 - u / 0.42) * fade;
      const bw = 28 + (1 - bFade) * 18;
      ag.rect(p.x - bw * 0.5, p.y - 260, bw, 280).fill({ color: 0xffe578, alpha: 0.24 * bFade });
      ag.rect(p.x - bw * 0.22, p.y - 260, bw * 0.44, 280).fill({ color: 0xffffff, alpha: 0.34 * bFade });
    }
    ag.circle(p.x, p.y, 44 + u * 26).fill({ color: 0xffd95a, alpha: 0.3 * fade });
    ag.circle(p.x, p.y, 28 + u * 92).stroke({ width: 3.6 * fade + 0.8, color: 0xffd95a, alpha: 0.9 * fade });
    ag.circle(p.x, p.y, 16 + u * 64).stroke({ width: 2.6 * fade + 0.6, color: 0x7af2ff, alpha: 0.82 * fade });
    for (let i = 0; i < 6; i++) {
      const ang = u * 4.5 + (i * Math.PI) / 3;
      const r = 34 + Math.sin(u * Math.PI) * 26;
      const rx = p.x + Math.cos(ang) * r;
      const ry = p.y + Math.sin(ang) * r;
      const d = 6.5 * fade + 1.5;
      ag.moveTo(rx, ry - d).lineTo(rx + d * 0.72, ry).lineTo(rx, ry + d).lineTo(rx - d * 0.72, ry).closePath()
        .fill({ color: i % 2 === 0 ? 0xfff5b8 : 0x7cf2ff, alpha: 0.95 * fade });
    }
  }
}

/** Visually spirals, shrinks, tints, and converges shadow to ground as player aircraft falls. */
export function applyPlayerFallVisuals(p: PlayerState, sp: Sprite, sh: Sprite, pg: Graphics): void {
  const span = Math.max(0.01, PLAYER_DEATH_DURATION - PLAYER_DEATH_IMPACT_AT);
  const fallU = Math.max(0, Math.min(1, (PLAYER_DEATH_DURATION - p.deathTimer) / span));
  const sc = (1 - fallU * 0.64) * (104 / 192);
  const rot = p.angle + Math.PI * 0.5 + fallU * p.deathSpin * 1.45;
  sp.position.set(p.x, p.y);
  sp.rotation = rot;
  sp.scale.set(sc, sc);
  sp.alpha = 1;
  sp.tint = Math.floor(fallU * 14) % 2 === 0 ? 0xff8852 : 0xffd896;

  const shOff = 1 - fallU;
  const shSc = (1 - fallU * 0.5) * (88 / 128);
  sh.position.set(p.x + 48 * shOff, p.y + 56 * shOff);
  sh.rotation = rot;
  sh.scale.set(shSc, shSc);

  pg.circle(p.x, p.y, 18 + Math.sin(fallU * 34) * 5).fill({ color: 0xff6a22, alpha: 0.42 });
  pg.circle(p.x, p.y, 9 + Math.sin(fallU * 42) * 3).fill({ color: 0xffd258, alpha: 0.62 });
}
