import { Container, Sprite, Texture } from 'pixi.js';

interface CloudPuff {
  sprite: Sprite;
  ox: number;
  oy: number;
  scale: number;
  speedMul: number;
  alpha: number;
}

/**
 * Mid-altitude parallax cloud veil rendered BETWEEN the ground layer
 * (terrain, AA bunkers, ground shadows) and the air layer (player & flying enemies).
 * Creates instant, unmistakable Ground vs. Air depth separation!
 */
export class CloudLayer {
  readonly container = new Container();
  private readonly puffs: CloudPuff[] = [];
  private readonly tex: Texture;
  private readonly spanW = 2200;
  private readonly spanH = 1500;
  private driftX = 0;
  private driftY = 0;

  constructor() {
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
    this.tex = Texture.from(c);

    // Deterministic evenly-distributed mid-altitude cloud field
    for (let i = 0; i < 16; i++) {
      const sp = new Sprite(this.tex);
      sp.anchor.set(0.5);
      const scale = 1.15 + ((i * 37) % 10) * 0.16;
      const alpha = 0.2 + ((i * 19) % 7) * 0.022;
      sp.scale.set(scale);
      sp.alpha = alpha;
      this.container.addChild(sp);
      this.puffs.push({
        sprite: sp,
        ox: ((i * 547) % this.spanW) - this.spanW * 0.5,
        oy: ((i * 389) % this.spanH) - this.spanH * 0.5,
        scale,
        speedMul: 0.8 + (i % 4) * 0.12,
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

  update(camX: number, camY: number, dt: number, tint = 0xffffff, alphaMul = 1): void {
    const stormMul = alphaMul > 1.1 ? 1.45 : 1;
    this.driftX += 18 * stormMul * dt;
    this.driftY += 8 * stormMul * dt;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      // Subtle 0.88x altitude parallax so clouds clearly sit below the flying plane
      const wx = camX + this.wrap(p.ox + this.driftX * p.speedMul - camX * 0.88, this.spanW);
      const wy = camY + this.wrap(p.oy + this.driftY * p.speedMul - camY * 0.88, this.spanH);
      p.sprite.position.set(wx, wy);
      p.sprite.tint = tint;
      p.sprite.alpha = Math.min(0.62, p.alpha * alphaMul);
    }
  }

  destroy(): void {
    for (const p of this.puffs) p.sprite.destroy();
    this.tex.destroy(true);
  }
}
