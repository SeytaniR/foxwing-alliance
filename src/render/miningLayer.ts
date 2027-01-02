import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { SpriteBank } from './spriteBaker';
import {
  CRANE_PIVOT_FRAC, CRANE_TIP_OFFSET, MINING_TIERS, MISSION_AREA_RADIUS,
  STATION_DRILL_OFFSET, STATION_H, STATION_RUNWAY_X, STATION_W
} from '../data/miningStation';
import { CLAN_META } from '../core/encounterTypes';
import { drawEnemyArcHp, drawSegmentedPips } from './arcBars';

declare const __APP_VERSION__: string;

type MiningTexKey = 'station_platform' | 'mothership' | 'crane_boom' | 'drill_core' | 'wrecking_ball' | 'scout_drone';

function loadPng(url: string, needShadow: boolean, cb: (tex: Texture, sh: Texture | null) => void): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const tex = Texture.from(img);
    if (!needShadow) { cb(tex, null); return; }
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 128; c.height = img.naturalHeight || 128;
    const ctx = c.getContext('2d');
    if (ctx) { ctx.drawImage(img, 0, 0); ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#071018'; ctx.fillRect(0, 0, c.width, c.height); }
    cb(tex, Texture.from(c));
  };
  img.src = url;
}

/**
 * Renders the Giant Mining Station platform, spinning drill core, parked/launching modular fighters,
 * corner AA turrets (ABOVE platform deck!), crane + chain + wrecking ball, mothership, scout drones,
 * perimeter ring, and discrete route indicator chevron around the player.
 */
export class MiningLayer {
  readonly shadowContainer = new Container();
  readonly platformContainer = new Container();
  readonly airContainer = new Container();

  private readonly shadowG = new Graphics();
  private readonly platG = new Graphics();
  private readonly platSprite = new Sprite(Texture.EMPTY);
  private readonly drillSprite = new Sprite(Texture.EMPTY);
  private readonly platOverG = new Graphics();
  private readonly airFxG = new Graphics();
  private readonly airOverG = new Graphics();

  private readonly tex: Partial<Record<MiningTexKey, Texture>> = {};
  private readonly shad: Partial<Record<'mothership' | 'scout_drone', Texture>> = {};
  private readonly bakedFighters = new Map<string, Texture>();
  private readonly parkedSprites = new Map<number, Sprite>();
  private readonly aaBaseSprites = new Map<number, Sprite>();
  private readonly aaTurretSprites = new Map<number, Sprite>();
  private readonly airSprites = new Map<number, Sprite>();
  private readonly airShadows = new Map<number, Sprite>();
  private readonly ballSprites = new Map<number, Sprite>();

  constructor(private readonly sprites: SpriteBank) {
    this.platSprite.anchor.set(0.5); this.platSprite.visible = false;
    this.drillSprite.anchor.set(0.5); this.drillSprite.visible = false;
    this.shadowContainer.addChild(this.shadowG);
    this.platformContainer.addChild(this.platG, this.platSprite, this.drillSprite, this.platOverG);
    this.airContainer.addChild(this.airFxG, this.airOverG);

    const v = `?v=${__APP_VERSION__}`;
    loadPng(`assets/mining/station_platform.png${v}`, false, (t) => { this.tex.station_platform = t; this.platSprite.texture = t; });
    loadPng(`assets/mining/drill_core.png${v}`, false, (t) => { this.tex.drill_core = t; this.drillSprite.texture = t; });
    loadPng(`assets/mining/crane_boom.png${v}`, false, (t) => { this.tex.crane_boom = t; });
    loadPng(`assets/mining/wrecking_ball.png${v}`, false, (t) => { this.tex.wrecking_ball = t; });
    loadPng(`assets/mining/mothership.png${v}`, true, (t, s) => { this.tex.mothership = t; if (s) this.shad.mothership = s; });
    loadPng(`assets/mining/scout_drone.png${v}`, true, (t, s) => { this.tex.scout_drone = t; if (s) this.shad.scout_drone = s; });
  }

  private getBakedFighter(heroId: string, build: Parameters<SpriteBank['bakeAircraft']>[0]): Texture | null {
    const existing = this.bakedFighters.get(heroId);
    if (existing) return existing;
    if (this.sprites.loadedCount <= 0) return null;
    const tx = Texture.from(this.sprites.bakeAircraft(build).canvas);
    this.bakedFighters.set(heroId, tx);
    return tx;
  }

  private cleanMap(map: Map<number, Sprite>, seen: Set<number>): void {
    for (const [id, sp] of map) if (!seen.has(id)) { sp.parent?.removeChild(sp); sp.destroy(); map.delete(id); }
  }

  render(sim: GameSimulation, shadeAt: (x: number, y: number) => number = () => 1): void {
    const p = sim.player;
    const t = sim.time;
    const sg = this.shadowG; const pg = this.platG; const pog = this.platOverG;
    const af = this.airFxG; const ao = this.airOverG;
    sg.clear(); pg.clear(); pog.clear(); af.clear(); ao.clear();

    const st = sim.mining.station;
    const seenParked = new Set<number>();
    const seenAa = new Set<number>();

    // 1. Mining Station Platform & static props
    if (st && Math.hypot(p.x - st.x, p.y - st.y) < 2600) {
      const def = MINING_TIERS[st.tier];
      const fCol = st.sameClan ? 0x58ffd2 : CLAN_META[st.clan].hex;
      const inDock = Math.hypot(p.x - st.x, p.y - st.y) < st.dockRadius;

      // Soft shadow beneath floating platform
      sg.roundRect(st.x - STATION_W * 0.46 + 18, st.y - STATION_H * 0.46 + 24, STATION_W * 0.92, STATION_H * 0.92, 42)
        .fill({ color: 0x050e18, alpha: 0.36 });

      if (this.tex.station_platform) {
        this.platSprite.visible = true;
        this.platSprite.position.set(st.x, st.y);
        this.platSprite.width = STATION_W; this.platSprite.height = STATION_H;
        this.platSprite.tint = st.state === 'looted' ? 0x8e969e : 0xffffff;
      }
      if (this.tex.drill_core) {
        this.drillSprite.visible = true;
        this.drillSprite.position.set(st.x + STATION_DRILL_OFFSET[0], st.y + STATION_DRILL_OFFSET[1]);
        this.drillSprite.rotation = st.drillAngle;
        this.drillSprite.width = 114; this.drillSprite.height = 114;
        this.drillSprite.tint = st.state === 'looted' ? 0x707880 : def.hex;
      }

      // Tier glow over refinery silo bay & blinking runway approach lights
      pog.circle(st.x + STATION_W * 0.41, st.y, 44).fill({ color: def.hex, alpha: st.state === 'looted' ? 0.04 : 0.14 + Math.sin(t * 3.5) * 0.05 });
      for (let i = 0; i < 6; i++) {
        const yOff = -124 + i * 50;
        const blink = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4.2 - i * 0.7));
        pog.circle(st.x + STATION_RUNWAY_X - 24, st.y + yOff, 3.1).fill({ color: def.hex, alpha: blink });
        pog.circle(st.x + STATION_RUNWAY_X + 24, st.y + yOff, 3.1).fill({ color: def.hex, alpha: blink });
      }
      // Docking ring when idle
      if (st.state === 'idle') {
        const ra = inDock ? 0.68 + Math.sin(t * 4.5) * 0.16 : 0.34;
        pg.circle(st.x, st.y, st.dockRadius).fill({ color: inDock ? 0xffdf72 : fCol, alpha: inDock ? 0.05 : 0.02 });
        pg.circle(st.x, st.y, st.dockRadius).stroke({ width: inDock ? 3 : 2, color: inDock ? 0xffdf72 : fCol, alpha: ra });
      }
      // Parked & launching fighters on runway/pads
      for (const f of st.parkedFighters) {
        if (f.launched) continue;
        seenParked.add(f.id);
        let sp = this.parkedSprites.get(f.id);
        if (!sp) { sp = new Sprite(); sp.anchor.set(0.5); this.platformContainer.addChild(sp); this.parkedSprites.set(f.id, sp); }
        const tx = this.getBakedFighter(f.heroId, f.build);
        if (tx) sp.texture = tx;
        const sc = f.takeoffT > 0 ? 0.35 + f.takeoffT * 0.18 : 0.34;
        sp.position.set(f.x, f.y); sp.rotation = 0; sp.scale.set(sc);
        if (f.takeoffT > 0) {
          pog.ellipse(f.x, f.y + 34, 7, 16 + Math.sin(t * 36) * 5).fill({ color: 0xffaa38, alpha: 0.85 });
        }
      }
    } else {
      this.platSprite.visible = false;
      this.drillSprite.visible = false;
    }

    // 2. Mission area dashed tactical perimeter ring during sweep/raid
    const m = sim.mining.mission;
    if (m && (m.kind === 'sweep' || m.kind === 'raid')) {
      const r = m.areaRadius || MISSION_AREA_RADIUS;
      const dist = Math.hypot(p.x - m.stationX, p.y - m.stationY);
      const col = dist > r * 0.86 ? 0xff5a48 : 0xffcc58;
      const segs = 48;
      for (let i = 0; i < segs; i += 2) {
        const a0 = (i / segs) * Math.PI * 2 + t * 0.04;
        const a1 = ((i + 1) / segs) * Math.PI * 2 + t * 0.04;
        pg.moveTo(m.stationX + Math.cos(a0) * r, m.stationY + Math.sin(a0) * r)
          .lineTo(m.stationX + Math.cos(a1) * r, m.stationY + Math.sin(a1) * r)
          .stroke({ width: dist > r * 0.86 ? 4 : 2.5, color: col, alpha: 0.58 });
      }
    }

    // 3. Mining enemies: platform corner AA turrets, Crane + Ball, Mothership, Scout Drones
    const seenAir = new Set<number>(); const seenBall = new Set<number>();
    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      if (e.kind === 'aa_turret' && e.poiId.startsWith('mining_raid:')) {
        seenAa.add(e.id);
        let bsp = this.aaBaseSprites.get(e.id);
        if (!bsp) { bsp = new Sprite(); bsp.anchor.set(0.5); this.platformContainer.addChild(bsp); this.aaBaseSprites.set(e.id, bsp); }
        if (this.sprites.isReady('aa_base')) bsp.texture = Texture.from(this.sprites.images.aa_base);
        bsp.position.set(e.x, e.y); bsp.width = 48; bsp.height = 48; bsp.tint = e.flash > 0.1 ? 0xfff0b8 : 0xdce6ee;
        let tsp = this.aaTurretSprites.get(e.id);
        if (!tsp) { tsp = new Sprite(); tsp.anchor.set(0.5); this.platformContainer.addChild(tsp); this.aaTurretSprites.set(e.id, tsp); }
        if (this.sprites.isReady('aa_turret')) tsp.texture = Texture.from(this.sprites.images.aa_turret);
        const rec = e.recoil * 5;
        tsp.position.set(e.x - Math.cos(e.turretAngle) * rec, e.y - Math.sin(e.turretAngle) * rec);
        tsp.rotation = e.turretAngle + Math.PI * 0.5; tsp.width = 46; tsp.height = 46;
        if (e.aimTimer > 0) pog.circle(e.lockX, e.lockY, 18 + e.aimTimer * 16).stroke({ width: 2, color: 0xff5a42, alpha: 0.75 });
        drawSegmentedPips(pog, e.x, e.y + 34, e.pips, e.maxPips);
      } else if (e.kind === 'mining_crane') {
        seenAir.add(e.id); seenBall.add(e.id);
        const tipX = e.x + Math.cos(e.angle) * CRANE_TIP_OFFSET * 1.35;
        const tipY = e.y + Math.sin(e.angle) * CRANE_TIP_OFFSET * 1.35;
        // Articulated heavy chain linking boom tip to spinning wrecking ball
        const distB = Math.hypot(e.hookX - tipX, e.hookY - tipY) || 1;
        const links = Math.max(4, Math.round(distB / 16));
        af.moveTo(tipX, tipY).lineTo(e.hookX, e.hookY).stroke({ width: 5.5, color: 0x263038, alpha: 0.9 });
        for (let k = 1; k < links; k++) {
          const u = k / links;
          af.circle(tipX + (e.hookX - tipX) * u, tipY + (e.hookY - tipY) * u, 3.6).fill({ color: e.state === 2 ? 0xffae42 : 0x9aa6b2, alpha: 0.9 });
        }
        if (e.state === 1) ao.circle(e.x, e.y, e.phase).stroke({ width: 3, color: 0xff7a28, alpha: 0.5 + Math.sin(t * 20) * 0.3 });
        if (e.state === 2) af.circle(e.hookX, e.hookY, 62).fill({ color: 0xff7a28, alpha: 0.22 });
        let sp = this.airSprites.get(e.id);
        if (!sp) { sp = new Sprite(); this.airContainer.addChildAt(sp, 1); this.airSprites.set(e.id, sp); }
        if (this.tex.crane_boom) sp.texture = this.tex.crane_boom;
        sp.anchor.set(CRANE_PIVOT_FRAC.x, CRANE_PIVOT_FRAC.y);
        sp.position.set(e.x, e.y); sp.rotation = e.angle; sp.width = 292; sp.height = 148;
        sp.tint = e.flash > 0.1 ? 0xffe4b8 : 0xffffff;
        let bsp = this.ballSprites.get(e.id);
        if (!bsp) { bsp = new Sprite(); bsp.anchor.set(0.5); this.airContainer.addChild(bsp); this.ballSprites.set(e.id, bsp); }
        if (this.tex.wrecking_ball) bsp.texture = this.tex.wrecking_ball;
        bsp.position.set(e.hookX, e.hookY); bsp.rotation = e.hookAngle; bsp.width = 108; bsp.height = 108;
        if (!e.defeated) drawEnemyArcHp(ao, e.x, e.y, 97, e.hp / e.maxHp);
      } else if (e.kind === 'mining_mothership' || e.kind === 'mining_drone') {
        seenAir.add(e.id);
        const isMs = e.kind === 'mining_mothership';
        const w = isMs ? 386 : 64; const h = isMs ? 177 : 52;
        const shKey = isMs ? 'mothership' : 'scout_drone';
        let sh = this.airShadows.get(e.id);
        if (!sh) { sh = new Sprite(); sh.anchor.set(0.5); sh.alpha = 0.28; this.shadowContainer.addChild(sh); this.airShadows.set(e.id, sh); }
        if (this.shad[shKey]) sh.texture = this.shad[shKey]!;
        const shx = e.x + (isMs ? 78 : 60); const shy = e.y + (isMs ? 90 : 70);
        sh.alpha = 0.28 * shadeAt(shx, shy);
        sh.position.set(shx, shy); sh.rotation = e.angle; sh.width = w * 0.80; sh.height = h * 0.80;
        if (isMs) {
          const ca = Math.cos(e.angle); const sa = Math.sin(e.angle);
          for (const oy of [-51, -19, 19, 51]) {
            const fl = Math.sin(t * 32 + oy) * 5.4;
            const nx = e.x - ca * 186 - sa * oy; const ny = e.y - sa * 186 + ca * oy;
            af.circle(nx - ca * 16, ny - sa * 16, 13.5 + fl * 0.5).fill({ color: e.phase2 ? 0xff4e22 : 0xff9a28, alpha: 0.78 });
            af.circle(nx - ca * 3, ny - sa * 3, 8.4).fill({ color: 0xffe888, alpha: 0.92 });
          }
          if (e.beamTimer > 0) {
            const bx = e.x + Math.cos(e.beamAngle) * 560; const by = e.y + Math.sin(e.beamAngle) * 560;
            ao.moveTo(e.x, e.y).lineTo(bx, by).stroke({ width: 22, color: 0x4ef2ff, alpha: 0.35 });
            ao.moveTo(e.x, e.y).lineTo(bx, by).stroke({ width: 7.5, color: 0xe6ffff, alpha: 0.92 });
          }
        }
        let sp = this.airSprites.get(e.id);
        if (!sp) { sp = new Sprite(); sp.anchor.set(0.5); this.airContainer.addChild(sp); this.airSprites.set(e.id, sp); }
        if (this.tex[shKey]) sp.texture = this.tex[shKey]!;
        sp.position.set(e.x, e.y); sp.rotation = e.angle; sp.width = w; sp.height = h;
        sp.tint = e.flash > 0.1 ? 0xffe4b8 : (isMs && e.phase2 ? 0xffd0b8 : 0xffffff);
        if (!e.defeated && (isMs || e.hp < e.maxHp)) drawEnemyArcHp(ao, e.x, e.y, isMs ? 119 : 28, e.hp / e.maxHp);
      }
    }

    // 4. Discrete route indicator chevron around the player aircraft
    if (m && p.hp > 0) {
      const tx = m.kind === 'transport' ? 0 : m.stationX;
      const ty = m.kind === 'transport' ? 0 : m.stationY;
      const dist = Math.hypot(tx - p.x, ty - p.y);
      if (m.kind === 'transport' ? dist > 420 : dist > 900) {
        const a = Math.atan2(ty - p.y, tx - p.x);
        const rx = p.x + Math.cos(a) * 92; const ry = p.y + Math.sin(a) * 92;
        const col = m.kind === 'transport' ? 0xffdf66 : 0xff7848;
        ao.moveTo(rx + Math.cos(a) * 14, ry + Math.sin(a) * 14)
          .lineTo(rx + Math.cos(a + 2.45) * 11, ry + Math.sin(a + 2.45) * 11)
          .lineTo(rx + Math.cos(a - 2.45) * 11, ry + Math.sin(a - 2.45) * 11)
          .closePath().fill({ color: col, alpha: 0.88 }).stroke({ width: 1.5, color: 0x0b1218, alpha: 0.8 });
      }
    }

    this.cleanMap(this.parkedSprites, seenParked);
    this.cleanMap(this.aaBaseSprites, seenAa);
    this.cleanMap(this.aaTurretSprites, seenAa);
    this.cleanMap(this.airSprites, seenAir);
    this.cleanMap(this.airShadows, seenAir);
    this.cleanMap(this.ballSprites, seenBall);
  }
}
