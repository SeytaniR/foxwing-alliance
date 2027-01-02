import { Container, Graphics, Text } from 'pixi.js';
import type { GameSimulation } from '../core/simulation';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { t } from '../i18n';

const BOSS_LABEL_Y_OFFSET: Record<string, number> = {
  centipede: 78, colossus: 178, crab: 108, leviathan: 152, hive_carrier: 146,
  bee_queen: 112, wasp_queen: 106, starfish: 124, mining_crane: 118, mining_mothership: 140, vault_airship: 184
};

/**
 * Pooled VFX particles, ultra-discrete floating numbers (Rule 6),
 * and compact on-model Boss / Mega-Boss name & HP labels.
 */
export class FxLayer {
  readonly container = new Container();
  private readonly g = new Graphics();
  private readonly textPool: Text[] = [];
  private readonly bossLabels: Text[] = [];

  constructor() {
    this.container.addChild(this.g);
    for (let i = 0; i < 20; i++) {
      const tx = new Text({
        text: '',
        style: { fontFamily: 'sans-serif', fontSize: 10, fontWeight: '700', fill: '#fff4d2', stroke: { color: '#0b1016', width: 2.5 } }
      });
      tx.anchor.set(0.5); tx.visible = false;
      this.textPool.push(tx); this.container.addChild(tx);
    }
    for (let i = 0; i < 4; i++) {
      const bl = new Text({
        text: '',
        style: { fontFamily: 'sans-serif', fontSize: 10.5, fontWeight: '700', fill: '#ffeeb8', stroke: { color: '#081018', width: 2.8 } }
      });
      bl.anchor.set(0.5); bl.alpha = 0.9; bl.visible = false;
      this.bossLabels.push(bl); this.container.addChild(bl);
    }
  }

  render(sim: GameSimulation): void {
    const g = this.g;
    g.clear();
    for (const pt of sim.particlePool.items) {
      if (!pt.active) continue;
      const frac = pt.life / pt.maxLife;
      const inv = 1 - frac;
      if (pt.kind === 'ring') {
        const r = pt.size + (pt.r1 - pt.size) * (1 - inv * inv);
        g.circle(pt.x, pt.y, r).stroke({ width: 2 + inv * 3, color: pt.color, alpha: inv * 0.78 });
      } else if (pt.kind === 'arc') {
        g.moveTo(pt.x, pt.y).lineTo((pt.x + pt.x2) * 0.5 + (Math.random() - 0.5) * 18, (pt.y + pt.y2) * 0.5 + (Math.random() - 0.5) * 18).lineTo(pt.x2, pt.y2)
          .stroke({ width: 2.5 * inv + 0.8, color: pt.color, alpha: inv });
      } else if (pt.kind === 'fire') {
        g.circle(pt.x, pt.y, pt.size * (0.45 + inv * 0.7)).fill({ color: frac < 0.35 ? 0xfff0a8 : 0xf47a28, alpha: inv * 0.85 });
      } else if (pt.kind === 'smoke') {
        g.circle(pt.x, pt.y, pt.size).fill({ color: 0x383838, alpha: inv * 0.28 });
      } else {
        g.circle(pt.x, pt.y, pt.size * inv + 0.6).fill({ color: pt.color, alpha: inv });
      }
    }

    // Subtle discrete floating text (Rule 6)
    for (let i = 0; i < this.textPool.length; i++) {
      const txt = this.textPool[i];
      const f = sim.floats[i];
      if (!f) { txt.visible = false; continue; }
      const inv = 1 - f.life / f.maxLife;
      txt.visible = true; txt.text = f.text; txt.style.fill = f.color;
      txt.alpha = Math.min(0.76, inv * 1.15); txt.position.set(f.x, f.y);
    }

    // Compact on-model Boss & Mega-Boss name + HP labels (replaces center-screen HUD banner)
    let bi = 0;
    for (const e of sim.enemyPool.items) {
      if (bi >= this.bossLabels.length) break;
      if (!e.active || e.defeated || !ENEMY_ARCHETYPES[e.kind].isBoss) continue;
      const bl = this.bossLabels[bi++];
      const name = e.isSupreme ? t('world.boss_name') : t(`enemy.${e.kind}`);
      const suffix = e.kind === 'colossus'
        ? `${e.pips}/${e.maxPips}`
        : (e.shielded ? t('boss.armored_block') : `${Math.ceil(e.hp)}/${Math.ceil(e.maxHp)}`);
      const lx = e.kind === 'centipede' ? e.segments[0].x : e.x;
      const lyBase = e.kind === 'centipede' ? e.segments[0].y : e.y;
      const yOff = e.kind === 'crab' && e.isSupreme ? 138 : (BOSS_LABEL_Y_OFFSET[e.kind] ?? 108);
      bl.visible = true;
      bl.text = `${name} · ${suffix}`;
      bl.style.fill = e.isSupreme || e.kind === 'vault_airship' || e.kind === 'mining_mothership' || e.kind === 'mining_crane'
        ? '#ffd966'
        : (e.shielded ? '#72f2ff' : '#ffe8c2');
      bl.position.set(lx, lyBase + yOff);
    }
    for (let i = bi; i < this.bossLabels.length; i++) this.bossLabels[i].visible = false;
  }
}
