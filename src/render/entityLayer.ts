import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import { CRAB_CHARGE_DASH, CRAB_DASHING, CRAB_HOOK_FLYING, CRAB_HOOK_REELING, CRAB_HOOK_RETRACT, CRAB_HOOK_WINDUP } from '../core/bossCrabSystem';
import { CENT_LUNGE } from '../core/bossCentipedeSystem';
import { CENTIPEDE_SEG_COUNT } from '../core/enemyHelpers';
import { drawAircraftArcs, drawEnemyArcHp } from './arcBars';
import { drawAaGroundExtras, drawCentipedeTelegraph, drawCrabTelegraphsAndChain, drawFlybyPass, drawKamikazeTelegraph, drawRisingFlak, drawSeaPlatform } from './enemyVisuals';
import { applyPlayerFallVisuals, drawSkillVisuals } from './skillVisuals';
import { drawUltimateVisuals } from './ultimateVisuals';
import { drawPoiVisuals } from './poiVisuals';
import { NewBossLayer } from './newBossLayer';
import { HiveBossLayer } from './hiveBossLayer';
import { EncounterLayer } from './encounterLayer';
import { clamp } from '../core/math';

export class EntityLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  readonly groundGraphics = new Graphics();
  readonly projGraphics = new Graphics();
  readonly arcGraphics = new Graphics();
  readonly flybyGraphics = new Graphics();
  private readonly newBossLayer = new NewBossLayer();
  private readonly hiveBossLayer = new HiveBossLayer();
  private readonly encounterLayer: EncounterLayer;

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
  private readonly enemyShadows = new Map<number, Sprite>();
  private readonly turretSprites = new Map<number, Sprite>();
  private readonly hookSprites = new Map<number, Sprite>();
  private readonly segSprites = new Map<number, Sprite[]>();
  private readonly segShadows = new Map<number, Sprite[]>();
  private readonly ruinSprites: Sprite[] = [];
  private readonly bombSprites: Sprite[] = [];
  private readonly cachedTex: Record<string, Texture> = {};
  private readonly cachedShad: Record<string, Texture> = {};
  private lastBuildSig = '';

  constructor(private readonly sprites: SpriteBank) {
    this.encounterLayer = new EncounterLayer(sprites);
    this.groundContainer.addChild(this.groundGraphics, this.newBossLayer.groundContainer, this.hiveBossLayer.groundContainer, this.encounterLayer.groundContainer);
    // Player shadow lives on groundContainer BELOW mid-altitude clouds!
    this.playerShadow.anchor.set(0.5); this.playerShadow.alpha = 0.36;
    this.groundContainer.addChild(this.playerShadow);

    this.airContainer.addChild(this.projGraphics, this.newBossLayer.airContainer, this.hiveBossLayer.airContainer, this.encounterLayer.airContainer, this.arcGraphics);
    this.playerSprite.anchor.set(0.5);
    this.overlayCanvas.width = 220; this.overlayCanvas.height = 220;
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    this.overlayTex = Texture.from(this.overlayCanvas);
    this.overlaySprite = new Sprite(this.overlayTex); this.overlaySprite.anchor.set(0.5);
    this.airContainer.addChild(this.playerSprite, this.overlaySprite);
  }

  private getTex(key: string): Texture | null {
    if (this.cachedTex[key]) return this.cachedTex[key];
    if (!this.sprites.isReady(key)) return null;
    const t = Texture.from(this.sprites.images[key]);
    this.cachedTex[key] = t; return t;
  }

  private getShad(key: string): Texture | null {
    if (this.cachedShad[key]) return this.cachedShad[key];
    const c = this.sprites.getShadowCanvas(key);
    if (!c) return null;
    const t = Texture.from(c);
    this.cachedShad[key] = t; return t;
  }

  private ensurePlayerBaked(sim: GameSimulation): void {
    const sig = JSON.stringify(sim.build.slots);
    if (sig === this.lastBuildSig && this.playerTex) return;
    this.lastBuildSig = sig;
    const baked = this.sprites.bakeAircraft(sim.build);
    this.lastSockets = baked.sockets;
    this.playerTex?.destroy(true); this.playerShadowTex?.destroy(true);
    this.playerTex = Texture.from(baked.canvas);
    this.playerShadowTex = Texture.from(baked.shadowCanvas);
    this.playerSprite.texture = this.playerTex; this.playerShadow.texture = this.playerShadowTex;
    this.playerSprite.width = 104; this.playerSprite.height = 104;
    this.playerShadow.width = 88; this.playerShadow.height = 88;
  }

  private cleanupMap(map: Map<number, Sprite>, seen: Set<number>): void {
    for (const [id, sp] of map) {
      if (!seen.has(id)) { sp.parent?.removeChild(sp); sp.destroy(); map.delete(id); }
    }
  }

  render(sim: GameSimulation, camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
    this.ensurePlayerBaked(sim);
    const p = sim.player;
    const gg = this.groundGraphics; const pg = this.projGraphics; const ag = this.arcGraphics; const fg = this.flybyGraphics;
    gg.clear(); pg.clear(); ag.clear(); fg.clear();
    drawPoiVisuals(gg, sim);

    // 1. Scorched AA bunker ruins on ground layer
    for (let i = 0; i < sim.ruins.length; i++) {
      const r = sim.ruins[i];
      if (r.seaPlatform) drawSeaPlatform(gg, r.x, r.y, 35);
      let rs = this.ruinSprites[i];
      if (!rs) { rs = new Sprite(); rs.anchor.set(0.5); this.groundContainer.addChildAt(rs, 1); this.ruinSprites[i] = rs; }
      const rt = this.getTex('aa_ruin'); if (rt) rs.texture = rt;
      rs.visible = true; rs.position.set(r.x, r.y); rs.rotation = r.rot; rs.width = 58; rs.height = 58;
      rs.alpha = r.life > 13 ? clamp(1 - (r.life - 13) / 5, 0, 1) : 1;
    }
    for (let i = sim.ruins.length; i < this.ruinSprites.length; i++) this.ruinSprites[i].visible = false;

    // 2. Pooled enemies (ground shadows on groundContainer BELOW clouds!)
    const seen = new Set<number>(); const seenTurret = new Set<number>(); const seenHook = new Set<number>(); const seenSeg = new Set<number>();
    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      seen.add(e.id);

      if (e.kind === 'aa_turret') {
        if (e.poiId.startsWith('mining_raid:')) continue;
        seenTurret.add(e.id);
        drawAaGroundExtras(gg, pg, e, p.x, p.y, sim.time);
        let sp = this.enemySprites.get(e.id);
        if (!sp) { sp = new Sprite(); sp.anchor.set(0.5); this.groundContainer.addChild(sp); this.enemySprites.set(e.id, sp); }
        const bTex = this.getTex('aa_base'); if (bTex) sp.texture = bTex;
        sp.width = 58; sp.height = 58; sp.position.set(e.x, e.y); sp.tint = e.flash > 0.1 ? 0xfff0b8 : 0xd4e2ec;

        let tsp = this.turretSprites.get(e.id);
        if (!tsp) { tsp = new Sprite(); tsp.anchor.set(0.5); this.groundContainer.addChild(tsp); this.turretSprites.set(e.id, tsp); }
        const tTex = this.getTex('aa_turret'); if (tTex) tsp.texture = tTex;
        const rec = e.recoil * 6;
        tsp.width = 56; tsp.height = 56; tsp.rotation = e.turretAngle + Math.PI * 0.5;
        tsp.position.set(e.x - Math.cos(e.turretAngle) * rec, e.y - Math.sin(e.turretAngle) * rec);
        tsp.tint = e.flash > 0.1 ? 0xfff0b8 : 0xd4e2ec;
      } else if (e.kind === 'crab') {
        seenTurret.add(e.id);
        drawCrabTelegraphsAndChain(pg, e);
        const sup = e.isSupreme;
        const hSz = sup ? 244 : 188; const shSz = sup ? 224 : 176; const tSz = sup ? 136 : 104;
        const frameIdx = (e.state === CRAB_HOOK_WINDUP || e.state === CRAB_HOOK_FLYING || e.state === CRAB_HOOK_REELING) ? 1 : (e.state === CRAB_CHARGE_DASH ? 2 : (e.state === CRAB_DASHING ? 3 : 0));
        const bob = Math.sin(e.hoverPhase * 3.2) * 3.5;
        const hKey = `crab_hull_${frameIdx}`;
        if (sup && !e.defeated) {
          const aCol = e.phase2 ? 0xff4c38 : 0xffcc48;
          pg.circle(e.x, e.y + bob, 96 + Math.sin(sim.time * 5) * 6).stroke({ width: 3.2, color: aCol, alpha: 0.55 });
        }
        let sh = this.enemyShadows.get(e.id);
        if (!sh) { sh = new Sprite(); sh.anchor.set(0.5); sh.alpha = 0.36; this.groundContainer.addChild(sh); this.enemyShadows.set(e.id, sh); }
        const shT = this.getShad(hKey); if (shT) sh.texture = shT;
        sh.width = shSz; sh.height = shSz; sh.position.set(e.x + 54, e.y + 64 + bob); sh.rotation = e.angle + Math.PI * 0.5;

        if (e.state === CRAB_HOOK_FLYING || e.state === CRAB_HOOK_REELING || e.state === CRAB_HOOK_RETRACT) {
          seenHook.add(e.id);
          let hk = this.hookSprites.get(e.id);
          if (!hk) { hk = new Sprite(); hk.anchor.set(0.5); this.airContainer.addChild(hk); this.hookSprites.set(e.id, hk); }
          const hkT = this.getTex('crab_hook'); if (hkT) hk.texture = hkT;
          hk.width = 46; hk.height = 46; hk.position.set(e.hookX, e.hookY); hk.rotation = e.hookAngle + Math.PI * 0.5;
          hk.tint = e.hookCaught ? 0xffd878 : 0xffffff;
        }
        let sp = this.enemySprites.get(e.id);
        if (!sp) { sp = new Sprite(); sp.anchor.set(0.5); this.airContainer.addChild(sp); this.enemySprites.set(e.id, sp); }
        const hTex = this.getTex(hKey); if (hTex) sp.texture = hTex;
        const baseTint = sup ? (e.phase2 ? 0xff9878 : 0xffe2a4) : 0xffffff;
        sp.width = hSz; sp.height = hSz; sp.position.set(e.x, e.y + bob); sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xffe4b8 : baseTint;
        let tsp = this.turretSprites.get(e.id);
        if (!tsp) { tsp = new Sprite(); tsp.anchor.set(0.5); this.airContainer.addChild(tsp); this.turretSprites.set(e.id, tsp); }
        const tt = this.getTex('crab_turret'); if (tt) tsp.texture = tt;
        tsp.width = tSz; tsp.height = tSz; tsp.rotation = e.turretAngle + Math.PI * 0.5;
        tsp.position.set(e.x - Math.cos(e.turretAngle) * e.recoil, e.y + bob - Math.sin(e.turretAngle) * e.recoil);
        tsp.tint = e.flash > 0.1 ? 0xffe4b8 : baseTint;
        if (!e.defeated) drawEnemyArcHp(ag, e.x, e.y + bob, sup ? 86 : 66, e.hp / e.maxHp);
      } else if (e.kind === 'centipede') {
        seenSeg.add(e.id);
        drawCentipedeTelegraph(pg, e);
        let arr = this.segSprites.get(e.id); let sArr = this.segShadows.get(e.id);
        if (!arr || !sArr) {
          arr = []; sArr = [];
          for (let i = CENTIPEDE_SEG_COUNT - 1; i >= 0; i--) {
            const sh = new Sprite(); sh.anchor.set(0.5); sh.alpha = 0.34; this.groundContainer.addChild(sh); sArr[i] = sh;
          }
          for (let i = CENTIPEDE_SEG_COUNT - 1; i >= 0; i--) {
            const sp = new Sprite(); sp.anchor.set(0.5); this.airContainer.addChild(sp); arr[i] = sp;
          }
          this.segSprites.set(e.id, arr); this.segShadows.set(e.id, sArr);
        }
        for (let i = CENTIPEDE_SEG_COUNT - 1; i >= 0; i--) {
          const s = e.segments[i];
          const key = i === 0 ? 'centipede_head' : (i === CENTIPEDE_SEG_COUNT - 1 ? 'centipede_tail' : 'centipede_body');
          const sz = i === 0 ? 86 : (i === CENTIPEDE_SEG_COUNT - 1 ? 74 : 82);
          const sway = (i > 0 && i < CENTIPEDE_SEG_COUNT - 1) ? Math.sin(e.phase * (e.state === CENT_LUNGE ? 22 : 13) + i * 1.15) * 0.09 : 0;
          const sx = 1 + ((i > 0 && i < CENTIPEDE_SEG_COUNT - 1) ? Math.sin(e.phase * 16 + i * 1.4) * 0.04 : 0);
          const shT = this.getShad(key); if (shT) sArr[i].texture = shT;
          sArr[i].width = sz * 0.9; sArr[i].height = sz * 0.9;
          sArr[i].position.set(s.x + 48, s.y + 56); sArr[i].rotation = s.angle + Math.PI * 0.5;
          if (i === 0 || i === CENTIPEDE_SEG_COUNT - 1) {
            const off = i === 0 ? 12 : -12;
            pg.circle(s.x + Math.cos(s.angle) * off, s.y + Math.sin(s.angle) * off, sz * 0.36).fill({ color: e.state === CENT_LUNGE ? 0x84ff4a : 0x74ff44, alpha: e.state === CENT_LUNGE ? 0.28 : 0.16 });
          }
          const tex = this.getTex(key); if (tex) arr[i].texture = tex;
          arr[i].width = sz * sx; arr[i].height = sz; arr[i].position.set(s.x, s.y); arr[i].rotation = s.angle + Math.PI * 0.5 + sway;
          arr[i].tint = s.flash > 0.1 ? 0xd8ffb0 : 0xffffff;
        }
        if (!e.defeated) drawEnemyArcHp(ag, e.segments[0].x, e.segments[0].y, 44, e.hp / e.maxHp);
      } else if (e.kind === 'kamikaze') {
        drawKamikazeTelegraph(pg, e, sim.time);
        const key = e.state === 0 ? 'kamikaze_0' : 'kamikaze_1';
        const vx = e.state === 1 ? (Math.random() - 0.5) * 3.5 : 0; const vy = e.state === 1 ? (Math.random() - 0.5) * 3.5 : 0;
        let sh = this.enemyShadows.get(e.id);
        if (!sh) { sh = new Sprite(); sh.anchor.set(0.5); sh.alpha = 0.36; this.groundContainer.addChild(sh); this.enemyShadows.set(e.id, sh); }
        const shT = this.getShad(key); if (shT) sh.texture = shT;
        sh.width = 48; sh.height = 48; sh.position.set(e.x + 48, e.y + 56); sh.rotation = e.angle + Math.PI * 0.5;
        if (e.state !== 0) pg.circle(e.x - Math.cos(e.angle) * 6, e.y - Math.sin(e.angle) * 6, 22).fill({ color: 0xff762a, alpha: 0.28 });
        let sp = this.enemySprites.get(e.id);
        if (!sp) { sp = new Sprite(); sp.anchor.set(0.5); this.airContainer.addChild(sp); this.enemySprites.set(e.id, sp); }
        const tex = this.getTex(key); if (tex) sp.texture = tex;
        sp.width = 56; sp.height = 56; sp.position.set(e.x + vx, e.y + vy); sp.rotation = e.angle + Math.PI * 0.5;
        sp.tint = e.flash > 0.1 ? 0xffe4b8 : 0xffffff;
        if (e.hp < e.maxHp) drawEnemyArcHp(ag, e.x, e.y, 26, e.hp / e.maxHp);
      }
    }

    this.newBossLayer.render(sim, gg, pg, ag); this.hiveBossLayer.render(sim, pg, ag); this.encounterLayer.render(sim, pg, ag);
    this.cleanupMap(this.enemySprites, seen); this.cleanupMap(this.enemyShadows, seen);
    this.cleanupMap(this.turretSprites, seenTurret); this.cleanupMap(this.hookSprites, seenHook);
    for (const [id, arr] of this.segSprites) { if (!seenSeg.has(id)) { arr.forEach((s) => { s.parent?.removeChild(s); s.destroy(); }); this.segSprites.delete(id); } }
    for (const [id, arr] of this.segShadows) { if (!seenSeg.has(id)) { arr.forEach((s) => { s.parent?.removeChild(s); s.destroy(); }); this.segShadows.delete(id); } }

    // 3. Player aircraft (high above clouds) + ground shadow (below clouds!)
    const falling = p.hp <= 0 && p.deathStarted && !p.deathExploded;
    this.playerSprite.visible = p.hp > 0 || falling; this.playerShadow.visible = p.hp > 0 || falling; this.overlaySprite.visible = p.hp > 0;
    if (p.hp > 0) {
      const rollFlip = sim.skills.rollTimer > 0 ? Math.cos(sim.skills.rollTimer * Math.PI * 4) : 1;
      const bankX = (1 - Math.abs(p.bank) * 0.16) * (Math.abs(rollFlip) < 0.2 ? 0.2 : rollFlip);
      const phantomActive = sim.skills.ultTimer > 0 && sim.skills.ultKind === 'phantom_squadron';
      const cloakA = sim.skills.cloakTimer > 0 ? 0.34 : (phantomActive ? 0.52 : 1);
      const pAlpha = cloakA * (p.invuln > 0 && sim.skills.cloakTimer <= 0 && !phantomActive && Math.floor(p.invuln * 18) % 2 === 1 ? 0.55 : 1);
      this.airContainer.addChild(this.playerSprite, this.overlaySprite);
      this.playerSprite.position.set(p.x, p.y); this.playerSprite.rotation = p.angle + Math.PI * 0.5;
      this.playerSprite.scale.set(bankX * (104 / 192), 104 / 192);
      this.playerSprite.alpha = pAlpha;
      this.playerSprite.tint = p.levelUpTimer > 0.75 ? 0xfff0a8 : 0xffffff;
      this.playerShadow.position.set(p.x + 48, p.y + 56); this.playerShadow.rotation = p.angle + Math.PI * 0.5;
      this.playerShadow.scale.set(Math.abs(bankX) * (88 / 128), 88 / 128);
      this.overlayCtx.clearRect(0, 0, 220, 220); this.overlayCtx.save(); this.overlayCtx.translate(110, 110);
      this.sprites.drawOverlays2D(this.overlayCtx, sim.build, this.lastSockets, 104 / 192, sim.time, p.boostHeat, p.turretLocalAngle, p.maxShield > 0 ? p.shield / p.maxShield : 0);
      this.overlayCtx.restore(); this.overlayTex.source.update();
      this.overlaySprite.position.set(p.x, p.y); this.overlaySprite.rotation = p.angle + Math.PI * 0.5; this.overlaySprite.scale.set(bankX, 1); this.overlaySprite.alpha = cloakA;
      drawAircraftArcs(ag, p.x, p.y, p.hp / p.maxHp, p.maxShield > 0 ? p.shield / p.maxShield : 0, p.special / 100, sim.time);
    } else if (falling) applyPlayerFallVisuals(p, this.playerSprite, this.playerShadow, pg);

    drawSkillVisuals(gg, pg, ag, sim);
    drawUltimateVisuals(gg, pg, ag, sim);

    // 4. Pooled projectiles + depth-sorted rising flak + shrinking bombs
    let bombIdx = 0;
    for (const pr of sim.projPool.items) {
      if (!pr.active) continue;
      if (pr.kind === 'bomb') {
        gg.circle(pr.tx, pr.ty, 8 + 26 * pr.z).stroke({ width: 2, color: 0xffe066, alpha: 0.4 + (1 - pr.z) * 0.5 });
        gg.ellipse(pr.x + 26 * pr.z, pr.y + 30 * pr.z, 6 + 6 * pr.z, 4 + 4 * pr.z).fill({ color: 0x0a0e0c, alpha: 0.28 + (1 - pr.z) * 0.25 });
        let bs = this.bombSprites[bombIdx++];
        if (!bs) { bs = new Sprite(); bs.anchor.set(0.5); this.groundContainer.addChild(bs); this.bombSprites.push(bs); }
        const bt = this.getTex('player_bomb'); if (bt) bs.texture = bt;
        const bsz = 14 + 20 * pr.z;
        bs.visible = true; bs.width = bsz; bs.height = bsz; bs.position.set(pr.x, pr.y); bs.rotation = pr.angle + Math.PI * 0.5;
      } else if (pr.kind === 'flak') {
        drawRisingFlak(gg, pg, pr, sim.time);
      } else if (pr.kind === 'lightning') { pg.circle(pr.x, pr.y, 7).fill({ color: 0x70f4ff, alpha: 0.85 }); pg.circle(pr.x, pr.y, 3.2).fill({ color: 0xffffff }); }
      else if (pr.kind === 'heavy') { pg.circle(pr.x, pr.y, 8).fill({ color: 0xff9232, alpha: 0.5 }); pg.circle(pr.x, pr.y, 5).fill({ color: 0xfff4be }); }
      else if (pr.kind === 'missile') { pg.circle(pr.x, pr.y, 5.5).fill({ color: 0xffb85c }).stroke({ width: 1.5, color: 0xd93a2e }); }
      else if (pr.kind === 'flamer' || pr.kind === 'flame') {
        const u = pr.life / pr.maxLife; const fa = Math.max(0, 1 - u);
        pg.circle(pr.x, pr.y, pr.radius * 1.2).fill({ color: pr.fromPlayer ? (u > 0.62 ? 0xd93818 : 0xff7420) : 0xff4418, alpha: fa * 0.62 });
        pg.circle(pr.x, pr.y, pr.radius * 0.62).fill({ color: u < 0.28 ? 0xfff4b0 : 0xffcc42, alpha: fa * 0.84 });
      }
      else if (pr.kind === 'arc_pulse') { pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0x5ee0ff, alpha: Math.max(0, 1 - pr.life / pr.maxLife) * 0.65 }); }
      else if (pr.kind === 'mine') { pg.circle(pr.x, pr.y, 24).stroke({ width: 1.2, color: 0xffa838, alpha: 0.35 }); pg.circle(pr.x, pr.y, 9).fill({ color: 0x2c343a }).stroke({ width: 1.5, color: 0xffc84a }); }
      else if (pr.fromPlayer) { pg.moveTo(pr.x - Math.cos(pr.angle) * 12, pr.y - Math.sin(pr.angle) * 12).lineTo(pr.x, pr.y).stroke({ width: 3.4, color: 0xffd268 }); }
      else if (pr.kind === 'shell') { pg.circle(pr.x, pr.y, pr.radius * 1.5).fill({ color: 0xff7626, alpha: 0.42 }); pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0x2b1d14 }).stroke({ width: 2, color: 0xffc450 }); pg.circle(pr.x, pr.y, pr.radius * 0.4).fill({ color: 0xfff8d2 }); }
      else if (pr.kind === 'curved') { pg.circle(pr.x, pr.y, pr.radius * 1.45).fill({ color: 0xff6228, alpha: 0.45 }); pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0xffb83c }).stroke({ width: 1.5, color: 0xfff0aa }); }
      else if (pr.kind === 'shrapnel') { pg.moveTo(pr.x + Math.cos(pr.angle) * 10, pr.y + Math.sin(pr.angle) * 10).lineTo(pr.x + Math.cos(pr.angle + 2.4) * 6, pr.y + Math.sin(pr.angle + 2.4) * 6).lineTo(pr.x + Math.cos(pr.angle - 2.4) * 6, pr.y + Math.sin(pr.angle - 2.4) * 6).closePath().fill({ color: 0xff9238 }).stroke({ width: 1.2, color: 0xfff4be }); }
      else { pg.circle(pr.x, pr.y, pr.radius * 1.4).fill({ color: 0xff3b48, alpha: 0.38 }); pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0xff5240 }); pg.circle(pr.x, pr.y, pr.radius * 0.42).fill({ color: 0xfff4d4 }); }
    }
    for (let i = bombIdx; i < this.bombSprites.length; i++) this.bombSprites[i].visible = false;
    drawFlybyPass(fg, sim, camX, camY, viewW, viewH, zoom);
  }
}
