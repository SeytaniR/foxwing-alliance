import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { TerrainSample } from '../core/worldGen';
import type { TerrainAssets } from './terrainAssets';
import type { TerrainLayer } from './terrainLayer';

interface Barge {
  x: number;
  y: number;
  angle: number;
  speed: number;
  phase: number;
  active: boolean;
}

const tmpS: TerrainSample = { elevation: 0, moisture: 0, biomeId: 'emerald' };

function hash2(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Living ground-plane ambient visuals mounted directly above TerrainLayer and BELOW the altitude haze veil:
 * - Shimmering ocean sunlight glints during day/dawn
 * - 8 pooled dieselpunk cargo barges cruising deep water with V-wakes & drifting smoke
 * - Animated chunk landmarks: rotating coastal lighthouse beams, factory chimney smoke, magma vent glows
 */
export class AmbientGroundLayer {
  readonly container = new Container();
  private readonly fxG = new Graphics();
  private readonly bargeSprites: Sprite[] = [];
  private readonly barges: Barge[] = [];

  constructor(private readonly assets: TerrainAssets) {
    this.container.addChild(this.fxG);
    for (let i = 0; i < 8; i++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      sp.visible = false;
      sp.tint = 0xcad8e2;
      this.container.addChild(sp);
      this.bargeSprites.push(sp);
      this.barges.push({ x: 0, y: 0, angle: 0, speed: 28 + (i % 4) * 3.2, phase: i * 1.7, active: false });
    }
  }

  private tryRespawnBarge(b: Barge, idx: number, sim: GameSimulation, camX: number, camY: number, span: number): void {
    const t = Math.floor(sim.time * 0.2);
    for (let a = 0; a < 10; a++) {
      const h0 = hash2(idx * 31 + a, t + Math.round(camX * 0.002));
      const h1 = hash2(idx * 47 + a, t + Math.round(camY * 0.002));
      const ang = h0 * Math.PI * 2;
      const dist = span * (0.45 + h1 * 0.55);
      const nx = camX + Math.cos(ang) * dist;
      const ny = camY + Math.sin(ang) * dist;
      if (nx * nx + ny * ny < 420 * 420) continue;
      if (sim.world.sampleInto(nx, ny, tmpS).elevation < 0.34) {
        b.x = nx;
        b.y = ny;
        b.angle = h1 * Math.PI * 2;
        b.active = true;
        return;
      }
    }
    b.active = false;
  }

  render(
    sim: GameSimulation,
    terrain: TerrainLayer,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    zoom: number,
    nightFactor: number,
    dt: number
  ): void {
    const g = this.fxG;
    g.clear();
    const t = sim.time;
    const hw = vw / (2 * zoom) + 220;
    const hh = vh / (2 * zoom) + 220;
    const maxRange = Math.max(hw, hh) + 460;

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

    // 2. Cruising dieselpunk cargo barges on deep ocean
    const bTex = this.assets.bargeTex;
    for (let i = 0; i < this.barges.length; i++) {
      const b = this.barges[i];
      const sp = this.bargeSprites[i];
      if (!b.active || Math.hypot(b.x - camX, b.y - camY) > maxRange) {
        this.tryRespawnBarge(b, i, sim, camX, camY, Math.max(hw, hh));
      }
      if (!b.active || !bTex) {
        sp.visible = false;
        continue;
      }

      // Steer gently away from approaching coastlines
      const lookX = b.x + Math.cos(b.angle) * 110;
      const lookY = b.y + Math.sin(b.angle) * 110;
      if (sim.world.sampleInto(lookX, lookY, tmpS).elevation > 0.34) {
        b.angle += dt * (i % 2 === 0 ? 1.1 : -1.1);
      } else {
        b.angle += Math.sin(t * 0.25 + b.phase) * 0.08 * dt;
      }
      b.x += Math.cos(b.angle) * b.speed * dt;
      b.y += Math.sin(b.angle) * b.speed * dt;

      if (Math.abs(b.x - camX) > hw + 80 || Math.abs(b.y - camY) > hh + 80) {
        sp.visible = false;
        continue;
      }

      const ca = Math.cos(b.angle);
      const sa = Math.sin(b.angle);
      const px = -sa;
      const py = ca;
      // V-shaped white water wake + bow foam
      const sternX = b.x - ca * 18;
      const sternY = b.y - sa * 18;
      for (const side of [-1, 1]) {
        g.moveTo(sternX + px * side * 4, sternY + py * side * 4)
          .lineTo(b.x - ca * 68 + px * side * 22, b.y - sa * 68 + py * side * 22)
          .stroke({ width: 3.0, color: 0xdff2fa, alpha: 0.34, cap: 'round' });
      }
      g.circle(b.x + ca * 21, b.y + sa * 21, 5).fill({ color: 0xeaf8ff, alpha: 0.4 });
      // Tiny drifting coal smoke puffs trailing stern
      for (let k = 0; k < 2; k++) {
        const age = (t * 0.6 + k * 0.5 + b.phase) % 1;
        g.circle(b.x - ca * (6 + age * 26) + age * 14, b.y - sa * (6 + age * 26) - age * 12, 3.2 + age * 6.5)
          .fill({ color: 0x38444e, alpha: (1 - age) * 0.24 });
      }

      sp.visible = true;
      if (sp.texture !== bTex) sp.texture = bTex;
      sp.position.set(b.x, b.y);
      sp.rotation = b.angle + Math.PI * 0.5;
      // Crop aspect of barge sprite inside 128x128 cell (narrow hull ~42x112)
      sp.width = 48;
      sp.height = 48;
    }

    // 3. Animated landmarks from visible baked terrain chunks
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
