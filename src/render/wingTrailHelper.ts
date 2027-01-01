import type { Graphics } from 'pixi.js';
import type { PlayerState } from '../core/simTypes';

interface TrailPt {
  x: number;
  y: number;
  a: number;
}

const MAX_PTS = 14;

/**
 * Renders subtle tapering white/pale-cyan wingtip condensation vortices when the player
 * banks hard or boosts, reinforcing airborne speed and altitude separation above clouds.
 */
export class WingTrailHelper {
  private readonly left: TrailPt[] = [];
  private readonly right: TrailPt[] = [];
  private wasInVeil = false;

  clear(): void {
    this.left.length = 0;
    this.right.length = 0;
  }

  updateAndDraw(pg: Graphics, p: PlayerState, inVeil: boolean): void {
    if (inVeil !== this.wasInVeil) {
      this.wasInVeil = inVeil;
      this.clear();
    }
    if (p.hp <= 0) {
      this.clear();
      return;
    }

    const active = Math.abs(p.bank) > 0.14 || p.boostHeat > 0.08;
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    const perpX = -sin;
    const perpY = cos;
    const span = 38;
    const back = 10;

    if (active) {
      const intensity = Math.min(1, Math.max(Math.abs(p.bank) * 1.1, p.boostHeat * 1.15));
      this.left.push({ x: p.x - cos * back + perpX * span, y: p.y - sin * back + perpY * span, a: intensity });
      this.right.push({ x: p.x - cos * back - perpX * span, y: p.y - sin * back - perpY * span, a: intensity });
      if (this.left.length > MAX_PTS) this.left.shift();
      if (this.right.length > MAX_PTS) this.right.shift();
    } else if (this.left.length > 0) {
      this.left.shift();
      this.right.shift();
    }

    this.drawRibbon(pg, this.left, p.boostHeat > 0.2 ? 0xc2f6ff : 0xf4fbff);
    this.drawRibbon(pg, this.right, p.boostHeat > 0.2 ? 0xc2f6ff : 0xf4fbff);
  }

  private drawRibbon(pg: Graphics, pts: TrailPt[], color: number): void {
    const n = pts.length;
    if (n < 2) return;
    for (let i = 1; i < n; i++) {
      const k = i / (n - 1);
      const a0 = pts[i - 1];
      const a1 = pts[i];
      if (Math.hypot(a1.x - a0.x, a1.y - a0.y) > 95) continue;
      pg.moveTo(a0.x, a0.y)
        .lineTo(a1.x, a1.y)
        .stroke({ width: 1.0 + k * 2.2, color, alpha: k * a1.a * 0.34, cap: 'round' });
    }
  }
}
