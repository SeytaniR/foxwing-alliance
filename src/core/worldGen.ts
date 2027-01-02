import { SeededNoise } from './noise';
import { clamp } from './math';
import { BIOME_LIST, BiomeDef, BIOMES } from '../data/biomes';
import { WORLD_CONFIG } from '../data/balance';

export interface TerrainSample {
  elevation: number;
  moisture: number;
  biomeId: string;
}

/**
 * Finite 20-minute archipelago generator (390,000 x 390,000 px at max cruise).
 * Builds a compact 192x192 macro-map during the loading screen so mobile RAM stays tiny,
 * while individual 256px chunks are rendered on demand via LRU caching.
 */
export class FiniteWorldMap {
  readonly seed: number;
  readonly size = WORLD_CONFIG.size;
  readonly halfSize = WORLD_CONFIG.halfSize;
  readonly macroN = WORLD_CONFIG.macroGrid;
  readonly elevNoise: SeededNoise;
  readonly moistNoise: SeededNoise;
  readonly detailNoise: SeededNoise;
  readonly macroElev: Float32Array;
  readonly macroBiome: Uint8Array;
  ready = false;

  constructor(seed: number = WORLD_CONFIG.fixedSeed) {
    this.seed = seed >>> 0;
    this.elevNoise = new SeededNoise(this.seed);
    this.moistNoise = new SeededNoise(this.seed ^ 0x5f3759df);
    this.detailNoise = new SeededNoise(this.seed ^ 0x2c1b3c6d);
    this.macroElev = new Float32Array(this.macroN * this.macroN);
    this.macroBiome = new Uint8Array(this.macroN * this.macroN);
  }

  /**
   * Async chunked build yielding to UI so the loading screen animates smoothly.
   */
  async buildMacroMap(onProgress?: (pct: number) => void): Promise<void> {
    const N = this.macroN;
    const rowsPerSlice = 24;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const wx = ((x + 0.5) / N - 0.5) * this.size;
        const wy = ((y + 0.5) / N - 0.5) * this.size;
        const s = this.sample(wx, wy);
        const idx = y * N + x;
        this.macroElev[idx] = s.elevation;
        this.macroBiome[idx] = Math.max(0, BIOME_LIST.findIndex((b) => b.id === s.biomeId));
      }
      if (y % rowsPerSlice === 0) {
        onProgress?.(Math.round(((y + 1) / N) * 100));
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    this.ready = true;
    onProgress?.(100);
  }

  sampleInto(wx: number, wy: number, out: TerrainSample): TerrainSample {
    const edgeDist = Math.max(Math.abs(wx), Math.abs(wy)) / this.halfSize;
    const edgeFalloff = edgeDist > 0.9 ? clamp(1 - (edgeDist - 0.9) * 10, 0, 1) : 1;

    const base = this.elevNoise.fbm(wx * 0.00072, wy * 0.00072, 4);
    const det = this.detailNoise.sample2D(wx * 0.0028, wy * 0.0028) * 0.14;
    let elev = clamp((base * 0.9 + det) * edgeFalloff, 0, 1);

    const moist = this.moistNoise.fbm(wx * 0.00022, wy * 0.00022, 3);
    let biomeId = 'emerald';
    if (moist > 0.64) biomeId = 'cobalt';
    else if (moist < 0.34) biomeId = 'bronze';
    else if (elev > 0.66 && moist < 0.48) biomeId = 'ash';

    // Biome-specific landform architecture (not just palette swaps)
    if (biomeId === 'bronze' && elev > 0.54) {
      const stepE = Math.floor(elev * 13) / 13;
      elev = elev * 0.62 + stepE * 0.38;
    } else if (biomeId === 'ash' && elev > 0.56) {
      const ridge = 1 - Math.abs(this.detailNoise.sample2D(wx * 0.0042, wy * 0.0042) * 2 - 1);
      elev = clamp(elev + (ridge - 0.5) * 0.08, 0, 1);
    } else if (biomeId === 'cobalt' && elev > 0.38 && elev < 0.54) {
      const fjord = this.detailNoise.sample2D(wx * 0.0052, wy * 0.0052) - 0.5;
      elev = clamp(elev + fjord * 0.055, 0, 1);
    }

    out.elevation = elev;
    out.moisture = moist;
    out.biomeId = biomeId;
    return out;
  }

  sample(wx: number, wy: number): TerrainSample {
    return this.sampleInto(wx, wy, { elevation: 0, moisture: 0, biomeId: 'emerald' });
  }

  getBiomeDef(biomeId: string): BiomeDef {
    return BIOMES[biomeId] ?? BIOMES.emerald;
  }

  private getBiomeColor(biomeId: string, e: number, out: [number, number, number]): void {
    const b = this.getBiomeDef(biomeId);
    let c0: [number, number, number];
    let c1: [number, number, number];
    let t: number;

    if (e < 0.40) {
      c0 = b.waterDeep; c1 = b.waterShallow; t = e / 0.40;
    } else if (e < 0.48) {
      c0 = b.waterShallow; c1 = b.sand; t = (e - 0.40) / 0.08;
    } else if (e < 0.54) {
      c0 = b.sand; c1 = b.grassLow; t = (e - 0.48) / 0.06;
    } else if (e < 0.69) {
      c0 = b.grassLow; c1 = b.grassHigh; t = (e - 0.54) / 0.15;
    } else if (e < 0.84) {
      c0 = b.grassHigh; c1 = b.rock; t = clamp((e - 0.69) / 0.15, 0, 1);
    } else {
      c0 = b.rock;
      if (biomeId === 'cobalt' || biomeId === 'emerald') c1 = [210, 218, 224];
      else if (biomeId === 'bronze') c1 = [212, 168, 114];
      else c1 = [48, 44, 46];
      t = clamp((e - 0.84) / 0.14, 0, 1);
    }
    out[0] = c0[0] + (c1[0] - c0[0]) * t;
    out[1] = c0[1] + (c1[1] - c0[1]) * t;
    out[2] = c0[2] + (c1[2] - c0[2]) * t;
  }

  private readonly blendTmp: [number, number, number] = [0, 0, 0];

  getColor(sample: TerrainSample, out: [number, number, number]): [number, number, number] {
    const e = sample.elevation;
    const m = sample.moisture;
    this.getBiomeColor(sample.biomeId, e, out);
    // Soft moisture cross-fade eliminating hard curved biome borders
    if (m > 0.28 && m < 0.40) {
      const k = (m - 0.28) / 0.12;
      this.getBiomeColor('bronze', e, out);
      this.getBiomeColor('emerald', e, this.blendTmp);
      out[0] += (this.blendTmp[0] - out[0]) * k;
      out[1] += (this.blendTmp[1] - out[1]) * k;
      out[2] += (this.blendTmp[2] - out[2]) * k;
    } else if (m > 0.58 && m < 0.70) {
      const k = (m - 0.58) / 0.12;
      this.getBiomeColor('emerald', e, out);
      this.getBiomeColor('cobalt', e, this.blendTmp);
      out[0] += (this.blendTmp[0] - out[0]) * k;
      out[1] += (this.blendTmp[1] - out[1]) * k;
      out[2] += (this.blendTmp[2] - out[2]) * k;
    }
    out[0] = Math.round(out[0]);
    out[1] = Math.round(out[1]);
    out[2] = Math.round(out[2]);
    return out;
  }
}
