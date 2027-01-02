import type { FiniteWorldMap, TerrainSample } from '../core/worldGen';
import { PROP_GRID, type PropId, type TerrainAssets } from './terrainAssets';

export interface ChunkLandmark {
  kind: 'lighthouse' | 'smoke' | 'magma';
  x: number;
  y: number;
  phase: number;
}

function hash3(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const tmpSample: TerrainSample = { elevation: 0, moisture: 0, biomeId: 'emerald' };
const tmpNear: TerrainSample = { elevation: 0, moisture: 0, biomeId: 'emerald' };

function stampProp(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  id: PropId,
  lx: number,
  ly: number,
  size: number,
  rot: number
): void {
  const [col, row] = PROP_GRID[id];
  const sx = col * 128;
  const sy = row * 128;
  // Subtle contact shadow anchoring prop physically into the ground
  ctx.save();
  ctx.translate(lx + 3, ly + 4);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(8, 16, 20, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.08, size * 0.42, size * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(lx, ly);
  ctx.rotate(rot);
  ctx.drawImage(img, sx, sy, 128, 128, -size * 0.5, -size * 0.5, size, size);
  ctx.restore();
}

function hasDeepWaterNeighbor(world: FiniteWorldMap, wx: number, wy: number): boolean {
  const d = 34;
  if (world.sampleInto(wx + d, wy, tmpNear).elevation < 0.39) return true;
  if (world.sampleInto(wx - d, wy, tmpNear).elevation < 0.39) return true;
  if (world.sampleInto(wx, wy + d, tmpNear).elevation < 0.39) return true;
  if (world.sampleInto(wx, wy - d, tmpNear).elevation < 0.39) return true;
  return false;
}

/**
 * Deterministically stamps painted dieselpunk props (forests, farms, mesas, oil derricks,
 * factories, ruins, lighthouses, foundries, magma vents) onto a 256px terrain chunk canvas
 * and reports animated landmark positions back to AmbientGroundLayer.
 */
export function stampChunkProps(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  chunkSize: number,
  world: FiniteWorldMap,
  assets: TerrainAssets,
  landmarksOut: ChunkLandmark[]
): void {
  landmarksOut.length = 0;
  const img = assets.propsImg;
  if (!img) return;

  const wx0 = cx * chunkSize;
  const wy0 = cy * chunkSize;
  const margin = 32;
  const cellSpan = (chunkSize - margin * 2) / 3;

  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      const idx = gy * 3 + gx;
      const r0 = hash3(cx, cy, idx * 7 + 1);
      const r1 = hash3(cx, cy, idx * 7 + 2);
      const r2 = hash3(cx, cy, idx * 7 + 3);
      const r3 = hash3(cx, cy, idx * 7 + 4);
      const r4 = hash3(cx, cy, idx * 7 + 5);

      const lx = margin + (gx + 0.18 + r0 * 0.64) * cellSpan;
      const ly = margin + (gy + 0.18 + r1 * 0.64) * cellSpan;
      const wx = wx0 + lx;
      const wy = wy0 + ly;

      // Keep clear air/sea zone around Base Central
      if (wx * wx + wy * wy < 340 * 340) continue;

      world.sampleInto(wx, wy, tmpSample);
      const e = tmpSample.elevation;
      const bio = tmpSample.biomeId;

      // Coastal Lighthouse
      if (e >= 0.42 && e <= 0.485 && r2 < 0.14 && hasDeepWaterNeighbor(world, wx, wy)) {
        stampProp(ctx, img, 'lighthouse', lx, ly, 46 + r3 * 8, (r4 - 0.5) * 0.14);
        landmarksOut.push({ kind: 'lighthouse', x: wx, y: wy - 6, phase: r3 * Math.PI * 2 });
        continue;
      }

      if (e < 0.50) continue;

      // Biome-specific land prop density & selection
      const eR = world.sampleInto(wx + 12, wy, tmpNear).elevation;
      const eD = world.sampleInto(wx, wy + 12, tmpNear).elevation;
      const slope = Math.hypot(eR - e, eD - e);
      const flat = slope < 0.025;

      let pick: PropId | null = null;
      let size = 44 + r3 * 14;
      let fullSpin = false;

      if (bio === 'emerald') {
        if (e > 0.67) {
          if (r2 < 0.40) { pick = 'stone_boulders'; fullSpin = true; size = 38 + r3 * 12; }
          else if (r2 < 0.64) { pick = 'pine_cluster'; size = 48 + r3 * 12; }
        } else if (e >= 0.52 && e <= 0.64 && flat && r2 < 0.07) {
          pick = 'farm_house'; size = 46 + r3 * 8;
        } else if (tmpSample.moisture > 0.50 && r2 < 0.48) {
          pick = 'pine_cluster'; size = 48 + r3 * 12;
        } else if (r2 < 0.44) {
          pick = 'oak_grove'; fullSpin = true; size = 46 + r3 * 12;
        } else if (r2 < 0.49 && flat) {
          pick = 'ruin_arch'; size = 40 + r3 * 8;
        }
      } else if (bio === 'bronze') {
        if (e > 0.65 && r2 < 0.46) {
          pick = 'mesa_spire'; size = 48 + r3 * 12;
        } else if (flat && r2 < 0.14) {
          pick = 'oil_derrick'; size = 46 + r3 * 8;
        } else if (flat && e < 0.64 && r2 < 0.21) {
          pick = 'rail_depot'; size = 48 + r3 * 8;
          landmarksOut.push({ kind: 'smoke', x: wx + 5, y: wy - 14, phase: r4 * 10 });
        } else if (r2 < 0.36) {
          pick = 'stone_boulders'; fullSpin = true; size = 36 + r3 * 12;
        } else if (r2 < 0.43 && flat) {
          pick = 'ruin_arch'; size = 40 + r3 * 8;
        }
      } else if (bio === 'cobalt') {
        if (e > 0.66 && r2 < 0.48) {
          pick = 'stone_boulders'; fullSpin = true; size = 40 + r3 * 12;
        } else if (r2 < 0.44) {
          pick = 'pine_cluster'; size = 46 + r3 * 12;
        } else if (flat && e < 0.62 && r2 < 0.49) {
          pick = 'farm_house'; size = 44 + r3 * 8;
        } else if (r2 < 0.56 && flat) {
          pick = 'ruin_arch'; size = 40 + r3 * 8;
        }
      } else {
        // ash (Hive volcanic frontier)
        if (flat && r2 < 0.16) {
          pick = 'ash_foundry'; size = 48 + r3 * 8;
          landmarksOut.push({ kind: 'smoke', x: wx, y: wy - 8, phase: r4 * 10 });
        } else if (e > 0.58 && r2 < 0.30) {
          pick = 'volcanic_vent'; fullSpin = true; size = 42 + r3 * 12;
          landmarksOut.push({ kind: 'magma', x: wx, y: wy, phase: r4 * Math.PI * 2 });
        } else if (r2 < 0.50) {
          pick = 'stone_boulders'; fullSpin = true; size = 38 + r3 * 12;
        } else if (r2 < 0.57 && flat) {
          pick = 'ruin_arch'; size = 40 + r3 * 8;
        }
      }

      if (!pick) continue;
      // Keep 3/4-painted trees, cottages, mesas, and structures upright with subtle tilt
      const rot = fullSpin ? (r4 * Math.PI * 2) : (r4 - 0.5) * 0.16;
      stampProp(ctx, img, pick, lx, ly, Math.min(60, size), rot);
    }
  }
}
