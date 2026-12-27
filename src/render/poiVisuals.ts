import { Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import { getRingDef, SAFE_ZONE_RADIUS } from '../data/worldZones';

function hexNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

/**
 * Draws the Safe Base sanctuary perimeter at (0,0) and tactical beacons
 * for nearby Points of Interest (POIs) on the ground layer.
 */
export function drawPoiVisuals(gg: Graphics, sim: GameSimulation): void {
  const p = sim.player;
  const t = sim.time;

  // Center Safe Zone perimeter around Alliance Base (0, 0)
  if (Math.hypot(p.x, p.y) < SAFE_ZONE_RADIUS + 1600) {
    gg.circle(0, 0, SAFE_ZONE_RADIUS).fill({ color: 0x3ec8ff, alpha: 0.04 });
    gg.circle(0, 0, SAFE_ZONE_RADIUS).stroke({ width: 3.5, color: 0x68e2ff, alpha: 0.42 });
    const ticks = 24;
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2 + t * 0.06;
      gg.moveTo(Math.cos(a) * (SAFE_ZONE_RADIUS - 14), Math.sin(a) * (SAFE_ZONE_RADIUS - 14))
        .lineTo(Math.cos(a) * (SAFE_ZONE_RADIUS + 14), Math.sin(a) * (SAFE_ZONE_RADIUS + 14))
        .stroke({ width: 2.2, color: 0xb8f4ff, alpha: 0.45 });
    }
    gg.circle(0, 0, 44).stroke({ width: 2, color: 0x68e2ff, alpha: 0.55 });
    gg.circle(0, 0, 12).fill({ color: 0x88ebff, alpha: 0.4 });
  }

  // Nearby POI tactical zones & Allied Sky Beacon repair pads
  for (const poi of sim.pois.pois) {
    if (Math.hypot(p.x - poi.x, p.y - poi.y) > 1900) continue;
    const baseHex = poi.cleared ? '#3ecf6b' : poi.active ? '#ff4d4d' : getRingDef(poi.ring).color;
    const col = hexNum(baseHex);
    const pulse = poi.active ? 0.55 + Math.sin(t * 6) * 0.25 : poi.cleared ? 0.36 + Math.sin(t * 2.5) * 0.08 : 0.42;

    if (poi.cleared) {
      const rr = poi.radius * 0.65;
      gg.circle(poi.x, poi.y, rr).fill({ color: 0x3ef0a8, alpha: 0.055 });
      gg.circle(poi.x, poi.y, rr).stroke({ width: 2.2, color: 0x58ffd2, alpha: pulse });
      gg.circle(poi.x, poi.y, 68).stroke({ width: 2.4, color: 0x68ffe0, alpha: 0.58 });
      gg.moveTo(poi.x - 42, poi.y).lineTo(poi.x + 42, poi.y).stroke({ width: 2, color: 0xa6ffea, alpha: 0.55 });
      gg.moveTo(poi.x, poi.y - 42).lineTo(poi.x, poi.y + 42).stroke({ width: 2, color: 0xa6ffea, alpha: 0.55 });
      gg.circle(poi.x, poi.y, 11).fill({ color: 0x7affdf, alpha: 0.62 });
      continue;
    }

    gg.circle(poi.x, poi.y, poi.radius).fill({ color: col, alpha: poi.active ? 0.075 : 0.03 });
    gg.circle(poi.x, poi.y, poi.radius).stroke({ width: poi.active ? 3.5 : 2.5, color: col, alpha: pulse });

    // Rotating tactical beacon diamond at POI center
    const r = 26 + Math.sin(t * 3.5) * 4;
    const rot = t * (poi.active ? 1.6 : 0.5);
    gg.moveTo(poi.x + Math.cos(rot) * r, poi.y + Math.sin(rot) * r)
      .lineTo(poi.x + Math.cos(rot + Math.PI * 0.5) * r, poi.y + Math.sin(rot + Math.PI * 0.5) * r)
      .lineTo(poi.x + Math.cos(rot + Math.PI) * r, poi.y + Math.sin(rot + Math.PI) * r)
      .lineTo(poi.x + Math.cos(rot + Math.PI * 1.5) * r, poi.y + Math.sin(rot + Math.PI * 1.5) * r)
      .closePath()
      .stroke({ width: 2.4, color: col, alpha: pulse + 0.15 });
  }
}
