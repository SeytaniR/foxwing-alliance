import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { CLAN_META } from '../core/encounterTypes';
import { getHeroDef } from '../data/heroes';
import { t as tr } from '../i18n';
import type { VeilFighter } from '../core/veilTypes';
import { drawEnemyArcHp } from './arcBars';
import { PilotLabelGroup } from './pilotLabelHelper';

declare const __APP_VERSION__: string;

interface TexPair { tex: Texture; shad: Texture; }

function loadVeilPng(name: string, onLoad: (t: Texture) => void): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => onLoad(Texture.from(img));
  img.src = `assets/veil/${name}.png?v=${__APP_VERSION__}`;
}

/**
 * Hybrid painted + animated renderer for "O Véu" (The Veil):
 * - During `entering`: draws the spinning wormhole vortex ahead of Base Central + 3 diving clanmates.
 * - During `warping`: full-screen violet-cyan hyperspace tunnel overlay.
 * - Inside the Arena (`countdown`/`active`/`phase_break`/`ended`): inverted cosmic backdrop,
 *   rotating obsidian-brass Sanctuary platform, shrinking corrosive Acid Storm wall,
 *   and all baked modular aircraft sprites for the 16 participating pilots.
 */
export class VeilLayer {
  readonly bgContainer = new Container();
  readonly airContainer = new Container();
  readonly screenContainer = new Container();
  private readonly bgG = new Graphics();
  private readonly stormG = new Graphics();
  private readonly fxG = new Graphics();
  private readonly screenG = new Graphics();
  private readonly wormholeSp = new Sprite(Texture.EMPTY);
  private readonly centerSp = new Sprite(Texture.EMPTY);
  private readonly bakedCache = new Map<string, TexPair>();
  private readonly fighterSprites = new Map<number, Sprite>();
  private readonly labels = new PilotLabelGroup();
  private wormholeTex: Texture | null = null;
  private centerTex: Texture | null = null;
  private readonly dustSeeds = Array.from({ length: 42 }, (_, i) => ({
    x: ((i * 733) % 4400) - 2200,
    y: ((i * 521) % 4400) - 2200,
    r: 2 + (i % 4) * 1.4,
    spd: 0.4 + (i % 5) * 0.16,
    col: i % 3 === 0 ? 0x6ce8ff : (i % 3 === 1 ? 0xd088ff : 0xffd268)
  }));

  constructor(private readonly sprites: SpriteBank) {
    this.wormholeSp.anchor.set(0.5);
    this.centerSp.anchor.set(0.5);
    this.bgContainer.addChild(this.bgG, this.wormholeSp, this.centerSp);
    this.airContainer.addChild(this.stormG, this.fxG, this.labels.container);
    this.screenContainer.addChild(this.screenG);
    loadVeilPng('veil_wormhole', (t) => { this.wormholeTex = t; this.wormholeSp.texture = t; });
    loadVeilPng('veil_arena_center', (t) => { this.centerTex = t; this.centerSp.texture = t; });
  }

  private getPair(f: VeilFighter): TexPair | null {
    const ex = this.bakedCache.get(f.heroId);
    if (ex) return ex;
    if (this.sprites.loadedCount <= 0) return null;
    const baked = this.sprites.bakeAircraft(f.build);
    const pair = { tex: Texture.from(baked.canvas), shad: Texture.from(baked.shadowCanvas) };
    this.bakedCache.set(f.heroId, pair);
    return pair;
  }

  render(sim: GameSimulation, vw: number, vh: number): void {
    const v = sim.veil;
    const t = sim.time;
    const bgG = this.bgG; const stG = this.stormG; const fxG = this.fxG; const scG = this.screenG;
    bgG.clear(); stG.clear(); fxG.clear(); scG.clear();
    const active = v.active;
    this.bgContainer.visible = active;
    this.airContainer.visible = active;
    this.screenContainer.visible = active && v.stage === 'warping';
    if (!active) {
      for (const sp of this.fighterSprites.values()) sp.visible = false;
      this.labels.hideAll();
      return;
    }

    const seen = new Set<number>();
    const playerSp = getHeroDef(sim.heroId).species;

    if (v.stage === 'entering') {
      this.centerSp.visible = false;
      this.wormholeSp.visible = Boolean(this.wormholeTex);
      const pulse = 1 + Math.sin(t * 7) * 0.05;
      fxG.circle(v.portalX, v.portalY, 215 * pulse).fill({ color: 0x6224cc, alpha: 0.22 }).stroke({ width: 3, color: 0x6ce8ff, alpha: 0.55 });
      this.wormholeSp.position.set(v.portalX, v.portalY);
      this.wormholeSp.width = 410 * pulse; this.wormholeSp.height = 410 * pulse;
      this.wormholeSp.rotation = t * 1.4;
      this.wormholeSp.alpha = 0.96;
      this.bgContainer.removeChild(this.wormholeSp);
      this.airContainer.addChildAt(this.wormholeSp, 0);
    } else {
      if (this.wormholeSp.parent !== this.bgContainer) this.bgContainer.addChildAt(this.wormholeSp, 1);
      // Inverted cosmic Veil backdrop covering entire arena
      const R = v.arenaRadius + 900;
      bgG.rect(-R, -R, R * 2, R * 2).fill({ color: 0x100824 });
      // Subtle inverted arcane compass rings & radial spokes
      for (const rad of [520, 1080, 1620, v.arenaRadius]) {
        bgG.circle(0, 0, rad).stroke({ width: rad === v.arenaRadius ? 5 : 1.5, color: rad === v.arenaRadius ? 0x9f66ff : 0x5c3698, alpha: rad === v.arenaRadius ? 0.72 : 0.32 });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        bgG.moveTo(0, 0).lineTo(Math.cos(a) * v.arenaRadius, Math.sin(a) * v.arenaRadius).stroke({ width: 1.4, color: 0x5a388e, alpha: 0.24 });
      }
      for (const d of this.dustSeeds) {
        const py = d.y + Math.sin(t * d.spd + d.x) * 38;
        bgG.circle(d.x, py, d.r).fill({ color: d.col, alpha: 0.24 + 0.14 * Math.sin(t * 2 + d.x) });
      }
      // Subtle spinning dimensional rift below the sanctuary
      this.wormholeSp.visible = Boolean(this.wormholeTex);
      this.wormholeSp.position.set(0, 0);
      this.wormholeSp.width = 780; this.wormholeSp.height = 780;
      this.wormholeSp.rotation = -t * 0.28;
      this.wormholeSp.alpha = 0.44;
      // Floating obsidian-brass Sanctuary platform at (0, 0)
      this.centerSp.visible = Boolean(this.centerTex);
      this.centerSp.position.set(0, 0);
      this.centerSp.width = 480; this.centerSp.height = 480;
      this.centerSp.rotation = t * 0.04;
      this.centerSp.alpha = v.mode === 'global_boss' ? 0.88 : 0.96;

      // Battle-Royale Acid Storm ring (Tournament modes only)
      if (v.mode !== 'global_boss') {
        const sr = v.stormRadius;
        const outer = v.arenaRadius + 1400;
        const wallPts: number[] = [];
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          wallPts.push(Math.cos(a) * outer, Math.sin(a) * outer);
        }
        stG.poly(wallPts, true).fill({ color: 0x26c844, alpha: 0.18 });
        stG.circle(0, 0, sr).cut();
        const pulse = 0.5 + 0.5 * Math.sin(t * 8);
        stG.circle(0, 0, sr).stroke({ width: 8 + pulse * 4, color: 0x52ff4c, alpha: 0.65 + pulse * 0.25 });
        stG.circle(0, 0, sr - 6).stroke({ width: 2, color: 0xd8ff96, alpha: 0.85 });
      }
    }

    // Render participating Veil fighters (real baked modular aircraft sprites!)
    for (const f of v.fighters) {
      if (!f.alive) continue;
      seen.add(f.id);
      const pair = this.getPair(f);
      let sp = this.fighterSprites.get(f.id);
      if (!sp) { sp = new Sprite(Texture.EMPTY); sp.anchor.set(0.5); this.airContainer.addChild(sp); this.fighterSprites.set(f.id, sp); }
      sp.visible = true;
      if (pair && sp.texture !== pair.tex) sp.texture = pair.tex;
      const bankX = 1 - Math.abs(f.bank) * 0.16;
      sp.position.set(f.x, f.y); sp.rotation = f.angle + Math.PI * 0.5;
      sp.scale.set(bankX * (96 / 192), 96 / 192);
      sp.tint = f.flash > 0.1 ? 0xffe4b8 : 0xffffff;

      if (v.stage !== 'entering') {
        const isAlly = v.mode === 'global_boss' || (v.mode === 'clan_vs_clan' && f.species === playerSp);
        const col = CLAN_META[f.species].hex;
        const hpRatio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
        fxG.circle(f.x, f.y, 44).stroke({ width: isAlly ? 2.6 : 2.2, color: isAlly ? 0x58ffd2 : col, alpha: 0.78 });
        if (f.aiLevel >= 4) fxG.circle(f.x, f.y, 38).stroke({ width: 1.6, color: f.aiLevel === 5 ? 0xffdf68 : 0xffaa44, alpha: 0.72 });
        if (f.ai.dashTimer > 0) fxG.circle(f.x, f.y, 54).stroke({ width: 2.0, color: 0x98f6ff, alpha: 0.6 });
        if (isAlly) {
          const a0 = Math.PI * 0.24; const a1 = Math.PI * 0.76;
          fxG.arc(f.x, f.y, 50, a0, a1).stroke({ width: 5, color: 0x0b1118, alpha: 0.78 });
          if (hpRatio > 0.01) fxG.arc(f.x, f.y, 50, a0, a0 + (a1 - a0) * hpRatio).stroke({ width: 3.2, color: 0x4dff98, alpha: 0.96 });
        } else {
          drawEnemyArcHp(fxG, f.x, f.y, 50, hpRatio);
        }
        this.labels.set(f.id, f.x, f.y + 57, tr(getHeroDef(f.heroId).nameKey), isAlly ? '#7effdf' : '#ff8e86');
      }
    }
    this.airContainer.addChild(this.labels.container);
    this.labels.prune(v.stage === 'entering' ? new Set() : seen);
    for (const [id, sp] of this.fighterSprites) {
      if (!seen.has(id)) { sp.parent?.removeChild(sp); sp.destroy(); this.fighterSprites.delete(id); }
    }

    // Full-screen hyperspace warp flash during `warping`
    if (v.stage === 'warping') {
      const p = 1 - Math.max(0, v.stageTimer / 1.05);
      scG.rect(0, 0, vw, vh).fill({ color: 0x160832, alpha: 0.82 });
      const cx = vw * 0.5; const cy = vh * 0.5;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + t * 2.2;
        const r0 = 40 + (i % 5) * 28 + p * 180;
        const r1 = r0 + 180 + p * 260;
        scG.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0).lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
          .stroke({ width: 2.5, color: i % 3 === 0 ? 0x6ce8ff : (i % 3 === 1 ? 0xd088ff : 0xffd268), alpha: 0.78 });
      }
      if (p > 0.72) scG.rect(0, 0, vw, vh).fill({ color: 0xffffff, alpha: (p - 0.72) / 0.28 * 0.9 });
    }
  }
}
