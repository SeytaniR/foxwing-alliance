import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { drawAircraftArcs, drawEnemyArcHp, drawSegmentedPips } from './arcBars';

/**
 * Draws pooled ground enemies, air enemies, projectiles, player aircraft,
 * and Steambirds-style arc bars using PixiJS v8 containers.
 */
export class EntityLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  readonly arcGraphics = new Graphics();
  readonly groundGraphics = new Graphics();
  readonly projGraphics = new Graphics();
  readonly flybyGraphics = new Graphics();

  private readonly playerShadow = new Sprite();
  private readonly playerSprite = new Sprite();
  private readonly overlayCanvas = document.createElement('canvas');
  private readonly overlayCtx: CanvasRenderingContext2D;
  private readonly overlayTex: Texture;
  private readonly overlaySprite: Sprite;
  private playerTex: Texture | null = null;
  private playerShadowTex: Texture | null = null;
  private lastSockets = {
    hullSize: 112, cabY: -10, cabSize: 47, wingY: -8, sideX: 40, frontY: -56,
    propY: -52, rearPropY: 24, rearY: 24, rotorScale: 176, rotorX: 64.3,
    rocketX: 20, rocketY: 56, pulseX: 22.7, pulseY: 54, turbineY: 58
  };

  private readonly enemySprites = new Map<number, Sprite>();
  private readonly turretSprites = new Map<number, Sprite>();
  private readonly cachedTex: Record<string, Texture> = {};
  private lastBuildSig = '';

  constructor(private readonly sprites: SpriteBank) {
    this.groundContainer.addChild(this.groundGraphics);
    this.airContainer.addChild(this.projGraphics);
    this.airContainer.addChild(this.arcGraphics);

    this.playerShadow.anchor.set(0.5);
    this.playerShadow.alpha = 0.28;
    this.playerSprite.anchor.set(0.5);

    this.overlayCanvas.width = 220;
    this.overlayCanvas.height = 220;
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    this.overlayTex = Texture.from(this.overlayCanvas);
    this.overlaySprite = new Sprite(this.overlayTex);
    this.overlaySprite.anchor.set(0.5);

    this.airContainer.addChild(this.playerShadow);
    this.airContainer.addChild(this.playerSprite);
    this.airContainer.addChild(this.overlaySprite);
  }

  private getTex(key: string): Texture | null {
    if (this.cachedTex[key]) return this.cachedTex[key];
    if (!this.sprites.isReady(key)) return null;
    const t = Texture.from(this.sprites.images[key]);
    this.cachedTex[key] = t;
    return t;
  }

  private ensurePlayerBaked(sim: GameSimulation): void {
    const sig = JSON.stringify(sim.build.slots);
    if (sig === this.lastBuildSig && this.playerTex) return;
    this.lastBuildSig = sig;
    const baked = this.sprites.bakeAircraft(sim.build);
    this.lastSockets = baked.sockets;
    this.playerTex?.destroy(true);
    this.playerShadowTex?.destroy(true);
    this.playerTex = Texture.from(baked.canvas);
    this.playerShadowTex = Texture.from(baked.shadowCanvas);
    this.playerSprite.texture = this.playerTex;
    this.playerShadow.texture = this.playerShadowTex;
    this.playerSprite.width = 104;
    this.playerSprite.height = 104;
    this.playerShadow.width = 92;
    this.playerShadow.height = 92;
  }

  render(sim: GameSimulation, camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
    this.ensurePlayerBaked(sim);
    const p = sim.player;
    const gg = this.groundGraphics;
    const pg = this.projGraphics;
    const ag = this.arcGraphics;
    const fg = this.flybyGraphics;
    gg.clear(); pg.clear(); ag.clear(); fg.clear();

    // Update player aircraft sprite + live overlay canvas
    this.playerSprite.visible = p.hp > 0;
    this.playerShadow.visible = p.hp > 0;
    this.overlaySprite.visible = p.hp > 0;
    if (p.hp > 0) {
      const bankX = 1 - Math.abs(p.bank) * 0.16;
      this.playerSprite.position.set(p.x, p.y);
      this.playerSprite.rotation = p.angle + Math.PI * 0.5;
      this.playerSprite.scale.set(bankX * (104 / 192), 104 / 192);
      this.playerSprite.alpha = p.invuln > 0 && Math.floor(p.invuln * 18) % 2 === 1 ? 0.55 : 1;

      this.playerShadow.position.set(p.x + 28, p.y + 32);
      this.playerShadow.rotation = p.angle + Math.PI * 0.5;
      this.playerShadow.scale.set(bankX * (92 / 128), 92 / 128);

      const octx = this.overlayCtx;
      octx.clearRect(0, 0, 220, 220);
      octx.save();
      octx.translate(110, 110);
      this.sprites.drawOverlays2D(octx, sim.build, this.lastSockets, 104 / 192, sim.time, p.boostHeat, p.turretLocalAngle, p.maxShield > 0 ? p.shield / p.maxShield : 0);
      octx.restore();
      this.overlayTex.source.update();
      this.overlaySprite.position.set(p.x, p.y);
      this.overlaySprite.rotation = p.angle + Math.PI * 0.5;
      this.overlaySprite.scale.set(bankX, 1);

      drawAircraftArcs(ag, p.x, p.y, p.hp / p.maxHp, p.maxShield > 0 ? p.shield / p.maxShield : 0, p.special / 100, sim.time);
    }

    // Track active pooled enemies
    const seen = new Set<number>();
    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      seen.add(e.id);
      let sp = this.enemySprites.get(e.id);
      if (!sp) {
        sp = new Sprite();
        sp.anchor.set(0.5);
        this.enemySprites.set(e.id, sp);
        (e.kind === 'aa_turret' ? this.groundContainer : this.airContainer).addChild(sp);
      }
      if (e.kind === 'aa_turret') {
        const bTex = this.getTex('aa_base');
        if (bTex) sp.texture = bTex;
        sp.width = 58; sp.height = 58;
        sp.position.set(e.x, e.y);
        sp.tint = e.flash > 0.1 ? 0xfff0b8 : 0xffffff;
        let tsp = this.turretSprites.get(e.id);
        if (!tsp) {
          tsp = new Sprite();
          tsp.anchor.set(0.5);
          this.turretSprites.set(e.id, tsp);
          this.groundContainer.addChild(tsp);
        }
        const tTex = this.getTex('aa_turret');
        if (tTex) tsp.texture = tTex;
        tsp.width = 56; tsp.height = 56;
        tsp.position.set(e.x, e.y);
        tsp.rotation = e.turretAngle + Math.PI * 0.5;
        gg.circle(e.x, e.y, Math.hypot(p.x - e.x, p.y - e.y) < 140 ? 60 : 54).stroke({ width: 1.8, color: 0xf4c254, alpha: Math.hypot(p.x - e.x, p.y - e.y) < 140 ? 0.72 : 0.3 });
        drawSegmentedPips(gg, e.x, e.y + 34, e.pips, e.maxPips);
        if (e.aimTimer > 0) gg.circle(e.x + Math.cos(e.turretAngle) * 20, e.y + Math.sin(e.turretAngle) * 20, 6).fill({ color: 0xff4c36, alpha: 0.75 });
      } else if (e.kind === 'kamikaze') {
        const tex = this.getTex('kamikaze_drone');
        if (tex) { sp.texture = tex; sp.width = 52; sp.height = 52; }
        sp.position.set(e.x, e.y);
        sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xffffff : 0xffffff;
        if (e.state === 1) {
          pg.moveTo(e.sx, e.sy).quadraticCurveTo(e.cx, e.cy, e.lockX, e.lockY).stroke({ width: 2.2, color: 0xff6236, alpha: 0.65 });
          pg.circle(e.lockX, e.lockY, 128).stroke({ width: 1.6, color: 0xff7838, alpha: 0.45 });
        }
        drawEnemyArcHp(ag, e.x, e.y, 26, e.hp / e.maxHp);
      } else if (e.kind === 'crab') {
        const tex = this.getTex('crab_hull');
        if (tex) { sp.texture = tex; sp.width = 112; sp.height = 112; }
        sp.position.set(e.x, e.y); sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xffe4b8 : 0xffffff;
        drawEnemyArcHp(ag, e.x, e.y, 58, e.hp / e.maxHp);
      } else if (e.kind === 'centipede') {
        const tex = this.getTex('centipede_parts');
        if (tex) { sp.texture = tex; sp.width = 62; sp.height = 62; }
        sp.position.set(e.x, e.y); sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = 0xa8ff66;
        drawEnemyArcHp(ag, e.x, e.y, 34, e.hp / e.maxHp);
      }
    }
    for (const [id, sp] of this.enemySprites) {
      if (!seen.has(id)) { sp.parent?.removeChild(sp); sp.destroy(); this.enemySprites.delete(id); }
    }
    for (const [id, tsp] of this.turretSprites) {
      if (!seen.has(id)) { tsp.parent?.removeChild(tsp); tsp.destroy(); this.turretSprites.delete(id); }
    }

    // Pooled projectiles + cinema-3D rising flak flyby!
    for (const pr of sim.projPool.items) {
      if (!pr.active) continue;
      if (pr.kind === 'bomb') {
        const rad = 5 + pr.z * 7;
        gg.circle(pr.tx, pr.ty, 8 + 24 * pr.z).stroke({ width: 1.8, color: 0xffe268, alpha: 0.65 });
        gg.circle(pr.x, pr.y, rad).fill({ color: 0x4b5438 }).stroke({ width: 1.4, color: 0xe64a34 });
      } else if (pr.kind === 'flak') {
        if (pr.z <= 1.08) {
          gg.circle(pr.tx, pr.ty, 10 + (1 - pr.z) * 26).stroke({ width: 1.5, color: 0xff5a3c, alpha: 0.6 });
          const r = 3 + pr.z * 7;
          pg.circle(pr.x, pr.y, r * 1.6).fill({ color: 0xff7828, alpha: 0.45 });
          pg.circle(pr.x, pr.y, r).fill({ color: 0xfff0b2 });
        } else {
          // Cinema-3D screen-space rush above clouds & HUD!
          const persp = 1 / Math.max(0.08, 1 - (pr.z - 1) * 0.56);
          const sx = viewW * 0.5 + (pr.x - camX) * zoom * persp;
          const sy = viewH * 0.5 + (pr.y - camY) * zoom * persp;
          const r = Math.min(165, 9 * persp);
          const fade = pr.z > 2.0 ? Math.max(0, 1 - (pr.z - 2.0) / 0.55) : 1;
          fg.circle(sx, sy, r * 1.6).fill({ color: 0xff7e28, alpha: 0.42 * fade });
          fg.circle(sx, sy, r * 0.65).fill({ color: 0x2c1c14, alpha: 0.85 * fade }).stroke({ width: Math.max(2, r * 0.12), color: 0xffc856, alpha: fade });
          fg.circle(sx + r * 0.1, sy - r * 0.1, r * 0.25).fill({ color: 0xfff8d2, alpha: fade });
        }
      } else if (pr.kind === 'lightning') {
        pg.circle(pr.x, pr.y, 7).fill({ color: 0x70f4ff, alpha: 0.85 });
        pg.circle(pr.x, pr.y, 3.2).fill({ color: 0xffffff });
      } else if (pr.kind === 'heavy') {
        pg.circle(pr.x, pr.y, 8).fill({ color: 0xff9232, alpha: 0.5 });
        pg.circle(pr.x, pr.y, 5).fill({ color: 0xfff4be });
      } else if (pr.kind === 'missile') {
        pg.circle(pr.x, pr.y, 5.5).fill({ color: 0xffb85c }).stroke({ width: 1.5, color: 0xd93a2e });
      } else if (pr.kind === 'flamer' || pr.kind === 'flame') {
        pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0xff7c28, alpha: Math.max(0, 1 - pr.life / pr.maxLife) * 0.72 });
      } else if (pr.kind === 'arc_pulse') {
        pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0x5ee0ff, alpha: Math.max(0, 1 - pr.life / pr.maxLife) * 0.65 });
      } else if (pr.kind === 'mine') {
        pg.circle(pr.x, pr.y, 24).stroke({ width: 1.2, color: 0xffa838, alpha: 0.35 });
        pg.circle(pr.x, pr.y, 9).fill({ color: 0x2c343a }).stroke({ width: 1.5, color: 0xffc84a });
      } else if (pr.fromPlayer) {
        pg.moveTo(pr.x - Math.cos(pr.angle) * 12, pr.y - Math.sin(pr.angle) * 12).lineTo(pr.x, pr.y).stroke({ width: 3.4, color: 0xffd268 });
      } else {
        pg.circle(pr.x, pr.y, pr.radius * 1.4).fill({ color: 0xff3b48, alpha: 0.38 });
        pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0xff5240 });
        pg.circle(pr.x, pr.y, pr.radius * 0.42).fill({ color: 0xfff4d4 });
      }
    }
  }
}
