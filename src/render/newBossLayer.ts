import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy } from '../core/simTypes';
import { drawEnemyArcHp, drawSegmentedPips } from './arcBars';
import { drawSeaPlatform } from './enemyVisuals';
import { clamp } from '../core/math';

declare const __APP_VERSION__: string;

type NewBossKind = 'leviathan' | 'wasp_queen' | 'colossus';

function loadBossArt(
  kind: NewBossKind,
  needShadow: boolean,
  onReady: (tex: Texture, shadow: Texture | null) => void
): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const tex = Texture.from(img);
    if (!needShadow) {
      onReady(tex, null);
      return;
    }
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 128;
    c.height = img.naturalHeight || 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#081420';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    onReady(tex, Texture.from(c));
  };
  img.src = `assets/bosses/${kind}.png?v=${__APP_VERSION__}`;
}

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

/**
 * Hybrid painted + animated vector renderer for the 3 major bosses:
 * - Leviathan (air war-zeppelin + ground shadow, mortar zones, P2 thermal beam)
 * - Wasp Queen (air mechanical empress + ground shadow, 3 hex shield plates, toxic trail)
 * - Colossus (tracked ground fortress BELOW clouds, sea barge, P2 searchlights, 6-pip bar)
 */
export class NewBossLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  private readonly groundSpriteLayer = new Container();
  private readonly groundFxG = new Graphics();
  private readonly airSpriteLayer = new Container();
  private readonly airFxG = new Graphics();

  private readonly tex: Partial<Record<NewBossKind, Texture>> = {};
  private readonly shad: Partial<Record<NewBossKind, Texture>> = {};
  private readonly sprites = new Map<number, Sprite>();
  private readonly shadows = new Map<number, Sprite>();

  constructor() {
    this.groundContainer.addChild(this.groundSpriteLayer, this.groundFxG);
    this.airContainer.addChild(this.airSpriteLayer, this.airFxG);

    loadBossArt('leviathan', true, (t, s) => { this.tex.leviathan = t; if (s) this.shad.leviathan = s; });
    loadBossArt('wasp_queen', true, (t, s) => { this.tex.wasp_queen = t; if (s) this.shad.wasp_queen = s; });
    loadBossArt('colossus', false, (t) => { this.tex.colossus = t; });
  }

  private ensureSprite(e: PooledEnemy, isGround: boolean): Sprite {
    let sp = this.sprites.get(e.id);
    if (!sp) {
      sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      (isGround ? this.groundSpriteLayer : this.airSpriteLayer).addChild(sp);
      this.sprites.set(e.id, sp);
    }
    const tx = this.tex[e.kind as NewBossKind];
    if (tx && sp.texture !== tx) sp.texture = tx;
    sp.visible = Boolean(tx);
    return sp;
  }

  private ensureShadow(e: PooledEnemy): Sprite {
    let sh = this.shadows.get(e.id);
    if (!sh) {
      sh = new Sprite(Texture.EMPTY);
      sh.anchor.set(0.5);
      sh.alpha = 0.36;
      this.groundSpriteLayer.addChild(sh);
      this.shadows.set(e.id, sh);
    }
    const st = this.shad[e.kind as NewBossKind];
    if (st && sh.texture !== st) sh.texture = st;
    sh.visible = Boolean(st);
    return sh;
  }

  render(sim: GameSimulation, gg: Graphics, pg: Graphics, ag: Graphics): void {
    const t = sim.time;
    const gfx = this.groundFxG;
    const afx = this.airFxG;
    gfx.clear();
    afx.clear();

    // 1. Boss hazard zones (Leviathan mortars + Wasp Queen toxic clouds)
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
      pg.circle(c.x, c.y, c.radius * pulse).fill({ color: 0x48e048, alpha: 0.22 * fade }).stroke({ width: 1.6, color: 0xa4ff68, alpha: 0.42 * fade });
      pg.circle(c.x + Math.sin(t * 3 + c.y) * 14, c.y + Math.cos(t * 2.5 + c.x) * 12, c.radius * 0.32).fill({ color: 0x8dff58, alpha: 0.28 * fade });
    }

    // 2. Render active new bosses
    const seen = new Set<number>();
    const seenShad = new Set<number>();

    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      if (e.kind !== 'leviathan' && e.kind !== 'wasp_queen' && e.kind !== 'colossus') continue;
      seen.add(e.id);
      const bob = Math.sin(e.hoverPhase * 2.8) * 3.5;

      if (e.kind === 'leviathan') {
        seenShad.add(e.id);
        const sh = this.ensureShadow(e);
        sh.width = 250; sh.height = 250;
        sh.position.set(e.x + 62, e.y + 72 + bob);
        sh.rotation = e.angle + Math.PI * 0.5;

        const sp = this.ensureSprite(e, false);
        const shk = e.defeated ? (Math.random() - 0.5) * 6 : 0;
        sp.width = 272; sp.height = 272;
        sp.position.set(e.x + shk, e.y + bob + shk);
        sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xffe4b8 : (e.phase2 ? 0xffb894 : 0xffffff);

        if (!e.defeated) {
          // Pulsing furnace core glow (brighter in Phase 2)
          const coreCol = e.phase2 ? 0xff5a22 : 0xff9e38;
          const coreA = (e.phase2 ? 0.34 : 0.18) + Math.sin(t * 9) * 0.08;
          afx.circle(e.x, e.y + bob, e.phase2 ? 32 : 22).fill({ color: coreCol, alpha: coreA });

          // State 2: Sweeping Thermal Plasma Beam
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
      } else if (e.kind === 'wasp_queen') {
        seenShad.add(e.id);
        const sh = this.ensureShadow(e);
        sh.width = 144; sh.height = 144;
        sh.position.set(e.x + 50, e.y + 58 + bob);
        sh.rotation = e.angle + Math.PI * 0.5;

        const sp = this.ensureSprite(e, false);
        const shk = e.defeated ? (Math.random() - 0.5) * 5 : 0;
        sp.width = 156; sp.height = 156;
        sp.position.set(e.x + shk, e.y + bob + shk);
        sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xd8ffb8 : (e.phase2 ? 0xc6ff96 : 0xffffff);

        if (!e.defeated) {
          // Wing shimmer aura
          const shimmer = 0.1 + 0.08 * Math.sin(t * 32);
          afx.ellipse(e.x, e.y + bob, 68, 42).fill({ color: e.phase2 ? 0x7eff58 : 0x62ffe0, alpha: shimmer });

          // Dash lock-on telegraph line (state === 1)
          if (e.state === 1) {
            drawDashedLine(pg, e.x, e.y + bob, e.lockX, e.lockY, 12, 8, 0x84ff48, 3, 0.85, -t * 140);
            pg.circle(e.lockX, e.lockY, 18).stroke({ width: 2, color: 0xa6ff68, alpha: 0.75 });
          }

          // 3 rotating hexagonal golden-cyan shield plates
          for (let k = 0; k < 3; k++) {
            const pAng = e.turretAngle + k * ((Math.PI * 2) / 3);
            const hx = e.x + Math.cos(pAng) * 62;
            const hy = e.y + bob + Math.sin(pAng) * 62;
            drawHexPlate(afx, hx, hy, pAng + Math.PI * 0.5, 16, e.phase2 ? 0x62ff9e : 0xffe066, 0.86);
          }
          drawEnemyArcHp(ag, e.x, e.y + bob, 58, e.hp / Math.max(1, e.maxHp));
        }
      } else {
        // Ground AA Colossus — lives BELOW clouds!
        if (e.seaPlatform) drawSeaPlatform(gg, e.x, e.y, 108);
        else gg.ellipse(e.x, e.y, 114, 114).fill({ color: 0x22261e, alpha: 0.42 }).stroke({ width: 2.5, color: 0x161a14, alpha: 0.55 });
        gg.circle(e.x + 6, e.y + 8, 92).fill({ color: 0x0a120c, alpha: 0.48 });

        const sp = this.ensureSprite(e, true);
        const shk = e.defeated ? (Math.random() - 0.5) * 6 : 0;
        sp.width = 224; sp.height = 224;
        sp.position.set(e.x + shk, e.y + shk);
        sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xfff0b8 : (e.phase2 ? 0xe8b8a8 : 0xd4e0e6);

        if (!e.defeated) {
          // Phase 2 sweeping crimson searchlight cones
          if (e.phase2) {
            for (const side of [-1, 1]) {
              const sAng = e.turretAngle + Math.sin(t * 2.4 + side) * 0.55 + side * 0.35;
              const x1 = e.x + Math.cos(sAng - 0.16) * 260;
              const y1 = e.y + Math.sin(sAng - 0.16) * 260;
              const x2 = e.x + Math.cos(sAng + 0.16) * 260;
              const y2 = e.y + Math.sin(sAng + 0.16) * 260;
              gfx.poly([e.x, e.y, x1, y1, x2, y2], true).fill({ color: 0xff3b28, alpha: 0.18 });
            }
          }
          // Open Reactor Hatch bombing window (state === 1)
          if (e.state === 1) {
            const p = 0.5 + 0.5 * Math.sin(t * 10);
            gfx.circle(e.x, e.y, 44 + p * 8).fill({ color: 0xff9828, alpha: 0.25 + p * 0.2 }).stroke({ width: 3.4, color: 0xffe46a, alpha: 0.85 });
            gfx.circle(e.x, e.y, 76 + p * 6).stroke({ width: 2.2, color: 0xffd058, alpha: 0.6 });
          } else {
            gfx.circle(e.x, e.y, 42).stroke({ width: 1.5, color: 0x70848e, alpha: 0.45 });
          }
          // Segmented 6-pip block HP bar beneath the fortress hull
          drawSegmentedPips(gfx, e.x, e.y + 112, e.pips, e.maxPips);
        }
      }
    }

    for (const [id, sp] of this.sprites) {
      if (!seen.has(id)) { sp.parent?.removeChild(sp); sp.destroy(); this.sprites.delete(id); }
    }
    for (const [id, sh] of this.shadows) {
      if (!seenShad.has(id)) { sh.parent?.removeChild(sh); sh.destroy(); this.shadows.delete(id); }
    }
  }
}
