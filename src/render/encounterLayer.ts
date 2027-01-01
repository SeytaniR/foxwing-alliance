import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { getHeroDef } from '../data/heroes';
import { t as tr } from '../i18n';
import { CLAN_META, INTERACT_RANGE, isSameClan, type NpcPilot } from '../core/encounterTypes';
import { getRelationScore, getRelationTier } from '../core/relationshipSystem';
import { drawEnemyArcHp } from './arcBars';
import { PilotLabelGroup } from './pilotLabelHelper';

interface BakedTexPair {
  tex: Texture;
  shadow: Texture;
}

/**
 * Renders neutral patrol pilots, allied wingmen, and hostile rival pilots using
 * real baked modular aircraft sprites from SpriteBank (cached per heroId).
 */
export class EncounterLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  private readonly bakedCache = new Map<string, BakedTexPair>();
  private readonly spritesMap = new Map<number, Sprite>();
  private readonly shadowsMap = new Map<number, Sprite>();
  private readonly labels = new PilotLabelGroup();

  constructor(private readonly sprites: SpriteBank) {
    this.airContainer.addChild(this.labels.container);
  }

  private getBakedPair(n: NpcPilot): BakedTexPair | null {
    const existing = this.bakedCache.get(n.heroId);
    if (existing) return existing;
    if (this.sprites.loadedCount <= 0) return null;
    const baked = this.sprites.bakeAircraft(n.build);
    const pair: BakedTexPair = {
      tex: Texture.from(baked.canvas),
      shadow: Texture.from(baked.shadowCanvas)
    };
    this.bakedCache.set(n.heroId, pair);
    return pair;
  }

  private drawArcBar(ag: Graphics, x: number, y: number, r: number, ratio: number, color: number): void {
    const c = Math.max(0, Math.min(1, ratio));
    const a0 = Math.PI * 0.24;
    const a1 = Math.PI * 0.76;
    ag.arc(x, y, r, a0, a1).stroke({ width: 5, color: 0x0b1118, alpha: 0.78 });
    if (c > 0.01) {
      ag.arc(x, y, r, a0, a0 + (a1 - a0) * c).stroke({ width: 3.2, color, alpha: 0.96 });
    }
  }

  render(sim: GameSimulation, pg: Graphics, ag: Graphics): void {
    const pilots = sim.encounters.pilots;
    const seen = new Set<number>();
    const playerSp = getHeroDef(sim.heroId).species;
    const t = sim.time;

    for (let i = 0; i < pilots.length; i++) {
      const n = pilots[i];
      seen.add(n.id);
      const pair = this.getBakedPair(n);
      const same = isSameClan(playerSp, n.species);
      const dist = Math.hypot(n.x - sim.player.x, n.y - sim.player.y);
      const hpRatio = n.hp / Math.max(1, n.maxHp);
      const pulse = 0.5 + Math.sin(t * 5.2 + n.id) * 0.35;

      // Ground shadow (below mid-altitude clouds)
      let sh = this.shadowsMap.get(n.id);
      if (!sh) {
        sh = new Sprite();
        sh.anchor.set(0.5);
        sh.alpha = 0.34;
        this.groundContainer.addChild(sh);
        this.shadowsMap.set(n.id, sh);
      }
      if (pair) sh.texture = pair.shadow;
      const bankX = 1 - Math.abs(n.bank) * 0.16;
      sh.position.set(n.x + 44, n.y + 52);
      sh.rotation = n.angle + Math.PI * 0.5;
      sh.scale.set(bankX * (82 / 128), 82 / 128);

      // Stance ring, HP arc & pilot nameplate
      const pName = n.isRebel ? tr('dossier.unit.rebel_scout.name') : tr(getHeroDef(n.heroId).nameKey);
      let lblColor = same ? '#9effe0' : CLAN_META[n.species].color;
      let lblY = n.y + 50;
      if (n.stance === 'neutral' && !n.dismissed) {
        const ringCol = same ? 0x58ffd2 : CLAN_META[n.species].hex;
        pg.circle(n.x, n.y, 44 + pulse * 8).stroke({ width: 2.2, color: ringCol, alpha: 0.45 + pulse * 0.32 });
        if (dist <= INTERACT_RANGE) {
          pg.circle(n.x, n.y, 62 + Math.sin(t * 3.5) * 4).stroke({ width: 1.5, color: same ? 0x9effe0 : 0xffe066, alpha: 0.32 });
        }
      } else if (n.stance === 'ally') {
        const tier = getRelationTier(getRelationScore(sim.relationships, sim.heroId, n.heroId));
        if (tier === 'bonded') {
          pg.circle(n.x, n.y, 46 + pulse * 3).stroke({ width: 2.2, color: 0xffd966, alpha: 0.78 });
          pg.circle(n.x, n.y, 40).stroke({ width: 1.8, color: 0x58ffd2, alpha: 0.85 });
        } else if (tier === 'trusted') {
          pg.circle(n.x, n.y, 43).stroke({ width: 2.4, color: 0x78fff0, alpha: 0.78 });
        } else {
          pg.circle(n.x, n.y, 42).stroke({ width: 2.0, color: 0x58ffd2, alpha: 0.62 });
        }
        this.drawArcBar(ag, n.x, n.y, 48, hpRatio, tier === 'bonded' ? 0xffdf72 : 0x4dff98);
        lblColor = tier === 'bonded' ? '#ffe27a' : '#72ffda';
        lblY = n.y + 56;
      } else if (n.stance === 'hostile') {
        pg.circle(n.x, n.y, 44 + pulse * 3).stroke({ width: 2.4, color: 0xff463c, alpha: 0.72 });
        if (n.aiLevel >= 4) pg.circle(n.x, n.y, 38).stroke({ width: 1.8, color: n.aiLevel === 5 ? 0xffd858 : 0xff9a38, alpha: 0.82 });
        if (n.ai.dashTimer > 0) pg.circle(n.x, n.y, 54).stroke({ width: 2.0, color: 0x96f6ff, alpha: 0.65 });
        drawEnemyArcHp(ag, n.x, n.y, 48, hpRatio);
        lblColor = n.aiLevel >= 4 ? '#ffbe78' : '#ff8c84';
        lblY = n.y + 56;
      }
      this.labels.set(n.id, n.x, lblY, pName, lblColor);

      // Main modular aircraft sprite
      let sp = this.spritesMap.get(n.id);
      if (!sp) {
        sp = new Sprite();
        sp.anchor.set(0.5);
        this.airContainer.addChild(sp);
        this.spritesMap.set(n.id, sp);
      }
      if (pair) sp.texture = pair.tex;
      sp.position.set(n.x, n.y);
      sp.rotation = n.angle + Math.PI * 0.5;
      sp.scale.set(bankX * (96 / 192), 96 / 192);
      sp.tint = n.flash > 0.1 ? 0xffe4b8 : (n.stance === 'hostile' ? 0xffd2cc : 0xffffff);
    }

    this.airContainer.addChild(this.labels.container);
    this.labels.prune(seen);
    for (const [id, sp] of this.spritesMap) {
      if (!seen.has(id)) { sp.parent?.removeChild(sp); sp.destroy(); this.spritesMap.delete(id); }
    }
    for (const [id, sh] of this.shadowsMap) {
      if (!seen.has(id)) { sh.parent?.removeChild(sh); sh.destroy(); this.shadowsMap.delete(id); }
    }
  }
}
