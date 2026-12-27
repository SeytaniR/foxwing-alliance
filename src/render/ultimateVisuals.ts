import { Graphics } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';

/**
 * High-impact, readable PixiJS VFX for active timed Ultimate Core abilities.
 */
export function drawUltimateVisuals(gg: Graphics, pg: Graphics, ag: Graphics, sim: GameSimulation): void {
  const s = sim.skills;
  if (s.ultTimer <= 0 || !s.ultKind) return;
  const p = sim.player;
  const t = sim.time;
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);
  const perpX = -sin;
  const perpY = cos;
  const fade = Math.min(1, s.ultTimer / 0.6);

  switch (s.ultKind) {
    case 'phoenix_ascension': {
      const flap = Math.sin(t * 20) * 14;
      for (const side of [-1, 1]) {
        ag.moveTo(p.x, p.y)
          .lineTo(p.x - cos * 10 + perpX * (side * (66 + flap)), p.y - sin * 10 + perpY * (side * (66 + flap)))
          .lineTo(p.x - cos * 42 + perpX * (side * 38), p.y - sin * 42 + perpY * (side * 38))
          .closePath()
          .fill({ color: 0xffa428, alpha: 0.42 * fade }).stroke({ width: 2.2, color: 0xfff09c, alpha: 0.85 * fade });
      }
      ag.circle(p.x, p.y, 44).stroke({ width: 2.4, color: 0xffd268, alpha: 0.65 * fade });
      break;
    }
    case 'dreadnought_zeppelin': {
      const zx = s.ultX; const zy = s.ultY;
      gg.ellipse(zx + 46, zy + 54, 62, 24).fill({ color: 0x081018, alpha: 0.34 * fade });
      ag.ellipse(zx, zy, 58, 22).fill({ color: 0x5c6870, alpha: 0.94 * fade }).stroke({ width: 2.5, color: 0xe6c878, alpha: fade });
      ag.rect(zx - 22, zy - 6, 44, 12).fill({ color: 0x2c363e, alpha: 0.9 * fade });
      ag.circle(zx + 22, zy, 5).fill({ color: 0xffe28a, alpha: fade });
      ag.circle(zx - 22, zy, 5).fill({ color: 0xffe28a, alpha: fade });
      break;
    }
    case 'meteor_comet': {
      ag.circle(p.x, p.y, 42 + Math.sin(t * 28) * 6).fill({ color: 0xff6e18, alpha: 0.32 * fade });
      ag.moveTo(p.x + cos * 58, p.y + sin * 58)
        .lineTo(p.x - cos * 38 + perpX * 42, p.y - sin * 38 + perpY * 42)
        .lineTo(p.x - cos * 74, p.y - sin * 74)
        .lineTo(p.x - cos * 38 - perpX * 42, p.y - sin * 38 - perpY * 42)
        .closePath()
        .fill({ color: 0xffb832, alpha: 0.28 * fade }).stroke({ width: 2.4, color: 0xfff09c, alpha: 0.8 * fade });
      break;
    }
    case 'aegis_fortress': {
      const r = 68;
      for (let i = 0; i < 6; i++) {
        const a = t * 1.4 + (i * Math.PI) / 3;
        const nx = p.x + Math.cos(a) * r; const ny = p.y + Math.sin(a) * r;
        if (i === 0) ag.moveTo(nx, ny); else ag.lineTo(nx, ny);
      }
      ag.closePath().fill({ color: 0xffe07a, alpha: 0.16 * fade }).stroke({ width: 3.2, color: 0xfff2a8, alpha: 0.9 * fade });
      ag.circle(p.x, p.y, r * 0.72).stroke({ width: 1.5, color: 0xffc850, alpha: 0.6 * fade });
      break;
    }
    case 'orbital_sunbeam': {
      const pulse = 0.85 + Math.sin(t * 24) * 0.15;
      gg.circle(s.ultX, s.ultY, 108 * pulse).fill({ color: 0xffb832, alpha: 0.28 * fade });
      ag.rect(s.ultX - 38 * pulse, s.ultY - 760, 76 * pulse, 760).fill({ color: 0xffe88c, alpha: 0.36 * fade });
      ag.rect(s.ultX - 18 * pulse, s.ultY - 760, 36 * pulse, 760).fill({ color: 0xffffff, alpha: 0.58 * fade });
      ag.circle(s.ultX, s.ultY, 44 * pulse).fill({ color: 0xfff8cc, alpha: 0.78 * fade });
      break;
    }
    case 'chrono_hourglass': {
      const r = 92;
      ag.circle(p.x, p.y, r).stroke({ width: 2, color: 0x78f4ff, alpha: 0.55 * fade });
      for (let i = 0; i < 8; i++) {
        const a = t * 1.2 + (i * Math.PI) / 4;
        ag.moveTo(p.x + Math.cos(a) * (r - 6), p.y + Math.sin(a) * (r - 6))
          .lineTo(p.x + Math.cos(a) * (r + 6), p.y + Math.sin(a) * (r + 6))
          .stroke({ width: 2.2, color: 0xffe08a, alpha: 0.75 * fade });
      }
      break;
    }
    case 'phantom_squadron': {
      const offsets = [[-36, -68], [-36, 68], [-74, -120], [-74, 120]];
      for (const [fwd, lat] of offsets) {
        const wx = p.x + cos * fwd + perpX * lat;
        const wy = p.y + sin * fwd + perpY * lat;
        pg.moveTo(wx + cos * 16, wy + sin * 16)
          .lineTo(wx - cos * 12 + perpX * 15, wy - sin * 12 + perpY * 15)
          .lineTo(wx - cos * 6, wy - sin * 6)
          .lineTo(wx - cos * 12 - perpX * 15, wy - sin * 12 - perpY * 15)
          .closePath()
          .fill({ color: 0x98eeff, alpha: 0.42 * fade }).stroke({ width: 1.8, color: 0xffffff, alpha: 0.85 * fade });
      }
      break;
    }
    case 'dragon_inferno': {
      ag.moveTo(p.x + cos * 28, p.y + sin * 28)
        .lineTo(p.x + cos * 220 + perpX * 72, p.y + sin * 220 + perpY * 72)
        .lineTo(p.x + cos * 220 - perpX * 72, p.y + sin * 220 - perpY * 72)
        .closePath()
        .fill({ color: 0xff7828, alpha: 0.22 * fade });
      break;
    }
    case 'alliance_banner': {
      const r = 60 + Math.sin(t * 10) * 5;
      ag.circle(p.x, p.y, r).stroke({ width: 3, color: 0xffdf78, alpha: 0.82 * fade });
      ag.circle(p.x, p.y, r + 10).stroke({ width: 1.5, color: 0xfff4c8, alpha: 0.5 * fade });
      break;
    }
  }
}
