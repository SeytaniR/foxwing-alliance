import { Container, Sprite, Texture } from 'pixi.js';
import type { TerrainAssets } from './terrainAssets';

interface CloudPuff {
  sprite: Sprite;
  shadow: Sprite;
  variant: number;
  ox: number;
  oy: number;
  wx: number;
  wy: number;
  sx: number;
  sy: number;
  activeR: number;
  scale: number;
  speedMul: number;
  alpha: number;
}

const SUN_OFF_X = 68;
const SUN_OFF_Y = 80;

/**
 * World-space painted cumulus cloud system:
 * - Clouds move independently with a fixed steady breeze (never follow player steering!).
 * - Each cloud casts a matching ground shadow at fixed sun offset (+68, +80).
 * - Exposes `getSunlitShadowFactor(wx, wy)` so aircraft & boss shadows cleanly fade out
 *   whenever passing over clouds or cloud shadows (zero awkward double-shadow overlap).
 */
export class CloudLayer {
  readonly shadowContainer = new Container();
  readonly container = new Container();
  private readonly puffs: CloudPuff[] = [];
  private readonly fallbackTex: Texture;
  private upgradedToPainted = false;
  private readonly spanW = 4400;
  private readonly spanH = 3000;
  private driftX = 0;
  private driftY = 0;

  constructor(private readonly assets: TerrainAssets) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    const blobs: Array<[number, number, number, number]> = [
      [128, 86, 78, 0.72],
      [78, 94, 52, 0.58],
      [182, 92, 54, 0.55],
      [112, 62, 46, 0.6],
      [158, 66, 42, 0.52]
    ];
    for (const [bx, by, br, a] of blobs) {
      const g = ctx.createRadialGradient(bx, by - 6, br * 0.1, bx, by, br);
      g.addColorStop(0, `rgba(255, 248, 236, ${a})`);
      g.addColorStop(0.55, `rgba(224, 234, 244, ${a * 0.48})`);
      g.addColorStop(1, 'rgba(200, 218, 236, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    this.fallbackTex = Texture.from(c);

    for (let i = 0; i < 30; i++) {
      const sp = new Sprite(this.fallbackTex);
      sp.anchor.set(0.5);
      const sh = new Sprite(this.fallbackTex);
      sh.anchor.set(0.5);
      sh.tint = 0x071320;
      const scale = 1.0 + ((i * 37) % 10) * 0.14;
      const alpha = 0.30 + ((i * 19) % 7) * 0.026;
      sp.scale.set(scale);
      sh.scale.set(scale * 0.94);
      sp.alpha = alpha;
      sh.alpha = alpha * 0.42;
      this.container.addChild(sp);
      this.shadowContainer.addChild(sh);
      this.puffs.push({
        sprite: sp,
        shadow: sh,
        variant: i % 4,
        ox: ((i * 641) % this.spanW) - this.spanW * 0.5,
        oy: ((i * 449) % this.spanH) - this.spanH * 0.5,
        wx: 0,
        wy: 0,
        sx: 0,
        sy: 0,
        activeR: 112 * scale,
        scale,
        speedMul: 0.85 + (i % 4) * 0.1,
        alpha
      });
    }
  }

  private wrap(v: number, span: number): number {
    const h = span * 0.5;
    let r = (v + h) % span;
    if (r < 0) r += span;
    return r - h;
  }

  /**
   * Returns 1.0 in open sunlight and smoothly fades to 0.0 when `(wx, wy)` lies
   * inside a cloud puff or a cloud's ground shadow.
   */
  getSunlitShadowFactor(wx: number, wy: number): number {
    let factor = 1;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      const r = p.activeR;
      const r0 = r * 0.58;
      const dCloud = Math.hypot(wx - p.wx, wy - p.wy);
      if (dCloud < r) {
        const f = dCloud <= r0 ? 0 : (dCloud - r0) / (r - r0);
        if (f < factor) factor = f;
      }
      const dShad = Math.hypot(wx - p.sx, wy - p.sy);
      if (dShad < r) {
        const f = dShad <= r0 ? 0 : (dShad - r0) / (r - r0);
        if (f < factor) factor = f;
      }
      if (factor <= 0.01) return 0;
    }
    return factor;
  }

  update(camX: number, camY: number, dt: number, tint = 0xffffff, alphaMul = 1, nightFactor = 0): void {
    if (!this.upgradedToPainted && this.assets.cloudsReady) {
      this.upgradedToPainted = true;
      for (const p of this.puffs) {
        p.sprite.texture = this.assets.cloudTex[p.variant];
        p.shadow.texture = this.assets.cloudShadowTex[p.variant];
        p.shadow.tint = 0xffffff; // shadow canvas is already dark-tinted (#071320)
      }
    }

    const stormMul = alphaMul > 1.1 ? 1.45 : 1;
    this.driftX += 24 * stormMul * dt;
    this.driftY += 10 * stormMul * dt;
    const shDayFade = 1 - nightFactor * 0.55;

    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      // True world-anchored position: steady breeze independent of pilot heading!
      const wx = camX + this.wrap(p.ox + this.driftX * p.speedMul - camX, this.spanW);
      const wy = camY + this.wrap(p.oy + this.driftY * p.speedMul - camY, this.spanH);
      const sx = wx + SUN_OFF_X;
      const sy = wy + SUN_OFF_Y;
      p.wx = wx;
      p.wy = wy;
      p.sx = sx;
      p.sy = sy;
      p.sprite.position.set(wx, wy);
      p.sprite.tint = tint;
      p.sprite.alpha = Math.min(0.68, p.alpha * alphaMul);

      p.shadow.position.set(sx, sy);
      p.shadow.alpha = Math.min(0.15, p.alpha * 0.42 * shDayFade * alphaMul);
    }
  }

  destroy(): void {
    for (const p of this.puffs) {
      p.sprite.destroy();
      p.shadow.destroy();
    }
    this.fallbackTex.destroy(true);
  }
}
