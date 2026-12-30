import { AircraftBuild, HULL_SOCKETS, HullSocket } from '../data/modules';
import { ATLAS_FRAMES, ATLAS_URL } from '../data/atlasFrames';

declare const __APP_VERSION__: string;

export interface BakedAircraft {
  canvas: HTMLCanvasElement;
  shadowCanvas: HTMLCanvasElement;
  sockets: HullSocket;
}

export class SpriteBank {
  readonly images: Record<string, HTMLCanvasElement> = {};
  readonly shadows: Record<string, HTMLCanvasElement> = {};
  readonly ready: Record<string, boolean> = {};
  loadedCount = 0;

  async loadAll(onProgress?: (pct: number) => void): Promise<void> {
    if (this.loadedCount > 0) {
      onProgress?.(100);
      return;
    }
    onProgress?.(15);
    const atlas = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = `${ATLAS_URL}?v=${__APP_VERSION__}`;
    });
    if (!atlas) {
      onProgress?.(100);
      return;
    }
    onProgress?.(65);
    const entries = Object.entries(ATLAS_FRAMES);
    for (let i = 0; i < entries.length; i++) {
      const [key, [sx, sy, sw, sh]] = entries[i];
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(atlas, sx, sy, sw, sh, 0, 0, sw, sh);
      this.images[key] = c;
      this.ready[key] = true;
      this.loadedCount++;
    }
    onProgress?.(100);
  }

  isReady(key: string): boolean {
    return !!this.ready[key] && !!this.images[key];
  }

  getShadowCanvas(key: string): HTMLCanvasElement | null {
    if (this.shadows[key]) return this.shadows[key];
    if (!this.isReady(key)) return null;
    const src = this.images[key];
    const sc = document.createElement('canvas');
    sc.width = src.width;
    sc.height = src.height;
    const sctx = sc.getContext('2d')!;
    sctx.drawImage(src, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#081420';
    sctx.fillRect(0, 0, sc.width, sc.height);
    this.shadows[key] = sc;
    return sc;
  }

  bakeAircraft(build: AircraftBuild): BakedAircraft {
    const size = 192;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const s = build.slots;
    const sk = HULL_SOCKETS[s.hull] ?? HULL_SOCKETS.crimson;

    const draw = (key: string, dx: number, dy: number, dw: number, dh: number) => {
      if (!this.isReady(key)) return;
      ctx.drawImage(this.images[key], cx + dx - dw * 0.5, cy + dy - dh * 0.5, dw, dh);
    };

    if (s.prop === 'rockets') draw('mod_prop_rockets', 0, sk.rearPropY, 86, 84);
    else if (s.prop === 'turbine') draw('mod_prop_turbine', 0, sk.rearPropY + 8, 72, 72);
    else if (s.prop === 'pulse') draw('mod_prop_pulse', 0, sk.rearPropY + 2, 86, 78);

    const wy = sk.wingY;
    if (s.lift === 'biplane') draw('mod_lift_biplane', 0, wy, s.hull === 'royal' ? 184 : 178, 118);
    else if (s.lift === 'delta') draw('mod_lift_delta', 0, wy + 5, 176, 116);
    else if (s.lift === 'swept') draw('mod_lift_swept', 0, wy - 4, 178, 118);
    else if (s.lift === 'rotors') draw('mod_lift_rotors', 0, wy + 2, sk.rotorScale, 116);

    const sy = wy + (s.lift === 'delta' ? 2 : s.lift === 'swept' ? -4 : 0);
    if (s.side === 'missiles') { draw('mod_wpn_side_pod', -sk.sideX, sy, 38, 38); draw('mod_wpn_side_pod', sk.sideX, sy, 38, 38); }
    else if (s.side === 'wing_guns') { draw('mod_wpn_mg', -sk.sideX, sy - 2, 34, 34); draw('mod_wpn_mg', sk.sideX, sy - 2, 34, 34); }
    else if (s.side === 'flamer') { draw('mod_wpn_flamer', -sk.sideX, sy - 2, 36, 36); draw('mod_wpn_flamer', sk.sideX, sy - 2, 36, 36); }
    else if (s.side === 'tesla') { draw('mod_wpn_tesla', -sk.sideX, sy - 2, 36, 36); draw('mod_wpn_tesla', sk.sideX, sy - 2, 36, 36); }

    if (s.front === 'mg') draw('mod_wpn_mg', 0, sk.frontY, 36, 36);
    else if (s.front === 'cannon') draw('mod_wpn_cannon', 0, sk.frontY - 3, 44, 44);
    else if (s.front === 'gatling') draw('mod_wpn_gatling', 0, sk.frontY - 4, 44, 46);

    draw('mod_hull_' + s.hull, 0, 0, sk.hullSize, sk.hullSize);
    draw('mod_cabin_' + s.cabin, 0, sk.cabY, sk.cabSize + (s.cabin === 'dome' ? 2 : 0), sk.cabSize + (s.cabin === 'dome' ? 2 : 0));
    if (s.rear === 'shield') draw('mod_wpn_shield_gen', 0, sk.rearY + 2, 38, 38);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d')!;
    sctx.drawImage(canvas, 0, 0, 128, 128);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#081420';
    sctx.fillRect(0, 0, 128, 128);

    return { canvas, shadowCanvas, sockets: sk };
  }

  drawOverlays2D(
    ctx: CanvasRenderingContext2D,
    build: AircraftBuild,
    sk: HullSocket,
    s: number,
    time: number,
    boostHeat: number,
    turretLocalAngle: number,
    shieldRatio: number
  ): void {
    const p = build.slots;
    if (p.prop === 'rockets') {
      const len = (18 + boostHeat * 30 + Math.sin(time * 58) * 5) * s;
      const w = (7.5 + boostHeat * 4.5) * s;
      for (const side of [-1, 1]) {
        const rx = side * sk.rocketX * s;
        const ry = sk.rocketY * s;
        ctx.fillStyle = `rgba(255,136,36,${(0.68 + boostHeat * 0.28).toFixed(2)})`;
        ctx.beginPath(); ctx.moveTo(rx - w, ry); ctx.lineTo(rx, ry + len); ctx.lineTo(rx + w, ry); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,244,172,0.92)';
        ctx.beginPath(); ctx.moveTo(rx - w * 0.5, ry); ctx.lineTo(rx, ry + len * 0.6); ctx.lineTo(rx + w * 0.5, ry); ctx.closePath(); ctx.fill();
      }
    } else if (p.prop === 'turbine') {
      const len = (22 + boostHeat * 32 + Math.sin(time * 66) * 5) * s;
      const w = (11 + boostHeat * 5) * s;
      const ty = sk.turbineY * s;
      ctx.fillStyle = `rgba(72,224,255,${(0.58 + boostHeat * 0.34).toFixed(2)})`;
      ctx.beginPath(); ctx.moveTo(-w, ty); ctx.lineTo(0, ty + len); ctx.lineTo(w, ty); ctx.closePath(); ctx.fill();
    } else if (p.prop === 'pulse') {
      const len = (18 + boostHeat * 30 + Math.sin(time * 74) * 5) * s;
      const w = (8 + boostHeat * 4) * s;
      for (const side of [-1, 1]) {
        const px = side * sk.pulseX * s;
        const py = sk.pulseY * s;
        ctx.fillStyle = `rgba(56,218,255,${(0.65 + boostHeat * 0.3).toFixed(2)})`;
        ctx.beginPath(); ctx.moveTo(px - w, py); ctx.lineTo(px, py + len); ctx.lineTo(px + w, py); ctx.closePath(); ctx.fill();
      }
    } else if (p.prop === 'propeller') {
      const py = sk.propY * s;
      ctx.fillStyle = 'rgba(248,224,148,0.38)';
      ctx.beginPath(); ctx.ellipse(0, py, 28 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (p.lift === 'rotors') {
      const rRad = 34 * s;
      for (const side of [-1, 1]) {
        const rx = side * sk.rotorX * s;
        const ry = (sk.wingY + 2) * s;
        ctx.save(); ctx.translate(rx, ry);
        ctx.fillStyle = 'rgba(246,232,184,0.2)'; ctx.strokeStyle = 'rgba(255,242,194,0.52)'; ctx.lineWidth = 1.5 * s;
        ctx.beginPath(); ctx.arc(0, 0, rRad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.rotate(time * (side === -1 ? 19 : -19));
        ctx.fillStyle = 'rgba(54,44,34,0.6)';
        for (let b = 0; b < 3; b++) { ctx.rotate((Math.PI * 2) / 3); ctx.fillRect(-2.5 * s, 0, 5 * s, rRad * 0.96); }
        ctx.restore();
      }
    }
    if (p.rear === 'turret' && this.isReady('mod_wpn_turret')) {
      ctx.save(); ctx.translate(0, sk.rearY * s); ctx.rotate(turretLocalAngle);
      const tSz = 42 * s;
      ctx.drawImage(this.images.mod_wpn_turret, -tSz * 0.5, -tSz * 0.5, tSz, tSz);
      ctx.restore();
    }
    if (p.rear === 'shield' && shieldRatio > 0.02) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
      ctx.strokeStyle = `rgba(86,232,255,${((0.35 + pulse * 0.25) * shieldRatio).toFixed(2)})`;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath(); ctx.arc(0, 0, (76 + pulse * 3) * s, 0, Math.PI * 2); ctx.stroke();
    }
  }
}
