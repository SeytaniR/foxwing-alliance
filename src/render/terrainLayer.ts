import { Container, Sprite, Texture } from 'pixi.js';
import { FiniteWorldMap, TerrainSample } from '../core/worldGen';
import { WORLD_CONFIG } from '../data/balance';
import { clamp } from '../core/math';

interface CachedChunk {
  key: string;
  cx: number;
  cy: number;
  canvas: HTMLCanvasElement;
  texture: Texture;
  sprite: Sprite;
  lastUsed: number;
}

/**
 * On-demand 256px terrain chunk renderer with strict LRU cache (Rule 9).
 * Prevents RAM bloat on the giant 390,000x390,000 px world.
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
  private readonly tmpSample: TerrainSample = { elevation: 0, moisture: 0, biomeId: 'emerald' };
  private readonly tmpRgb: [number, number, number] = [0, 0, 0];
  private frameCounter = 0;

  constructor(private readonly world: FiniteWorldMap) {
    this.tmpCanvas = document.createElement('canvas');
    this.tmpCanvas.width = this.gridN + 2;
    this.tmpCanvas.height = this.gridN + 2;
    this.tmpCtx = this.tmpCanvas.getContext('2d')!;
    this.tmpImg = this.tmpCtx.createImageData(this.gridN + 2, this.gridN + 2);
  }

  private bake(cx: number, cy: number): CachedChunk {
    const key = `${cx},${cy}`;
    const canvas = document.createElement('canvas');
    canvas.width = this.chunkSize;
    canvas.height = this.chunkSize;
    const ctx = canvas.getContext('2d')!;

    const n = this.gridN;
    const stride = n + 2;
    const data = this.tmpImg.data;
    const wx0 = cx * this.chunkSize;
    const wy0 = cy * this.chunkSize;

    for (let gy = -1; gy <= n; gy++) {
      const wy = wy0 + (gy + 0.5) * this.step;
      for (let gx = -1; gx <= n; gx++) {
        const wx = wx0 + (gx + 0.5) * this.step;
        this.world.sampleInto(wx, wy, this.tmpSample);
        const rgb = this.world.getColor(this.tmpSample, this.tmpRgb);
        const shade = this.tmpSample.elevation > 0.48
          ? clamp(0.92 + Math.sin(wx * 0.009 + wy * 0.007) * 0.08, 0.8, 1.1)
          : clamp(0.96 + Math.sin(wx * 0.025 + wy * 0.02) * 0.04, 0.9, 1.04);
        const idx = ((gy + 1) * stride + (gx + 1)) * 4;
        data[idx] = clamp(Math.round(rgb[0] * shade), 0, 255);
        data[idx + 1] = clamp(Math.round(rgb[1] * shade), 0, 255);
        data[idx + 2] = clamp(Math.round(rgb[2] * shade), 0, 255);
        data[idx + 3] = 255;
      }
    }

    this.tmpCtx.putImageData(this.tmpImg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.tmpCanvas, 1, 1, n, n, 0, 0, this.chunkSize, this.chunkSize);

    const texture = Texture.from(canvas);
    const sprite = new Sprite(texture);
    sprite.x = wx0;
    sprite.y = wy0;
    sprite.width = this.chunkSize + 0.5;
    sprite.height = this.chunkSize + 0.5;
    this.container.addChild(sprite);

    const item: CachedChunk = { key, cx, cy, canvas, texture, sprite, lastUsed: this.frameCounter };
    this.cache.set(key, item);
    return item;
  }

  update(camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
    this.frameCounter++;
    const hw = viewW / (2 * zoom) + this.chunkSize * 0.6;
    const hh = viewH / (2 * zoom) + this.chunkSize * 0.6;
    const minCx = Math.floor((camX - hw) / this.chunkSize);
    const maxCx = Math.floor((camX + hw) / this.chunkSize);
    const minCy = Math.floor((camY - hh) / this.chunkSize);
    const maxCy = Math.floor((camY + hh) / this.chunkSize);

    let budget = 2;
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cy}`;
        const existing = this.cache.get(key);
        if (existing) {
          existing.lastUsed = this.frameCounter;
          existing.sprite.visible = true;
        } else if (budget > 0) {
          budget--;
          this.bake(cx, cy);
        }
      }
    }

    // Hide offscreen & evict oldest if over LRU cap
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
