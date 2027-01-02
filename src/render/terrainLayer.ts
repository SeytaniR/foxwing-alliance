import { Container, Sprite, Texture } from 'pixi.js';
import { FiniteWorldMap, TerrainSample } from '../core/worldGen';
import { WORLD_CONFIG } from '../data/balance';
import { BIOME_LIST } from '../data/biomes';
import { clamp } from '../core/math';
import type { TerrainAssets, SurfaceSwatch } from './terrainAssets';
import { stampChunkProps, type ChunkLandmark } from './terrainPropBaker';

export interface CachedChunk {
  key: string;
  cx: number;
  cy: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: Texture;
  sprite: Sprite;
  lastUsed: number;
  assetVersion: number;
  landmarks: ChunkLandmark[];
}

/**
 * On-demand 256px terrain chunk renderer with strict LRU cache (Rule 9).
 * Combines directional NW hillshade, shoreline foam/reef shallows,
 * painted seamless surface grain, and deterministic biome props at ~0 per-frame cost.
 */
export class TerrainLayer {
  readonly container = new Container();
  readonly cache = new Map<string, CachedChunk>();
  private readonly chunkSize = WORLD_CONFIG.chunkSize;
  private readonly step = WORLD_CONFIG.tileStep;
  private readonly gridN = this.chunkSize / this.step;
  private readonly maxChunks = WORLD_CONFIG.maxCachedChunks;
  private readonly tmpCanvas: HTMLCanvasElement;
  private readonly tmpCtx: CanvasRenderingContext2D;
  private readonly tmpImg: ImageData;
  private readonly elevBuf: Float32Array;
  private readonly biomeBuf: Uint8Array;
  private readonly tmpSample: TerrainSample = { elevation: 0, moisture: 0, biomeId: 'emerald' };
  private readonly tmpRgb: [number, number, number] = [0, 0, 0];
  private frameCounter = 0;

  constructor(private readonly world: FiniteWorldMap, private readonly assets: TerrainAssets) {
    const stride = this.gridN + 2;
    this.tmpCanvas = document.createElement('canvas');
    this.tmpCanvas.width = stride;
    this.tmpCanvas.height = stride;
    this.tmpCtx = this.tmpCanvas.getContext('2d')!;
    this.tmpImg = this.tmpCtx.createImageData(stride, stride);
    this.elevBuf = new Float32Array(stride * stride);
    this.biomeBuf = new Uint8Array(stride * stride);
    this.assets.onTerrainReady(() => this.markAllDirty());
  }

  private markAllDirty(): void {
    for (const c of this.cache.values()) c.assetVersion = -1;
  }

  private pickSwatch(e: number, biomeId: string): SurfaceSwatch {
    if (e < 0.415) return 'water';
    if (biomeId === 'ash' || e > 0.68) return 'basalt';
    if (biomeId === 'bronze' || e < 0.49) return 'canyon';
    return 'meadow';
  }

  private bakeInto(item: CachedChunk | null, cx: number, cy: number): CachedChunk {
    const key = `${cx},${cy}`;
    const n = this.gridN;
    const stride = n + 2;
    const data = this.tmpImg.data;
    const wx0 = cx * this.chunkSize;
    const wy0 = cy * this.chunkSize;

    // Pass 1: sample elevations & biome indices into flat buffers
    for (let gy = -1; gy <= n; gy++) {
      const wy = wy0 + (gy + 0.5) * this.step;
      const rowOff = (gy + 1) * stride;
      for (let gx = -1; gx <= n; gx++) {
        const wx = wx0 + (gx + 0.5) * this.step;
        this.world.sampleInto(wx, wy, this.tmpSample);
        const bi = BIOME_LIST.findIndex((b) => b.id === this.tmpSample.biomeId);
        this.elevBuf[rowOff + gx + 1] = this.tmpSample.elevation;
        this.biomeBuf[rowOff + gx + 1] = bi >= 0 ? bi : 0;
      }
    }

    // Pass 2: sample full -1..n halo so bilinear edge upscale never blends with transparent black
    for (let gy = -1; gy <= n; gy++) {
      const wy = wy0 + (gy + 0.5) * this.step;
      const ry = gy + 1;
      const rOff = ry * stride;
      const rUp = Math.max(0, ry - 1) * stride;
      const rDn = Math.min(stride - 1, ry + 1) * stride;
      for (let gx = -1; gx <= n; gx++) {
        const wx = wx0 + (gx + 0.5) * this.step;
        const col = gx + 1;
        const cL = Math.max(0, col - 1);
        const cR = Math.min(stride - 1, col + 1);
        const pIdx = rOff + col;
        const e = this.elevBuf[pIdx];
        const bId = BIOME_LIST[this.biomeBuf[pIdx]]?.id ?? 'emerald';
        this.tmpSample.elevation = e;
        this.tmpSample.biomeId = bId;
        this.tmpSample.moisture = this.world.moistNoise.fbm(wx * 0.00022, wy * 0.00022, 3);
        const rgb = this.world.getColor(this.tmpSample, this.tmpRgb);

        const dx = this.elevBuf[rOff + cR] - this.elevBuf[rOff + cL];
        const dy = this.elevBuf[rDn + col] - this.elevBuf[rUp + col];
        const slope = Math.hypot(dx, dy);

        let shade = 1.0;
        if (e > 0.44) {
          const hill = clamp(1.02 - (dx + dy) * 5.8, 0.70, 1.24);
          const cliff = slope > 0.028 ? clamp(1 - (slope - 0.028) * 4.5, 0.78, 1.0) : 1.0;
          shade = hill * cliff;
        } else {
          shade = 0.96 + Math.sin(wx * 0.018 + wy * 0.015) * 0.035;
        }

        const grain = this.assets.sampleGrain(this.pickSwatch(e, bId), wx, wy);
        let r = rgb[0] * shade * grain;
        let g = rgb[1] * shade * grain;
        let b = rgb[2] * shade * grain;

        // Turquoise shallow reef tint & organic white breaking surf along coastlines
        if (e >= 0.33 && e < 0.405) {
          const rt = clamp((e - 0.33) / 0.075, 0, 1) * 0.24;
          r = r * (1 - rt) + 46 * rt;
          g = g * (1 - rt) + 178 * rt;
          b = b * (1 - rt) + 194 * rt;
        }
        if (e >= 0.392 && e < 0.432) {
          const surfN = this.world.detailNoise.sample2D(wx * 0.018, wy * 0.018);
          const band = 1 - Math.abs(e - 0.412) / 0.02;
          const foam = clamp(band * (0.65 + surfN * 0.7) - 0.28, 0, 1);
          if (foam > 0.01) {
            r = r * (1 - foam * 0.72) + 234 * (foam * 0.72);
            g = g * (1 - foam * 0.72) + 244 * (foam * 0.72);
            b = b * (1 - foam * 0.72) + 248 * (foam * 0.72);
          }
        }

        const idx = pIdx * 4;
        data[idx] = clamp(Math.round(r), 0, 255);
        data[idx + 1] = clamp(Math.round(g), 0, 255);
        data[idx + 2] = clamp(Math.round(b), 0, 255);
        data[idx + 3] = 255;
      }
    }

    this.tmpCtx.putImageData(this.tmpImg, 0, 0);

    let chunk = item;
    if (!chunk) {
      const canvas = document.createElement('canvas');
      canvas.width = this.chunkSize;
      canvas.height = this.chunkSize;
      const ctx = canvas.getContext('2d')!;
      const texture = Texture.from(canvas);
      texture.source.addressMode = 'clamp-to-edge';
      const sprite = new Sprite(texture);
      sprite.x = wx0;
      sprite.y = wy0;
      sprite.width = this.chunkSize + 0.8;
      sprite.height = this.chunkSize + 0.8;
      this.container.addChild(sprite);
      chunk = { key, cx, cy, canvas, ctx, texture, sprite, lastUsed: this.frameCounter, assetVersion: this.assets.version, landmarks: [] };
      this.cache.set(key, chunk);
    }

    chunk.ctx.imageSmoothingEnabled = true;
    chunk.ctx.drawImage(this.tmpCanvas, 1, 1, n, n, 0, 0, this.chunkSize, this.chunkSize);
    stampChunkProps(chunk.ctx, cx, cy, this.chunkSize, this.world, this.assets, chunk.landmarks);
    chunk.assetVersion = this.assets.version;
    chunk.lastUsed = this.frameCounter;
    chunk.texture.source.update();
    return chunk;
  }

  update(camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
    this.frameCounter++;
    const hw = viewW / (2 * zoom) + this.chunkSize * 0.6;
    const hh = viewH / (2 * zoom) + this.chunkSize * 0.6;
    const minCx = Math.floor((camX - hw) / this.chunkSize);
    const maxCx = Math.floor((camX + hw) / this.chunkSize);
    const minCy = Math.floor((camY - hh) / this.chunkSize);
    const maxCy = Math.floor((camY + hh) / this.chunkSize);

    let budget = 6;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cy}`;
        const existing = this.cache.get(key);
        if (existing) {
          existing.lastUsed = this.frameCounter;
          existing.sprite.visible = true;
          if (existing.assetVersion !== this.assets.version && budget > 0) {
            budget--;
            this.bakeInto(existing, cx, cy);
          }
        } else if (budget > 0) {
          budget--;
          this.bakeInto(null, cx, cy);
        }
      }
    }

    for (const c of this.cache.values()) {
      if (c.lastUsed !== this.frameCounter) c.sprite.visible = false;
    }
    if (this.cache.size > this.maxChunks) {
      const sorted = [...this.cache.values()].sort((a, b) => a.lastUsed - b.lastUsed);
      const drop = this.cache.size - this.maxChunks;
      for (let i = 0; i < drop; i++) {
        const old = sorted[i];
        this.container.removeChild(old.sprite);
        old.sprite.destroy();
        old.texture.destroy(true);
        this.cache.delete(old.key);
      }
    }
  }

  destroy(): void {
    for (const c of this.cache.values()) {
      c.sprite.destroy();
      c.texture.destroy(true);
    }
    this.cache.clear();
  }
}
