import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';

declare const __APP_VERSION__: string;

const BASE_TEX_URL = `assets/structures/alliance_base.png?v=${__APP_VERSION__}`;
const OUTPOST_TEX_URL = `assets/structures/allied_outpost.png?v=${__APP_VERSION__}`;

function loadTextureAsync(url: string, onLoad: (tex: Texture) => void): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => onLoad(Texture.from(img));
  img.src = url;
}

/**
 * Hybrid painted + animated vector structures layer rendered ABOVE mid-altitude
 * clouds and BELOW flying aircraft:
 * - Alliance Safe Base fortress at (0, 0) with radar sweep, approach lights & docking ring.
 * - Cleared POIs rendered as painted Allied Sky Outposts with pulsing repair emitters.
 * - 3s Emergency Recall portal channeling arc around the player.
 */
export class StructureLayer {
  readonly container = new Container();
  private readonly deckG = new Graphics();
  private readonly vfxG = new Graphics();
  private readonly baseSprite = new Sprite(Texture.EMPTY);
  private readonly outpostPool: Sprite[] = [];
  private baseTex: Texture | null = null;
  private outpostTex: Texture | null = null;

  constructor() {
    this.baseSprite.anchor.set(0.5);
    this.baseSprite.visible = false;
    this.container.addChild(this.deckG, this.baseSprite);

    for (let i = 0; i < 12; i++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.outpostPool.push(sp);
      this.container.addChild(sp);
    }
    this.container.addChild(this.vfxG);

    loadTextureAsync(BASE_TEX_URL, (tex) => {
      this.baseTex = tex;
      this.baseSprite.texture = tex;
    });
    loadTextureAsync(OUTPOST_TEX_URL, (tex) => {
      this.outpostTex = tex;
      for (const sp of this.outpostPool) sp.texture = tex;
    });
  }

  render(sim: GameSimulation): void {
    const p = sim.player;
    const t = sim.time;
    const dg = this.deckG;
    const vg = this.vfxG;
    dg.clear();
    vg.clear();

    // 1. Alliance Safe Base Sky-Carrier at (0, 0)
    const baseDist = Math.hypot(p.x, p.y);
    if (baseDist < 3000) {
      const bob = Math.sin(t * 1.2) * 3;
      const inDock = baseDist < 380;
      // Soft altitude drop shadow onto cloud layer beneath the carrier
      dg.circle(16, 22, 198).fill({ color: 0x06101c, alpha: 0.34 });
      dg.ellipse(16, 22, 232, 118).fill({ color: 0x06101c, alpha: 0.18 });
      if (this.baseTex) {
        this.baseSprite.visible = true;
        this.baseSprite.position.set(0, bob * 0.35);
        this.baseSprite.width = 420 + bob;
        this.baseSprite.height = 420 + bob;
      }
      // Animated docking perimeter ring
      const ringCol = inDock ? 0xffdf72 : 0x68e2ff;
      const ringA = inDock ? 0.62 + Math.sin(t * 4.5) * 0.16 : 0.32 + Math.sin(t * 2.2) * 0.08;
      vg.circle(0, 0, 380).fill({ color: ringCol, alpha: inDock ? 0.06 : 0.025 });
      vg.circle(0, 0, 380).stroke({ width: inDock ? 3.2 : 2.2, color: ringCol, alpha: ringA });
      // Rotating radar sweep wedge above central skylight dome
      const ra = t * 1.1;
      vg.moveTo(0, 0)
        .lineTo(Math.cos(ra - 0.24) * 155, Math.sin(ra - 0.24) * 155)
        .lineTo(Math.cos(ra) * 165, Math.sin(ra) * 165)
        .lineTo(Math.cos(ra + 0.06) * 155, Math.sin(ra + 0.06) * 155)
        .closePath()
        .fill({ color: 0x72ffe2, alpha: 0.14 });
      vg.moveTo(0, 0).lineTo(Math.cos(ra) * 165, Math.sin(ra) * 165)
        .stroke({ width: 1.6, color: 0x9bffea, alpha: 0.45 });
      // 6 blinking amber-gold runway approach lights along deck axis
      for (let i = 0; i < 6; i++) {
        const yOff = -152 + i * 60;
        const blink = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4.2 - i * 0.7));
        vg.circle(-66, yOff, 3.8).fill({ color: 0xffd25a, alpha: blink });
        vg.circle(66, yOff, 3.8).fill({ color: 0xffd25a, alpha: blink });
      }
    } else {
      this.baseSprite.visible = false;
    }

    // 2. Cleared POIs rendered as painted Allied Sky Outposts
    let used = 0;
    for (const poi of sim.pois.pois) {
      if (!poi.cleared || used >= this.outpostPool.length) continue;
      const dist = Math.hypot(p.x - poi.x, p.y - poi.y);
      if (dist > 2700) continue;
      const sp = this.outpostPool[used++];
      const dockR = Math.max(240, poi.radius * 0.65);
      const inDock = dist < dockR;
      dg.circle(poi.x + 10, poi.y + 14, 92).fill({ color: 0x06101c, alpha: 0.3 });
      if (this.outpostTex) {
        sp.visible = true;
        sp.position.set(poi.x, poi.y + Math.sin(t * 1.4 + used) * 2);
        sp.width = 196;
        sp.height = 196;
      } else {
        sp.visible = false;
      }
      // Docking ring & expanding emerald-cyan repair wave
      const rCol = inDock ? 0xffdf72 : 0x58ffd2;
      vg.circle(poi.x, poi.y, dockR).fill({ color: rCol, alpha: inDock ? 0.06 : 0.03 });
      vg.circle(poi.x, poi.y, dockR).stroke({ width: inDock ? 2.8 : 2, color: rCol, alpha: inDock ? 0.68 : 0.4 });
      const wave = (t * 0.55 + used * 0.3) % 1;
      vg.circle(poi.x, poi.y, 26 + wave * 78).stroke({ width: 2, color: 0x7affdf, alpha: (1 - wave) * 0.55 });
      const ra = t * 1.5 + used;
      vg.moveTo(poi.x, poi.y)
        .lineTo(poi.x + Math.cos(ra) * 92, poi.y + Math.sin(ra) * 92)
        .stroke({ width: 1.5, color: 0x9bffea, alpha: 0.45 });
    }
    for (let i = used; i < this.outpostPool.length; i++) this.outpostPool[i].visible = false;

    // 3. 3s Emergency Recall channeling portal around player
    const rc = sim.recall;
    if (rc.active) {
      const prog = Math.max(0, Math.min(1, rc.timer / rc.duration));
      const spin = t * 3.8;
      vg.circle(p.x, p.y, 68).stroke({ width: 2, color: 0x58ffd2, alpha: 0.32 });
      vg.moveTo(p.x + Math.cos(-Math.PI * 0.5) * 68, p.y + Math.sin(-Math.PI * 0.5) * 68)
        .arc(p.x, p.y, 68, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2)
        .stroke({ width: 4.5, color: 0xffe066, alpha: 0.95, cap: 'round' });
      vg.circle(p.x, p.y, 62 * (1 - prog * 0.65)).stroke({ width: 2.2, color: 0x8ef8ff, alpha: 0.72 });
      for (let k = 0; k < 4; k++) {
        const a = spin + k * Math.PI * 0.5;
        vg.circle(p.x + Math.cos(a) * 68, p.y + Math.sin(a) * 68, 3.8).fill({ color: 0x7affdf, alpha: 0.9 });
      }
    }
  }

  destroy(): void {
    this.baseTex?.destroy(true);
    this.outpostTex?.destroy(true);
  }
}
