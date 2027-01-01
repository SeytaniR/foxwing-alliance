import { Container, Sprite, Texture } from 'pixi.js';
import type { TerrainAssets } from './terrainAssets';

interface CloudPuff {
  sprite: Sprite;
  shadow: Sprite;
  variant: number;
  ox: number;
  oy: number;
  scale: number;
  speedMul: number;
  alpha: number;
}

/**
 * Two-plane painted cumulus cloud system:
 * - `shadowContainer` (0.92x parallax, offset +72/+84): drifts OVER terrain/islands/AA, BELOW altitude haze veil.
 * - `container` (0.78x parallax): painted sunlit cumulus deck BETWEEN altitude haze veil and flying aircraft!
 * Immediately sells crisp altitude depth while flying over ground targets.
 */
export class CloudLayer {
  readonly shadowContainer = new Container();
  readonly container = new Container();
  private readonly puffs: CloudPuff[] = [];
  private readonly fallbackTex: Texture;
  private upgradedToPainted = false;
  private readonly spanW = 3600;
  private readonly spanH = 2400;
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

    for (let i = 0; i < 26; i++) {
      const sp = new Sprite(this.fallbackTex);
      sp.anchor.set(0.5);
      const sh = new Sprite(this.fallbackTex);
      sh.anchor.set(0.5);
      sh.tint = 0x071320;
      const scale = 1.0 + ((i * 37) % 10) * 0.14;
      const alpha = 0.24 + ((i * 19) % 7) * 0.024;
      sp.scale.set(scale);
      sh.scale.set(scale * 0.94);
      sp.alpha = alpha;
      sh.alpha = alpha * 0.55;
      this.container.addChild(sp);
      this.shadowContainer.addChild(sh);
      this.puffs.push({
        sprite: sp,
        shadow: sh,
        variant: i % 4,
        ox: ((i * 547) % this.spanW) - this.spanW * 0.5,
        oy: ((i * 389) % this.spanH) - this.spanH * 0.5,
        scale,
        speedMul: 0.78 + (i % 4) * 0.14,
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
    this.driftX += 18 * stormMul * dt;
    this.driftY += 8 * stormMul * dt;
    const shDayFade = 1 - nightFactor * 0.55;

    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      // Cloud deck: 0.78x parallax sweeps visibly slower beneath flying planes
      const wx = camX + this.wrap(p.ox + this.driftX * p.speedMul - camX * 0.78, this.spanW);
      const wy = camY + this.wrap(p.oy + this.driftY * p.speedMul - camY * 0.78, this.spanH);
      p.sprite.position.set(wx, wy);
      p.sprite.tint = tint;
      p.sprite.alpha = Math.min(0.62, p.alpha * alphaMul);

      // Ground shadow: 0.92x parallax + sun offset (+72, +84) over islands and ocean
      const sx = camX + this.wrap(p.ox + this.driftX * p.speedMul - camX * 0.92, this.spanW) + 72;
      const sy = camY + this.wrap(p.oy + this.driftY * p.speedMul - camY * 0.92, this.spanH) + 84;
      p.shadow.position.set(sx, sy);
      p.shadow.alpha = Math.min(0.26, p.alpha * 0.72 * shDayFade * alphaMul);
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
