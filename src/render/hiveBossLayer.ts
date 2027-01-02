import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy } from '../core/simTypes';
import { drawEnemyArcHp } from './arcBars';
import { drawFlamePlume } from './bossAnimFx';
import { clamp } from '../core/math';

declare const __APP_VERSION__: string;

type HiveTexKey =
  | 'hive_carrier'
  | 'bee_worker' | 'bee_worker_body' | 'bee_worker_wing_l' | 'bee_worker_wing_r'
  | 'bee_queen' | 'bee_queen_body' | 'bee_queen_wing_l' | 'bee_queen_wing_r';

interface HiveRig {
  container: Container;
  underFx: Graphics;
  hull: Sprite;
  wingL?: Sprite;
  wingR?: Sprite;
  overFx: Graphics;
}

function loadPng(key: HiveTexKey, needShadow: boolean, onReady: (tex: Texture, shad: Texture | null) => void): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const tex = Texture.from(img);
    if (!needShadow) { onReady(tex, null); return; }
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 64; c.height = img.naturalHeight || 64;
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

function drawHexShieldDome(g: Graphics, r: number, t: number): void {
  const pts: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = t * 0.42 + (i * Math.PI) / 3;
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  const pulse = 0.5 + 0.5 * Math.sin(t * 7);
  g.poly(pts, true).fill({ color: 0xffd048, alpha: 0.14 + pulse * 0.08 }).stroke({ width: 4, color: 0xffe888, alpha: 0.85 });
  g.circle(0, 0, r * 0.86).stroke({ width: 2, color: 0x62f2ff, alpha: 0.38 + pulse * 0.2 });
}

/**
 * Hybrid articulated painted + animated vector renderer for:
 * - Flying Bee Hive (`hive_carrier`): 6 rocket exhaust flames, honeycomb core glow, armored hex dome
 * - Worker Bees (`bee_worker`): ultra-fast buzzing wings, acid sting lock, spinning real-bee fall
 * - Giant Queen Bee (`bee_queen`): royal crimson/gold honeybee with buzzing wings, amber nectar glow
 */
export class HiveBossLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  private readonly tex: Partial<Record<HiveTexKey, Texture>> = {};
  private readonly shad: Partial<Record<'hive_carrier' | 'bee_worker' | 'bee_queen', Texture>> = {};
  private readonly rigs = new Map<number, HiveRig>();
  private readonly shadows = new Map<number, Sprite>();

  constructor() {
    loadPng('hive_carrier', true, (t, s) => { this.tex.hive_carrier = t; if (s) this.shad.hive_carrier = s; });
    loadPng('bee_worker', true, (t, s) => { this.tex.bee_worker = t; if (s) this.shad.bee_worker = s; });
    loadPng('bee_worker_body', false, (t) => { this.tex.bee_worker_body = t; });
    loadPng('bee_worker_wing_l', false, (t) => { this.tex.bee_worker_wing_l = t; });
    loadPng('bee_worker_wing_r', false, (t) => { this.tex.bee_worker_wing_r = t; });
    loadPng('bee_queen', true, (t, s) => { this.tex.bee_queen = t; if (s) this.shad.bee_queen = s; });
    loadPng('bee_queen_body', false, (t) => { this.tex.bee_queen_body = t; });
    loadPng('bee_queen_wing_l', false, (t) => { this.tex.bee_queen_wing_l = t; });
    loadPng('bee_queen_wing_r', false, (t) => { this.tex.bee_queen_wing_r = t; });
  }

  private ensureRig(e: PooledEnemy): HiveRig {
    let rig = this.rigs.get(e.id);
    if (!rig) {
      const container = new Container();
      const underFx = new Graphics();
      const hull = new Sprite(Texture.EMPTY); hull.anchor.set(0.5);
      const overFx = new Graphics();
      container.addChild(underFx);
      if (e.kind === 'bee_worker' || e.kind === 'bee_queen') {
        const isQ = e.kind === 'bee_queen';
        const sz = isQ ? 184 : 58;
        const ax = isQ ? 0.392 : 0.40;
        const ay = isQ ? 0.36 : 0.37;
        const wingL = new Sprite(Texture.EMPTY); wingL.anchor.set(ax, ay);
        const wingR = new Sprite(Texture.EMPTY); wingR.anchor.set(1 - ax, ay);
        wingL.position.set((ax - 0.5) * sz, (ay - 0.5) * sz);
        wingR.position.set((0.5 - ax) * sz, (ay - 0.5) * sz);
        container.addChild(wingL, wingR, hull, overFx);
        rig = { container, underFx, hull, wingL, wingR, overFx };
      } else {
        container.addChild(hull, overFx);
        rig = { container, underFx, hull, overFx };
      }
      this.airContainer.addChild(container);
      this.rigs.set(e.id, rig);
    }

    if (e.kind === 'hive_carrier') {
      const tx = this.tex.hive_carrier;
      if (tx && rig.hull.texture !== tx) rig.hull.texture = tx;
      rig.hull.visible = Boolean(tx);
    } else {
      const p = e.kind;
      const bt = this.tex[`${p}_body` as HiveTexKey];
      const wl = this.tex[`${p}_wing_l` as HiveTexKey];
      const wr = this.tex[`${p}_wing_r` as HiveTexKey];
      if (bt && rig.hull.texture !== bt) rig.hull.texture = bt;
      if (wl && rig.wingL && rig.wingL.texture !== wl) rig.wingL.texture = wl;
      if (wr && rig.wingR && rig.wingR.texture !== wr) rig.wingR.texture = wr;
      rig.hull.visible = Boolean(bt);
      if (rig.wingL) rig.wingL.visible = Boolean(wl);
      if (rig.wingR) rig.wingR.visible = Boolean(wr);
    }
    rig.underFx.clear(); rig.overFx.clear();
    return rig;
  }

  private ensureShadow(e: PooledEnemy): Sprite {
    let sh = this.shadows.get(e.id);
    if (!sh) {
      sh = new Sprite(Texture.EMPTY); sh.anchor.set(0.5); sh.alpha = 0.36;
      this.groundContainer.addChild(sh);
      this.shadows.set(e.id, sh);
    }
    const st = this.shad[e.kind as 'hive_carrier' | 'bee_worker' | 'bee_queen'];
    if (st && sh.texture !== st) sh.texture = st;
    sh.visible = Boolean(st);
    return sh;
  }

  render(sim: GameSimulation, pg: Graphics, ag: Graphics, shadeAt: (x: number, y: number) => number = () => 1): void {
    const t = sim.time;
    const seen = new Set<number>();

    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      if (e.kind !== 'hive_carrier' && e.kind !== 'bee_worker' && e.kind !== 'bee_queen') continue;
      seen.add(e.id);
      const bob = Math.sin(e.hoverPhase * 3.0) * 3.5;

      if (e.kind === 'hive_carrier') {
        const sh = this.ensureShadow(e);
        const shx = e.x + 80; const shy = e.y + 92 + bob;
        sh.alpha = 0.30 * shadeAt(shx, shy); sh.width = 267; sh.height = 267;
        sh.position.set(shx, shy);
        sh.rotation = e.angle + Math.PI * 0.5;

        const rig = this.ensureRig(e);
        const shk = e.defeated ? (Math.random() - 0.5) * 6 : 0;
        rig.container.scale.set(1.35);
        rig.container.position.set(e.x + shk, e.y + bob + shk);
        rig.container.rotation = e.angle + Math.PI * 0.5;
        rig.hull.width = 248; rig.hull.height = 248;
        rig.hull.tint = e.flash > 0.1 ? 0xfff0b0 : (e.state === 2 ? 0xffc098 : 0xffffff);

        if (!e.defeated) {
          const hot = e.state === 2;
          for (const sx of [-22, 22]) drawFlamePlume(rig.underFx, sx, 115, hot ? 48 : 36, hot ? 10 : 8.5, t + sx * 0.2, hot);
          for (const [px, py] of [[-83, -4], [83, -4], [-83, 66], [83, 66]]) {
            drawFlamePlume(rig.underFx, px, py, hot ? 32 : 24, hot ? 7.5 : 6, t * 1.1 + px * 0.08 + py * 0.04, hot);
          }
          const coreA = 0.16 + 0.12 * Math.sin(t * (hot ? 12 : 6));
          rig.overFx.ellipse(0, -1, 34, 46).fill({ color: e.shielded ? 0xffe466 : 0xffae28, alpha: coreA });
          if (e.shielded) drawHexShieldDome(rig.overFx, 108, t);
          drawEnemyArcHp(ag, e.x, e.y + bob, 124, e.hp / Math.max(1, e.maxHp));
        }
      } else if (e.kind === 'bee_queen') {
        const freq = e.state === 1 ? 156 : (e.phase2 ? 142 : 122);
        const flap = Math.sin(t * freq + e.id * 1.3);
        const sweep = Math.cos(t * freq + e.id * 1.3);
        const sh = this.ensureShadow(e);
        const shx = e.x + 70; const shy = e.y + 82 + bob;
        sh.alpha = 0.30 * shadeAt(shx, shy);
        sh.width = (144 + flap * 8) * 1.35; sh.height = (144 - flap * 4) * 1.35;
        sh.position.set(shx, shy);
        sh.rotation = e.angle + Math.PI * 0.5;

        const rig = this.ensureRig(e);
        const shk = e.defeated ? (Math.random() - 0.5) * 5 : 0;
        rig.container.scale.set(1.35);
        rig.container.position.set(e.x + shk, e.y + bob + shk);
        rig.container.rotation = e.angle + Math.PI * 0.5;
        rig.hull.width = 184; rig.hull.height = 184;
        const tint = e.flash > 0.1 ? 0xfff4c0 : (e.phase2 ? 0xffd0a0 : 0xffffff);
        rig.hull.tint = tint;

        if (rig.wingL && rig.wingR) {
          const bs = 184 / 256;
          const sy = 0.5 + 0.5 * (0.5 + 0.5 * flap);
          const sx = 0.92 + 0.1 * (0.5 + 0.5 * flap);
          const wa = 0.8 + 0.2 * Math.abs(flap);
          rig.wingL.scale.set(bs * sx, bs * sy); rig.wingR.scale.set(bs * sx, bs * sy);
          rig.wingL.rotation = -flap * 0.44; rig.wingR.rotation = flap * 0.44;
          rig.wingL.alpha = wa; rig.wingR.alpha = wa;
          rig.wingL.tint = tint; rig.wingR.tint = tint;
        }
        if (!e.defeated) {
          const blurA = 0.14 + 0.08 * Math.abs(sweep);
          rig.underFx.ellipse(-52, -24 + flap * 6, 40, 24 + Math.abs(sweep) * 5).fill({ color: 0xffea98, alpha: blurA });
          rig.underFx.ellipse(52, -24 + flap * 6, 40, 24 + Math.abs(sweep) * 5).fill({ color: 0xffea98, alpha: blurA });
          const glow = 0.24 + 0.16 * Math.sin(t * 10);
          rig.overFx.circle(-24, 26, 9).fill({ color: 0xffbe28, alpha: glow });
          rig.overFx.circle(24, 26, 9).fill({ color: 0xffbe28, alpha: glow });
          rig.overFx.circle(0, 69, 9 + Math.sin(t * 16) * 3).fill({ color: 0xa4ff48, alpha: 0.42 });
          drawEnemyArcHp(ag, e.x, e.y + bob, 89, e.hp / Math.max(1, e.maxHp));
        }
      } else {
        // Worker bee (alive buzzing vs realistic spinning dying fall!)
        const falling = e.state === 4;
        const fallRatio = falling ? clamp(e.deathTimer / 1.15, 0, 1) : 1;
        const sh = this.ensureShadow(e);
        const shx = e.x + 54 * fallRatio; const shy = e.y + 64 * fallRatio + (falling ? 0 : bob * 0.6);
        sh.width = 40 * (falling ? 0.35 + 0.65 * fallRatio : 1);
        sh.height = 40 * (falling ? 0.35 + 0.65 * fallRatio : 1);
        sh.position.set(shx, shy);
        sh.rotation = e.angle + Math.PI * 0.5;
        sh.alpha = (falling ? 0.24 * fallRatio : 0.28) * shadeAt(shx, shy);

        const rig = this.ensureRig(e);
        rig.container.position.set(e.x, e.y + (falling ? 0 : bob * 0.6));
        rig.container.rotation = e.angle + Math.PI * 0.5;
        rig.container.scale.set(falling ? 0.22 + 0.78 * fallRatio : 1);
        rig.hull.width = 58; rig.hull.height = 58;
        rig.hull.tint = falling ? 0x9aa48c : (e.flash > 0.1 ? 0xeaffb0 : 0xffffff);

        if (rig.wingL && rig.wingR) {
          rig.wingL.visible = Boolean(this.tex.bee_worker_wing_l) && !falling;
          rig.wingR.visible = Boolean(this.tex.bee_worker_wing_r) && !falling;
          if (!falling) {
            const flap = Math.sin(t * 148 + e.id * 2.1);
            const bs = 58 / 128;
            rig.wingL.scale.set(bs, bs * (0.55 + 0.45 * (0.5 + 0.5 * flap)));
            rig.wingR.scale.set(bs, bs * (0.55 + 0.45 * (0.5 + 0.5 * flap)));
            rig.wingL.rotation = -flap * 0.42; rig.wingR.rotation = flap * 0.42;
            rig.underFx.ellipse(-18, -7, 14, 9).fill({ color: 0xffe8a0, alpha: 0.14 });
            rig.underFx.ellipse(18, -7, 14, 9).fill({ color: 0xffe8a0, alpha: 0.14 });
          }
        }
        if (!falling) {
          if (e.state === 1) {
            pg.moveTo(e.x, e.y).lineTo(e.lockX, e.lockY).stroke({ width: 2, color: 0x8dff48, alpha: 0.6 });
            rig.overFx.circle(0, 23, 6 + Math.sin(t * 28) * 2).fill({ color: 0x9eff48, alpha: 0.7 });
          } else if (e.state === 2) {
            rig.overFx.poly([-4, 22, 4, 22, 0, 38], true).fill({ color: 0x8eff48, alpha: 0.65 });
          }
          if (e.hp < e.maxHp) drawEnemyArcHp(ag, e.x, e.y, 26, e.hp / Math.max(1, e.maxHp));
        }
      }
    }

    for (const [id, rig] of this.rigs) {
      if (!seen.has(id)) { rig.container.parent?.removeChild(rig.container); rig.container.destroy({ children: true }); this.rigs.delete(id); }
    }
    for (const [id, sh] of this.shadows) {
      if (!seen.has(id)) { sh.parent?.removeChild(sh); sh.destroy(); this.shadows.delete(id); }
    }
  }
}
