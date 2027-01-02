import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import type { PooledEnemy } from '../core/simTypes';
import { AIRSHIP_CORNERS, AIRSHIP_FIELD_RADIUS, AIRSHIP_MISSILE_BLAST_R } from '../core/bossAirshipSystem';
import { drawEnemyArcHp } from './arcBars';
import { drawFlamePlume } from './bossAnimFx';

declare const __APP_VERSION__: string;

type AirTexKey =
  | 'airship_p1' | 'airship_p2'
  | 'airship_turret_center' | 'airship_turret_corner' | 'airship_missile';

interface AirshipRig {
  container: Container;
  underFx: Graphics;
  hull: Sprite;
  centerTurret: Sprite;
  cornerTurrets: Sprite[];
  overFx: Graphics;
}

function loadPng(key: AirTexKey, needShadow: boolean, onReady: (tex: Texture, shad: Texture | null) => void): void {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const tex = Texture.from(img);
    if (!needShadow) { onReady(tex, null); return; }
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 64; c.height = img.naturalHeight || 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#081420';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    onReady(tex, Texture.from(c));
  };
  img.src = `assets/bosses/${key}.png?v=${__APP_VERSION__}`;
}

/**
 * Hybrid painted + animated renderer for the Iron Vault Airship Mega Boss:
 * - Phase 1: armored hull + side thruster plumes + glowing magnetic coils + 360° central turret.
 * - Phase 2: stripped hull exposing treasure cargo shimmer + 4 outward-only corner cannons.
 * - Force-field rings, inward suction ripples, molten shrapnel warning, & destructible homing missiles.
 */
export class AirshipBossLayer {
  readonly groundContainer = new Container();
  readonly airContainer = new Container();
  private readonly tex: Partial<Record<AirTexKey, Texture>> = {};
  private readonly shad: Partial<Record<'airship_p1' | 'airship_p2' | 'airship_missile', Texture>> = {};
  private readonly rigs = new Map<number, AirshipRig>();
  private readonly missiles = new Map<number, { sp: Sprite; fx: Graphics; sh: Sprite }>();
  private readonly shadows = new Map<number, Sprite>();
  private readonly fieldG = new Graphics();
  private readonly arcG = new Graphics();

  constructor() {
    this.airContainer.addChild(this.fieldG);
    loadPng('airship_p1', true, (t, s) => { this.tex.airship_p1 = t; if (s) this.shad.airship_p1 = s; });
    loadPng('airship_p2', true, (t, s) => { this.tex.airship_p2 = t; if (s) this.shad.airship_p2 = s; });
    loadPng('airship_turret_center', false, (t) => { this.tex.airship_turret_center = t; });
    loadPng('airship_turret_corner', false, (t) => { this.tex.airship_turret_corner = t; });
    loadPng('airship_missile', true, (t, s) => { this.tex.airship_missile = t; if (s) this.shad.airship_missile = s; });
  }

  private ensureRig(e: PooledEnemy): AirshipRig {
    let rig = this.rigs.get(e.id);
    if (!rig) {
      const container = new Container();
      const underFx = new Graphics();
      const hull = new Sprite(Texture.EMPTY); hull.anchor.set(0.5);
      const centerTurret = new Sprite(Texture.EMPTY); centerTurret.anchor.set(0.4976, 0.5781);
      const cornerTurrets: Sprite[] = [];
      for (let i = 0; i < 4; i++) {
        const sp = new Sprite(Texture.EMPTY);
        sp.anchor.set(0.4969, 0.625);
        cornerTurrets.push(sp);
      }
      const overFx = new Graphics();
      container.addChild(underFx, hull, centerTurret, ...cornerTurrets, overFx);
      this.airContainer.addChild(container);
      rig = { container, underFx, hull, centerTurret, cornerTurrets, overFx };
      this.rigs.set(e.id, rig);
    }
    const hKey: AirTexKey = e.phase2 ? 'airship_p2' : 'airship_p1';
    const hTex = this.tex[hKey];
    if (hTex && rig.hull.texture !== hTex) rig.hull.texture = hTex;
    rig.hull.visible = Boolean(hTex);
    const cTex = this.tex.airship_turret_center;
    if (cTex && rig.centerTurret.texture !== cTex) rig.centerTurret.texture = cTex;
    const kTex = this.tex.airship_turret_corner;
    for (const sp of rig.cornerTurrets) if (kTex && sp.texture !== kTex) sp.texture = kTex;
    return rig;
  }

  render(sim: GameSimulation, shadeAt: (x: number, y: number) => number = () => 1): void {
    const t = sim.time;
    const fg = this.fieldG; const ag = this.arcG;
    fg.clear(); ag.clear();
    if (!ag.parent) this.airContainer.addChild(ag);
    const seenShip = new Set<number>();
    const seenMis = new Set<number>();

    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      if (e.kind === 'vault_airship') {
        seenShip.add(e.id);
        const rig = this.ensureRig(e);
        const bob = Math.sin(e.hoverPhase * 1.45) * 3;
        const rot = e.angle + Math.PI * 0.5;
        const drawH = 320;
        const drawW = e.phase2 ? drawH * 0.4414 : drawH * 0.627;

        // Ground shadow below altitude haze, attenuated inside clouds & cloud shadows
        let sh = this.shadows.get(e.id);
        if (!sh) { sh = new Sprite(Texture.EMPTY); sh.anchor.set(0.5); sh.alpha = 0.30; this.groundContainer.addChild(sh); this.shadows.set(e.id, sh); }
        const sTex = this.shad[e.phase2 ? 'airship_p2' : 'airship_p1'];
        if (sTex && sh.texture !== sTex) sh.texture = sTex;
        const shx = e.x + 86; const shy = e.y + 98 + bob;
        sh.alpha = 0.30 * shadeAt(shx, shy);
        sh.width = drawW * 0.82 * 1.35; sh.height = drawH * 0.82 * 1.35;
        sh.position.set(shx, shy); sh.rotation = rot;

        // Magnetic Force-Field & Shrapnel World Rings (behind hull)
        if (!e.defeated && e.state === 1) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 14);
          fg.circle(e.x, e.y, AIRSHIP_FIELD_RADIUS).fill({ color: 0x3edcff, alpha: 0.05 + pulse * 0.04 })
            .stroke({ width: 2.8, color: 0x72f2ff, alpha: 0.45 + pulse * 0.4 });
          fg.circle(e.x, e.y, AIRSHIP_FIELD_RADIUS * (0.4 + 0.6 * (e.timer / 1.35)))
            .stroke({ width: 2, color: 0xaaf8ff, alpha: 0.6 });
        } else if (!e.defeated && e.state === 2) {
          const wave = (t * 2.2) % 1;
          fg.circle(e.x, e.y, AIRSHIP_FIELD_RADIUS).fill({ color: 0x26c8ff, alpha: 0.09 })
            .stroke({ width: 3.4, color: 0x74f8ff, alpha: 0.85 });
          fg.circle(e.x, e.y, AIRSHIP_FIELD_RADIUS * (1 - wave)).stroke({ width: 2.8, color: 0xc2fbff, alpha: 0.72 * (1 - wave) });
          fg.circle(e.x, e.y, AIRSHIP_FIELD_RADIUS * ((1.5 - wave) % 1)).stroke({ width: 2, color: 0x62e8ff, alpha: 0.55 });
        } else if (!e.defeated && e.state === 3) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 24);
          fg.circle(e.x, e.y, 173 + pulse * 24).fill({ color: 0xff8228, alpha: 0.14 + pulse * 0.1 })
            .stroke({ width: 3.8, color: 0xffcc62, alpha: 0.88 });
        }

        rig.container.scale.set(1.35);
        rig.container.position.set(e.x, e.y + bob);
        rig.container.rotation = rot;
        rig.hull.width = drawW; rig.hull.height = drawH;
        rig.hull.tint = e.flash > 0.1 ? 0xffe4b8 : 0xffffff;

        // Animated thruster plumes from side engine nacelles
        const uf = rig.underFx; const of = rig.overFx; uf.clear(); of.clear();
        const flameLen = e.phase2 ? 42 + Math.sin(t * 48) * 9 : 28 + Math.sin(t * 36) * 6;
        const nacX = e.phase2 ? 56 : 74; const nacY = e.phase2 ? 64 : 78;
        drawFlamePlume(uf, -nacX, nacY, flameLen, e.phase2 ? 12 : 9, t, e.phase2);
        drawFlamePlume(uf, nacX, nacY, flameLen, e.phase2 ? 12 : 9, t + 0.7, e.phase2);

        // Phase 1 central 360° turret vs Phase 2 four outward-only corner cannons
        if (!e.phase2) {
          rig.centerTurret.visible = Boolean(this.tex.airship_turret_center);
          const rec = e.recoil * 7;
          const localTurret = e.turretAngle - e.angle;
          rig.centerTurret.position.set(Math.sin(localTurret) * -rec, -6 - Math.cos(localTurret) * -rec);
          rig.centerTurret.rotation = localTurret;
          rig.centerTurret.width = 88; rig.centerTurret.height = 102.9;
          rig.centerTurret.tint = e.flash > 0.1 ? 0xffe4b8 : 0xffffff;
          for (const sp of rig.cornerTurrets) sp.visible = false;
          // Subtle cyan pulse over flank magnetic coils
          const cp = 0.25 + 0.2 * Math.sin(t * 6);
          of.ellipse(-52, -20, 14, 34).fill({ color: 0x62f2ff, alpha: e.state === 2 ? cp + 0.22 : cp * 0.45 });
          of.ellipse(52, -20, 14, 34).fill({ color: 0x62f2ff, alpha: e.state === 2 ? cp + 0.22 : cp * 0.45 });
        } else {
          rig.centerTurret.visible = false;
          // Treasure glow shimmer peeking through exposed cargo ribs
          const shimmer = 0.14 + 0.1 * Math.sin(t * 5);
          of.circle(-18, -18, 16).fill({ color: 0x68f0ff, alpha: shimmer });
          of.circle(16, 46, 15).fill({ color: 0xffd858, alpha: shimmer });
          for (let i = 0; i < 4; i++) {
            const c = AIRSHIP_CORNERS[i];
            const sp = rig.cornerTurrets[i];
            sp.visible = Boolean(this.tex.airship_turret_corner);
            sp.position.set(c.side, -c.fwd);
            sp.rotation = e.cornerAngles[i] - e.angle;
            sp.width = 36; sp.height = 48;
            sp.tint = e.flash > 0.1 ? 0xffe4b8 : 0xffffff;
          }
        }
        if (!e.defeated) drawEnemyArcHp(ag, e.x, e.y + bob, 154, e.hp / e.maxHp);
      } else if (e.kind === 'airship_missile') {
        seenMis.add(e.id);
        let entry = this.missiles.get(e.id);
        if (!entry) {
          const sh = new Sprite(Texture.EMPTY); sh.anchor.set(0.5); sh.alpha = 0.30;
          const fx = new Graphics();
          const sp = new Sprite(Texture.EMPTY); sp.anchor.set(0.5);
          this.groundContainer.addChild(sh);
          this.airContainer.addChild(fx, sp);
          entry = { sp, fx, sh };
          this.missiles.set(e.id, entry);
        }
        const mt = this.tex.airship_missile; const ms = this.shad.airship_missile;
        if (mt && entry.sp.texture !== mt) entry.sp.texture = mt;
        if (ms && entry.sh.texture !== ms) entry.sh.texture = ms;
        entry.sp.width = 28; entry.sp.height = 52.7;
        entry.sp.position.set(e.x, e.y); entry.sp.rotation = e.angle + Math.PI * 0.5;
        entry.sp.tint = e.flash > 0.1 ? 0xffffff : 0xffe8c8;
        const msx = e.x + 50; const msy = e.y + 58;
        entry.sh.alpha = 0.30 * shadeAt(msx, msy);
        entry.sh.width = 24; entry.sh.height = 44;
        entry.sh.position.set(msx, msy); entry.sh.rotation = e.angle + Math.PI * 0.5;
        entry.fx.clear();
        const fl = 18 + Math.sin(t * 52 + e.id) * 5;
        const bx = e.x - Math.cos(e.angle) * 24; const by = e.y - Math.sin(e.angle) * 24;
        const px = -Math.sin(e.angle) * 6; const py = Math.cos(e.angle) * 6;
        entry.fx.poly([bx + px, by + py, bx - Math.cos(e.angle) * fl, by - Math.sin(e.angle) * fl, bx - px, by - py], true).fill({ color: 0xff7c24, alpha: 0.85 });
        entry.fx.poly([bx + px * 0.5, by + py * 0.5, bx - Math.cos(e.angle) * fl * 0.55, by - Math.sin(e.angle) * fl * 0.55, bx - px * 0.5, by - py * 0.5], true).fill({ color: 0xfff0a8, alpha: 0.92 });
        entry.fx.circle(e.x, e.y, AIRSHIP_MISSILE_BLAST_R).stroke({ width: 1.4, color: 0xff6238, alpha: 0.22 + 0.1 * Math.sin(t * 10 + e.id) });
        drawEnemyArcHp(ag, e.x, e.y, 26, e.hp / e.maxHp);
      }
    }

    for (const [id, rig] of this.rigs) {
      if (!seenShip.has(id)) { rig.container.parent?.removeChild(rig.container); rig.container.destroy({ children: true }); this.rigs.delete(id); }
    }
    for (const [id, sh] of this.shadows) {
      if (!seenShip.has(id)) { sh.parent?.removeChild(sh); sh.destroy(); this.shadows.delete(id); }
    }
    for (const [id, m] of this.missiles) {
      if (!seenMis.has(id)) {
        m.sp.parent?.removeChild(m.sp); m.sp.destroy();
        m.fx.parent?.removeChild(m.fx); m.fx.destroy();
        m.sh.parent?.removeChild(m.sh); m.sh.destroy();
        this.missiles.delete(id);
      }
    }
  }
}
