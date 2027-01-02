import { Container, Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { TerrainSample } from '../core/worldGen';
import type { TerrainLayer } from './terrainLayer';

const tmpS: TerrainSample = { elevation: 0, moisture: 0, biomeId: 'emerald' };

function hash2(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Living ground-plane ambient visuals mounted directly above TerrainLayer and BELOW the altitude haze veil:
 * - Shimmering ocean sunlight glints during day/dawn
 * - Animated chunk landmarks: rotating coastal lighthouse beams, factory chimney smoke, magma vent glows
 */
export class AmbientGroundLayer {
  readonly container = new Container();
  private readonly fxG = new Graphics();

  constructor() {
    this.container.addChild(this.fxG);
  }

  render(
    sim: GameSimulation,
    terrain: TerrainLayer,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    zoom: number,
    nightFactor: number
  ): void {
    const g = this.fxG;
    g.clear();
    const t = sim.time;
    const hw = vw / (2 * zoom) + 220;
    const hh = vh / (2 * zoom) + 220;

    // 1. Ocean sunlight shimmer glints
    if (nightFactor < 0.78) {
      const cell = 220;
      const minX = Math.floor((camX - hw) / cell);
      const maxX = Math.floor((camX + hw) / cell);
      const minY = Math.floor((camY - hh) / cell);
      const maxY = Math.floor((camY + hh) / cell);
      const dayA = (1 - nightFactor / 0.78) * 0.30;
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          const r0 = hash2(cx, cy);
          const r1 = hash2(cx + 19, cy - 11);
          const wx = (cx + 0.2 + r0 * 0.6) * cell;
          const wy = (cy + 0.2 + r1 * 0.6) * cell;
          if (sim.world.sampleInto(wx, wy, tmpS).elevation < 0.37) {
            const tw = Math.max(0, Math.sin(t * 2.4 + r0 * 14));
            if (tw > 0.22) {
              const len = 10 + tw * 16;
              g.moveTo(wx - len * 0.5, wy).lineTo(wx + len * 0.5, wy)
                .stroke({ width: 2.2, color: 0xeaf8ff, alpha: dayA * tw, cap: 'round' });
            }
          }
        }
      }
    }

    // 2. Animated landmarks from visible baked terrain chunks
    for (const c of terrain.cache.values()) {
      if (!c.sprite.visible || c.landmarks.length === 0) continue;
      for (let i = 0; i < c.landmarks.length; i++) {
        const lm = c.landmarks[i];
        if (lm.kind === 'lighthouse') {
          const a = t * 0.85 + lm.phase;
          const beamLen = 140 + nightFactor * 60;
          const alpha = 0.14 + nightFactor * 0.24;
          for (const side of [-1, 1]) {
            const ang = a + (side === 1 ? Math.PI : 0);
            g.moveTo(lm.x, lm.y)
              .lineTo(lm.x + Math.cos(ang - 0.14) * beamLen, lm.y + Math.sin(ang - 0.14) * beamLen)
              .lineTo(lm.x + Math.cos(ang + 0.14) * beamLen, lm.y + Math.sin(ang + 0.14) * beamLen)
              .closePath()
              .fill({ color: 0xffe698, alpha });
          }
          g.circle(lm.x, lm.y, 4.2).fill({ color: 0xfff5c0, alpha: 0.72 + nightFactor * 0.28 });
        } else if (lm.kind === 'smoke') {
          for (let k = 0; k < 3; k++) {
            const age = (t * 0.34 + k * 0.33 + lm.phase) % 1;
            const sx = lm.x + age * 28 + Math.sin(t * 1.4 + k) * 3;
            const sy = lm.y - age * 36;
            g.circle(sx, sy, 4.5 + age * 10).fill({ color: 0x3b4046, alpha: (1 - age) * 0.26 });
          }
        } else {
          // magma vent glow
          const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + lm.phase);
          g.circle(lm.x, lm.y, 16 + pulse * 8)
            .fill({ color: 0xff621e, alpha: (0.20 + nightFactor * 0.24) * pulse });
        }
      }
    }
  }
}
