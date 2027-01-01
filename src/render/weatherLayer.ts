import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { AtmosphereProfile, computeAtmosphere } from '../data/weather';
import type { RadSpriteKey } from '../core/weatherSystem';

interface FogSprite { sprite: Sprite; ox: number; oy: number; spdX: number; spdY: number; scale: number; }

/**
 * Renders the dynamic Day/Night cycle lighting and all 6 weather effects:
 * Clear sunbeams, Rain streaks, Fog banks, Radioactive fallout + tumbling debris sprites,
 * Lightning strike telegraphs + jagged sky bolts, and Solar Storm flashing atmospheric beams.
 */
export class WeatherLayer {
  readonly worldContainer = new Container();
  readonly screenContainer = new Container();

  private readonly lightG = new Graphics();
  private readonly hazardG = new Graphics();
  private readonly radPool: Sprite[] = [];
  private readonly radTex: Partial<Record<RadSpriteKey, Texture>> = {};

  private readonly tintG = new Graphics();
  private readonly fogContainer = new Container();
  private readonly fogSprites: FogSprite[] = [];
  private readonly fogTex: Texture;
  private readonly precipG = new Graphics();
  readonly flashG = new Graphics();
  private animTime = 0;

  constructor(private readonly sprites: SpriteBank) {
    this.lightG.blendMode = 'add';
    this.worldContainer.addChild(this.lightG);
    this.worldContainer.addChild(this.hazardG);

    for (let i = 0; i < 14; i++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.radPool.push(sp);
      this.worldContainer.addChild(sp);
    }

    // Soft procedural fog cloud texture (single cached canvas)
    const c = document.createElement('canvas');
    c.width = 256; c.height = 180;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 90, 12, 128, 90, 118);
    g.addColorStop(0, 'rgba(222, 236, 244, 0.56)');
    g.addColorStop(0.55, 'rgba(200, 218, 228, 0.28)');
    g.addColorStop(1, 'rgba(190, 212, 224, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(128, 90, 122, 82, 0, 0, Math.PI * 2); ctx.fill();
    this.fogTex = Texture.from(c);

    for (let i = 0; i < 8; i++) {
      const sp = new Sprite(this.fogTex);
      sp.anchor.set(0.5);
      const scale = 2.0 + (i % 3) * 0.75;
      sp.scale.set(scale);
      this.fogContainer.addChild(sp);
      this.fogSprites.push({
        sprite: sp, ox: (i * 0.37) % 1, oy: (i * 0.53) % 1,
        spdX: 0.035 + (i % 4) * 0.012, spdY: 0.012 + (i % 3) * 0.008, scale
      });
    }

    this.screenContainer.addChild(this.tintG, this.fogContainer, this.precipG);
  }

  private getRadTexture(key: RadSpriteKey): Texture {
    if (this.radTex[key]) return this.radTex[key]!;
    if (this.sprites.isReady(key)) {
      const tex = Texture.from(this.sprites.images[key]);
      this.radTex[key] = tex;
      return tex;
    }
    return Texture.EMPTY;
  }

  render(sim: GameSimulation, dt: number, vw: number, vh: number): AtmosphereProfile {
    this.animTime += dt;
    const ws = sim.weather;
    const atm = computeAtmosphere(ws.dayProgress, ws.weather, ws.prevWeather, ws.transition);
    const p = sim.player;

    this.renderNightHeadlight(p.x, p.y, p.angle, atm.nightFactor);
    this.renderWorldHazards(sim);
    this.renderScreenAtmosphere(ws.timeOfDay, ws.weather, ws.screenFlash, ws.screenFlashColor, atm, vw, vh);
    return atm;
  }

  private renderNightHeadlight(px: number, py: number, angle: number, nightFactor: number): void {
    const g = this.lightG;
    g.clear();
    if (nightFactor <= 0.15) return;
    const a = (nightFactor - 0.15) / 0.85;
    // Soft warm glow around player aircraft (additive above night veil)
    g.circle(px, py, 108).fill({ color: 0xffe49a, alpha: 0.13 * a });
    g.circle(px, py, 54).fill({ color: 0xfff2c2, alpha: 0.18 * a });
    // Forward searchlight cone
    const spread = 0.28;
    const len = 300;
    const nx = px + Math.cos(angle) * 20;
    const ny = py + Math.sin(angle) * 20;
    g.moveTo(nx, ny)
      .lineTo(px + Math.cos(angle - spread) * len, py + Math.sin(angle - spread) * len)
      .lineTo(px + Math.cos(angle + spread) * len, py + Math.sin(angle + spread) * len)
      .closePath()
      .fill({ color: 0xffefc0, alpha: 0.2 * a });
  }

  private renderWorldHazards(sim: GameSimulation): void {
    const g = this.hazardG;
    g.clear();
    const ws = sim.weather;

    // 1. Radioactive debris sprites + toxic glow
    for (let i = 0; i < this.radPool.length; i++) {
      const sp = this.radPool[i];
      const d = ws.radDebris[i];
      if (!d || !d.active) { sp.visible = false; continue; }
      const tex = this.getRadTexture(d.spriteKey);
      if (sp.texture !== tex) sp.texture = tex;
      sp.visible = true;
      sp.position.set(d.x, d.y);
      sp.rotation = d.rot;
      sp.width = 58; sp.height = 58;
      const fadeIn = Math.min(1, d.life / 0.45);
      const fadeOut = Math.min(1, Math.max(0, (d.maxLife - d.life) / 0.9));
      const alpha = fadeIn * fadeOut;
      sp.alpha = alpha;
      const pulse = 0.85 + 0.15 * Math.sin(this.animTime * 8 + i);
      g.circle(d.x, d.y, 30 * pulse).fill({ color: 0x6cff48, alpha: 0.24 * alpha });
      g.circle(d.x, d.y, 26).stroke({ width: 1.8, color: 0x9bff6e, alpha: 0.6 * alpha });
    }

    // 2. Lightning strike telegraphs & jagged sky bolts
    for (const s of ws.lightningStrikes) {
      if (!s.active) continue;
      if (!s.struck) {
        const prog = Math.min(1, s.timer / s.warnDur);
        const blink = 0.45 + 0.55 * Math.abs(Math.sin(s.timer * (10 + prog * 22)));
        g.circle(s.x, s.y, s.radius).fill({ color: 0x76ecff, alpha: 0.1 + prog * 0.16 });
        g.circle(s.x, s.y, s.radius).stroke({ width: 2.5, color: 0x8ef4ff, alpha: 0.62 * blink + 0.3 });
        g.circle(s.x, s.y, s.radius * (1 - prog * 0.85)).stroke({ width: 2, color: 0xffffff, alpha: 0.82 * prog });
        for (let k = 0; k < 3; k++) {
          const a = s.seed + k * 2.09 + s.timer * 4.2;
          const ox = s.x + Math.cos(a) * s.radius * 0.92;
          const oy = s.y + Math.sin(a) * s.radius * 0.92;
          const mx = (s.x + ox) * 0.5 + (Math.random() - 0.5) * 18;
          const my = (s.y + oy) * 0.5 + (Math.random() - 0.5) * 18;
          g.moveTo(ox, oy).lineTo(mx, my).lineTo(s.x, s.y).stroke({ width: 1.6, color: 0xc8faff, alpha: 0.78 * prog });
        }
      } else {
        const fade = Math.max(0, 1 - (s.timer - s.warnDur) / s.strikeDur);
        g.circle(s.x, s.y, s.radius * (0.95 + (1 - fade) * 0.35)).fill({ color: 0xd0f8ff, alpha: 0.48 * fade });
        g.circle(s.x, s.y, s.radius).stroke({ width: 4 * fade + 1, color: 0x72ecff, alpha: 0.95 * fade });
        // Jagged bolt from high sky down to impact point
        const segs = 10;
        let bx = s.x + Math.sin(s.seed) * 90;
        let by = s.y - 950;
        const pts: Array<[number, number]> = [[bx, by]];
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          bx = s.x + Math.sin(s.seed + i * 7.3) * 52 * (1 - t);
          by = s.y - 950 * (1 - t);
          pts.push([bx, by]);
        }
        pts.push([s.x, s.y]);
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.stroke({ width: 13 * fade + 2, color: 0x58e2ff, alpha: 0.58 * fade });
        g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
        g.stroke({ width: 3.8 * fade + 0.8, color: 0xffffff, alpha: 1.0 * fade });
        // Side branch fork
        const fp = pts[5];
        g.moveTo(fp[0], fp[1]).lineTo(fp[0] + 58, fp[1] + 95).lineTo(fp[0] + 95, fp[1] + 195)
          .stroke({ width: 2.4 * fade, color: 0xccf8ff, alpha: 0.9 * fade });
      }
    }

    // 3. Solar Storm flashing atmospheric light beams
    for (const b of ws.solarBeams) {
      if (!b.active) continue;
      const ca = Math.cos(b.angle); const sa = Math.sin(b.angle);
      const nx = -sa; const ny = ca;
      const halfLen = b.length * 0.5;
      const x1 = b.x - ca * halfLen; const y1 = b.y - sa * halfLen;
      const x2 = b.x + ca * halfLen; const y2 = b.y + sa * halfLen;

      if (!b.fired) {
        const prog = Math.min(1, b.timer / b.warnDur);
        const blink = 0.2 + 0.8 * Math.abs(Math.sin(b.timer * (11 + prog * 26)));
        const shaftW = b.halfWidth * 2 * (1.2 - prog * 0.25);
        g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: shaftW, color: 0xffd24c, alpha: 0.18 + blink * 0.3 });
        const railOff = b.halfWidth * (1.25 - prog * 0.25);
        for (const side of [-1, 1]) {
          g.moveTo(x1 + nx * railOff * side, y1 + ny * railOff * side)
            .lineTo(x2 + nx * railOff * side, y2 + ny * railOff * side)
            .stroke({ width: 2.8, color: 0xfff5b0, alpha: 0.5 + blink * 0.5 });
        }
        g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 2.4 + blink * 2.2, color: 0xffffff, alpha: 0.34 + blink * 0.66 });
      } else {
        const fade = Math.max(0, 1 - (b.timer - b.warnDur) / b.fireDur);
        g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: b.halfWidth * 2.8, color: 0xff6814, alpha: 0.55 * fade });
        g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: b.halfWidth * 1.95, color: 0xffe04a, alpha: 0.9 * fade });
        g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: b.halfWidth * 0.9, color: 0xffffff, alpha: 1.0 * fade });
      }
    }
  }

  private renderScreenAtmosphere(
    timeOfDay: string, weather: string, screenFlash: number, flashColor: number,
    atm: AtmosphereProfile, vw: number, vh: number
  ): void {
    this.tintG.clear();
    if (atm.tintAlpha > 0.005) {
      this.tintG.rect(0, 0, vw, vh).fill({ color: atm.tintColor, alpha: atm.tintAlpha });
    }

    this.fogContainer.visible = atm.fogIntensity > 0.02;
    if (this.fogContainer.visible) {
      for (const f of this.fogSprites) {
        const px = (((f.ox + this.animTime * f.spdX) % 1.4) - 0.2) * vw;
        const py = (((f.oy + this.animTime * f.spdY) % 1.4) - 0.2) * vh;
        f.sprite.position.set(px, py);
        f.sprite.alpha = Math.min(0.42, 0.34 * atm.fogIntensity);
      }
    }

    const pg = this.precipG;
    pg.clear();
    // Golden diagonal sunbeams fading naturally with clearIntensity
    if (atm.clearIntensity > 0.02 && (timeOfDay === 'morning' || timeOfDay === 'afternoon')) {
      const a = (timeOfDay === 'morning' ? 0.09 : 0.055) * atm.clearIntensity;
      for (let i = 0; i < 4; i++) {
        const bx = ((i * 0.29 + 0.08 + Math.sin(this.animTime * 0.2 + i) * 0.02) % 1.1) * vw;
        const bw = 68 + (i % 2) * 38;
        pg.moveTo(bx, -20).lineTo(bx + bw, -20).lineTo(bx + bw - vh * 0.42, vh + 20).lineTo(bx - vh * 0.42, vh + 20)
          .closePath().fill({ color: 0xffe8a6, alpha: a });
      }
    }
    // Rain streaks
    if (atm.rainIntensity > 0.02) {
      const count = 56;
      for (let i = 0; i < count; i++) {
        const sx = ((i * 97.3 - this.animTime * (260 + (i % 5) * 30)) % (vw + 120) + vw + 120) % (vw + 120) - 60;
        const sy = ((i * 61.7 + this.animTime * (680 + (i % 4) * 90)) % (vh + 120)) - 60;
        pg.moveTo(sx, sy).lineTo(sx - 14, sy + 38).stroke({ width: 1.4, color: 0xcce6ff, alpha: 0.34 * atm.rainIntensity });
      }
    }
    void weather;
    // Radioactive fallout dust + green vignette frame
    if (atm.radIntensity > 0.02) {
      const pulse = 0.72 + 0.28 * Math.sin(this.animTime * 3.5);
      const band = Math.min(vw, vh) * 0.14;
      pg.rect(0, 0, vw, band).fill({ color: 0x4eff30, alpha: 0.09 * pulse * atm.radIntensity });
      pg.rect(0, vh - band, vw, band).fill({ color: 0x4eff30, alpha: 0.09 * pulse * atm.radIntensity });
      pg.rect(0, 0, band, vh).fill({ color: 0x4eff30, alpha: 0.08 * pulse * atm.radIntensity });
      pg.rect(vw - band, 0, band, vh).fill({ color: 0x4eff30, alpha: 0.08 * pulse * atm.radIntensity });
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 83.1 + Math.sin(this.animTime * 1.4 + i) * 40 + this.animTime * 28) % vw + vw) % vw;
        const sy = ((i * 59.9 + this.animTime * (42 + (i % 5) * 14)) % vh + vh) % vh;
        pg.circle(sx, sy, 1.8 + (i % 3) * 0.9).fill({ color: 0x7cff4a, alpha: 0.56 * atm.radIntensity });
      }
    }
    // Solar corona glow bands + shimmering embers
    if (atm.solarIntensity > 0.02) {
      const pulse = 0.78 + 0.22 * Math.sin(this.animTime * 5.2);
      pg.rect(0, 0, vw, vh * 0.18).fill({ color: 0xffaa28, alpha: 0.12 * pulse * atm.solarIntensity });
      pg.rect(0, 0, vw, vh * 0.07).fill({ color: 0xffe484, alpha: 0.14 * pulse * atm.solarIntensity });
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 71.7 + this.animTime * (22 + (i % 4) * 12)) % vw + vw) % vw;
        const sy = ((i * 49.3 - this.animTime * (54 + (i % 5) * 18)) % vh + vh) % vh;
        pg.circle(sx, sy, 1.6 + (i % 3) * 0.8).fill({ color: 0xffdc64, alpha: 0.62 * atm.solarIntensity });
      }
    }

    this.flashG.clear();
    if (screenFlash > 0.01) {
      this.flashG.rect(0, 0, vw, vh).fill({ color: flashColor, alpha: Math.min(0.7, screenFlash * 0.58) });
    }
  }

  destroy(): void {
    this.fogTex.destroy(true);
    for (const tex of Object.values(this.radTex)) tex?.destroy(false);
  }
}
