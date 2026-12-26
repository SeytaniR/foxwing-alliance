import { Container, Graphics, Text } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';

/**
 * Pooled VFX particles & ultra-discrete floating numbers (Rule 6: never clutter bullet-hell!).
 */
export class FxLayer {
  readonly container = new Container();
  private readonly g = new Graphics();
  private readonly textPool: Text[] = [];

  constructor() {
    this.container.addChild(this.g);
    for (let i = 0; i < 20; i++) {
      const t = new Text({
        text: '',
        style: { fontFamily: 'sans-serif', fontSize: 10, fontWeight: '700', fill: '#fff4d2', stroke: { color: '#0b1016', width: 2.5 } }
      });
      t.anchor.set(0.5);
      t.visible = false;
      this.textPool.push(t);
      this.container.addChild(t);
    }
  }

  render(sim: GameSimulation): void {
    const g = this.g;
    g.clear();
    for (const pt of sim.particlePool.items) {
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const inv = 1 - t;
      if (pt.kind === 'ring') {
        const r = pt.size + (pt.r1 - pt.size) * (1 - inv * inv);
        g.circle(pt.x, pt.y, r).stroke({ width: 2 + inv * 3, color: pt.color, alpha: inv * 0.78 });
      } else if (pt.kind === 'arc') {
        g.moveTo(pt.x, pt.y).lineTo((pt.x + pt.x2) * 0.5 + (Math.random() - 0.5) * 18, (pt.y + pt.y2) * 0.5 + (Math.random() - 0.5) * 18).lineTo(pt.x2, pt.y2)
          .stroke({ width: 2.5 * inv + 0.8, color: pt.color, alpha: inv });
      } else if (pt.kind === 'fire') {
        g.circle(pt.x, pt.y, pt.size * (0.45 + inv * 0.7)).fill({ color: t < 0.35 ? 0xfff0a8 : 0xf47a28, alpha: inv * 0.85 });
      } else if (pt.kind === 'smoke') {
        g.circle(pt.x, pt.y, pt.size).fill({ color: 0x383838, alpha: inv * 0.28 });
      } else {
        g.circle(pt.x, pt.y, pt.size * inv + 0.6).fill({ color: pt.color, alpha: inv });
      }
    }

    // Subtle discrete floating text (Rule 6)
    for (let i = 0; i < this.textPool.length; i++) {
      const txt = this.textPool[i];
      const f = sim.floats[i];
      if (!f) { txt.visible = false; continue; }
      const inv = 1 - f.life / f.maxLife;
      txt.visible = true;
      txt.text = f.text;
      txt.style.fill = f.color;
      txt.alpha = Math.min(0.76, inv * 1.15);
      txt.position.set(f.x, f.y);
    }
  }
}
