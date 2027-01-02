import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy } from '../core/simTypes';
import { drawSegmentedPips } from './arcBars';
import {
  drawBossHazards, drawColossusLocalFx, drawLeviathanLocalFx,
  drawLeviathanWorldFx, drawWaspLocalFx, drawWaspWorldFx
} from './bossAnimFx';
import { drawStarfishLocalFx, drawStarfishWorldFx } from './starfishVisuals';

declare const __APP_VERSION__: string;

type BossTexKey = 'leviathan' | 'wasp_queen' | 'wasp_queen_body' | 'wasp_queen_wing_l' | 'wasp_queen_wing_r' | 'colossus' | 'starfish' | 'starfish_p2';

interface BossRig {
  container: Container;
  underFx: Graphics;
  hull: Sprite;
  wingL?: Sprite;
  wingR?: Sprite;
  overFx: Graphics;
}

function loadBossPng(key: BossTexKey, needShadow: boolean, onReady: (tex: Texture, shadow: Texture | null) => void): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const tex = Texture.from(img);
    if (!needShadow) { onReady(tex, null); return; }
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
  img.src = `assets/bosses/${key}.png?v=${__APP_VERSION__}`;
}

/**
 * Hybrid articulated painted + animated vector renderer for the major bosses:
 * - Leviathan, Wasp Queen, Colossus, and Iron Starfish (with Phase 2 sprite swap!)
 */
export class NewBossLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  private readonly groundRigLayer = new Container();
  private readonly groundFxG = new Graphics();
  private readonly airRigLayer = new Container();
  private readonly airFxG = new Graphics();

  private readonly tex: Partial<Record<BossTexKey, Texture>> = {};
  private readonly shad: Partial<Record<'leviathan' | 'wasp_queen' | 'starfish', Texture>> = {};
  private readonly rigs = new Map<number, BossRig>();
  private readonly shadows = new Map<number, Sprite>();

  constructor() {
    this.groundContainer.addChild(this.groundRigLayer, this.groundFxG);
    this.airContainer.addChild(this.airRigLayer, this.airFxG);

    loadBossPng('leviathan', true, (t, s) => { this.tex.leviathan = t; if (s) this.shad.leviathan = s; });
    loadBossPng('wasp_queen', true, (t, s) => { this.tex.wasp_queen = t; if (s) this.shad.wasp_queen = s; });
    loadBossPng('wasp_queen_body', false, (t) => { this.tex.wasp_queen_body = t; });
    loadBossPng('wasp_queen_wing_l', false, (t) => { this.tex.wasp_queen_wing_l = t; });
    loadBossPng('wasp_queen_wing_r', false, (t) => { this.tex.wasp_queen_wing_r = t; });
    loadBossPng('colossus', false, (t) => { this.tex.colossus = t; });
    loadBossPng('starfish', true, (t, s) => { this.tex.starfish = t; if (s) this.shad.starfish = s; });
    loadBossPng('starfish_p2', false, (t) => { this.tex.starfish_p2 = t; });
  }

  private ensureRig(e: PooledEnemy): BossRig {
    let rig = this.rigs.get(e.id);
    if (!rig) {
      const container = new Container();
      const underFx = new Graphics();
      const hull = new Sprite(Texture.EMPTY);
      hull.anchor.set(0.5);
      const overFx = new Graphics();
      container.addChild(underFx);
      if (e.kind === 'wasp_queen') {
        const wingL = new Sprite(Texture.EMPTY);
        const wingR = new Sprite(Texture.EMPTY);
        wingL.anchor.set(0.392, 0.365);
        wingR.anchor.set(0.608, 0.365);
        wingL.position.set((0.392 - 0.5) * 156, (0.365 - 0.5) * 156);
        wingR.position.set((0.608 - 0.5) * 156, (0.365 - 0.5) * 156);
        container.addChild(wingL, wingR, hull, overFx);
        rig = { container, underFx, hull, wingL, wingR, overFx };
        this.airRigLayer.addChild(container);
      } else {
        container.addChild(hull, overFx);
        rig = { container, underFx, hull, overFx };
        (e.kind === 'colossus' ? this.groundRigLayer : this.airRigLayer).addChild(container);
      }
      this.rigs.set(e.id, rig);
    }

    if (e.kind === 'wasp_queen') {
      const bt = this.tex.wasp_queen_body;
      const wl = this.tex.wasp_queen_wing_l;
      const wr = this.tex.wasp_queen_wing_r;
      if (bt && rig.hull.texture !== bt) rig.hull.texture = bt;
      if (wl && rig.wingL && rig.wingL.texture !== wl) rig.wingL.texture = wl;
      if (wr && rig.wingR && rig.wingR.texture !== wr) rig.wingR.texture = wr;
      rig.hull.visible = Boolean(bt);
      if (rig.wingL) rig.wingL.visible = Boolean(wl);
      if (rig.wingR) rig.wingR.visible = Boolean(wr);
    } else if (e.kind === 'starfish') {
      const tx = (e.phase2 && this.tex.starfish_p2) ? this.tex.starfish_p2 : this.tex.starfish;
      if (tx && rig.hull.texture !== tx) rig.hull.texture = tx;
      rig.hull.visible = Boolean(tx);
    } else {
      const tx = this.tex[e.kind as 'leviathan' | 'colossus'];
      if (tx && rig.hull.texture !== tx) rig.hull.texture = tx;
      rig.hull.visible = Boolean(tx);
    }
    rig.underFx.clear();
    rig.overFx.clear();
    return rig;
  }

  private ensureShadow(e: PooledEnemy): Sprite {
    let sh = this.shadows.get(e.id);
    if (!sh) {
      sh = new Sprite(Texture.EMPTY);
      sh.anchor.set(0.5);
      sh.alpha = 0.36;
      this.groundRigLayer.addChild(sh);
      this.shadows.set(e.id, sh);
    }
    const st = this.shad[e.kind as 'leviathan' | 'wasp_queen' | 'starfish'];
    if (st && sh.texture !== st) sh.texture = st;
    sh.visible = Boolean(st);
    return sh;
  }

  render(sim: GameSimulation, gg: Graphics, pg: Graphics, ag: Graphics, shadeAt: (x: number, y: number) => number = () => 1): void {
    const t = sim.time;
    const gfx = this.groundFxG;
    const afx = this.airFxG;
    gfx.clear();
    afx.clear();
    drawBossHazards(pg, sim);

    const seen = new Set<number>();
    const seenShad = new Set<number>();

    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      if (e.kind !== 'leviathan' && e.kind !== 'wasp_queen' && e.kind !== 'colossus' && e.kind !== 'starfish') continue;
      seen.add(e.id);
      const bob = Math.sin(e.hoverPhase * 2.8) * 3.5;
      const shk = e.defeated ? (Math.random() - 0.5) * 6 : 0;

      if (e.kind === 'starfish') {
        seenShad.add(e.id);
        const sh = this.ensureShadow(e);
        const shx = e.x + 74; const shy = e.y + 86 + bob;
        sh.alpha = 0.30 * shadeAt(shx, shy); sh.width = 211; sh.height = 211;
        sh.position.set(shx, shy);
        sh.rotation = e.turretAngle;

        const rig = this.ensureRig(e);
        rig.container.scale.set(1.35);
        rig.container.position.set(e.x + shk, e.y + bob + shk);
        rig.container.rotation = e.turretAngle;
        rig.hull.width = 196; rig.hull.height = 196;
        rig.hull.tint = e.flash > 0.1 ? 0xffe8b0 : 0xffffff;
        drawStarfishLocalFx(rig.underFx, rig.overFx, e, t);
        drawStarfishWorldFx(pg, ag, e, bob, t);
      } else if (e.kind === 'leviathan') {
        seenShad.add(e.id);
        const sh = this.ensureShadow(e);
        const shx = e.x + 82; const shy = e.y + 96 + bob;
        sh.alpha = 0.30 * shadeAt(shx, shy); sh.width = 292; sh.height = 292;
        sh.position.set(shx, shy);
        sh.rotation = e.angle + Math.PI * 0.5;

        const rig = this.ensureRig(e);
        rig.container.scale.set(1.35);
        rig.container.position.set(e.x + shk, e.y + bob + shk);
        rig.container.rotation = e.angle + Math.PI * 0.5;
        rig.hull.width = 272; rig.hull.height = 272;
        rig.hull.tint = e.flash > 0.1 ? 0xffe4b8 : (e.phase2 ? 0xffb894 : 0xffffff);
        drawLeviathanLocalFx(rig.underFx, rig.overFx, e, t);
        drawLeviathanWorldFx(afx, ag, e, bob, t);
      } else if (e.kind === 'wasp_queen') {
        seenShad.add(e.id);
        const freq = e.state === 2 ? 158 : (e.phase2 ? 138 : 118);
        const flap = Math.sin(t * freq + e.id * 1.3);

        const sh = this.ensureShadow(e);
        const shx = e.x + 70; const shy = e.y + 82 + bob;
        sh.alpha = 0.30 * shadeAt(shx, shy);
        sh.width = (126 + flap * 8) * 1.35; sh.height = (126 - flap * 4) * 1.35;
        sh.position.set(shx, shy);
        sh.rotation = e.angle + Math.PI * 0.5;

        const rig = this.ensureRig(e);
        rig.container.scale.set(1.35);
        rig.container.position.set(e.x + shk, e.y + bob + shk);
        rig.container.rotation = e.angle + Math.PI * 0.5;
        rig.hull.width = 156; rig.hull.height = 156;
        const tint = e.flash > 0.1 ? 0xd8ffb8 : (e.phase2 ? 0xc6ff96 : 0xffffff);
        rig.hull.tint = tint;
        if (rig.wingL && rig.wingR) {
          const baseScale = 156 / 256;
          const sy = 0.5 + 0.5 * (0.5 + 0.5 * flap);
          const sx = 0.92 + 0.1 * (0.5 + 0.5 * flap);
          const wa = 0.8 + 0.2 * Math.abs(flap);
          rig.wingL.scale.set(baseScale * sx, baseScale * sy);
          rig.wingR.scale.set(baseScale * sx, baseScale * sy);
          rig.wingL.rotation = -flap * 0.44;
          rig.wingR.rotation = flap * 0.44;
          rig.wingL.alpha = wa;
          rig.wingR.alpha = wa;
          rig.wingL.tint = tint;
          rig.wingR.tint = tint;
        }
        drawWaspLocalFx(rig.underFx, rig.overFx, e, t);
        drawWaspWorldFx(pg, afx, ag, e, bob, t);
      } else {
        // Ground AA Colossus — strictly dry-land dreadnought BELOW altitude haze & clouds!
        gg.ellipse(e.x, e.y, 154, 154).fill({ color: 0x22261e, alpha: 0.42 }).stroke({ width: 3.0, color: 0x161a14, alpha: 0.55 });
        gg.circle(e.x + 8, e.y + 10, 124).fill({ color: 0x0a120c, alpha: 0.48 });
        if (!e.defeated && Math.hypot(sim.player.x - e.x, sim.player.y - e.y) < 420) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 9);
          const br = 154 + pulse * 8; const bl = 26;
          for (const sx of [-1, 1]) {
            for (const sy of [-1, 1]) {
              const cx = e.x + sx * br; const cy = e.y + sy * br;
              gg.moveTo(cx - sx * bl, cy).lineTo(cx, cy).lineTo(cx, cy - sy * bl);
            }
          }
          gg.stroke({ width: 3.4, color: 0xffe478, alpha: 0.72 + pulse * 0.2 });
        }

        const rumX = e.defeated ? shk : Math.sin(t * 42 + e.id) * 0.6;
        const rumY = e.defeated ? shk : Math.cos(t * 51 + e.id) * 0.6;
        const rig = this.ensureRig(e);
        rig.container.scale.set(1.35);
        rig.container.position.set(e.x + rumX, e.y + rumY);
        rig.container.rotation = e.angle + Math.PI * 0.5;
        rig.hull.width = 224; rig.hull.height = 224;
        rig.hull.tint = e.flash > 0.1 ? 0xfff0b8 : (e.phase2 ? 0xd8aea0 : 0xbecfd8);
        drawColossusLocalFx(rig.underFx, rig.overFx, e, t);
        if (!e.defeated) drawSegmentedPips(gfx, e.x, e.y + 156, e.pips, e.maxPips);
      }
    }

    for (const [id, rig] of this.rigs) {
      if (!seen.has(id)) { rig.container.parent?.removeChild(rig.container); rig.container.destroy({ children: true }); this.rigs.delete(id); }
    }
    for (const [id, sh] of this.shadows) {
      if (!seenShad.has(id)) { sh.parent?.removeChild(sh); sh.destroy(); this.shadows.delete(id); }
    }
  }
}
