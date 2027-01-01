import type { GameSimulation } from '../core/simulation';
import type { TerrainLayer } from '../render/terrainLayer';
import { WORLD_CONFIG } from '../data/balance';
import { getRingDef } from '../data/worldZones';
import { findNearestUnclearedPoi } from '../core/poiSystem';
import { getHeroDef } from '../data/heroes';
import { isSameClan } from '../core/encounterTypes';
import { MINING_TIERS } from '../data/miningStation';
import { drawVeilMinimap } from '../ui/veilHud';

export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private timer = 0;

  constructor(size = 96) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d')!;
  }

  update(dt: number, sim: GameSimulation, terrain?: TerrainLayer): void {
    this.timer += dt;
    if (this.timer < 0.16) return;
    this.timer = 0;
    if (sim.veil.active && sim.veil.stage !== 'entering') {
      drawVeilMinimap(this.ctx, this.canvas.width, sim);
      return;
    }

    const ctx = this.ctx;
    const w = this.canvas.width;
    const cx = w * 0.5;
    const cy = w * 0.5;
    const span = 2400;
    const scale = w / span;
    const p = sim.player;

    ctx.clearRect(0, 0, w, w);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#0e3c62';
    ctx.fillRect(0, 0, w, w);

    if (terrain) {
      const cs = WORLD_CONFIG.chunkSize;
      const drawSz = cs * scale + 0.6;
      const half = span * 0.5;
      for (const ch of terrain.cache.values()) {
        const wx = ch.cx * cs;
        const wy = ch.cy * cs;
        if (wx + cs < p.x - half || wx > p.x + half || wy + cs < p.y - half || wy > p.y + half) continue;
        ctx.drawImage(ch.canvas, (wx - p.x) * scale + cx, (wy - p.y) * scale + cy, drawSz, drawSz);
      }
    }

    // Subtle radar ring
    ctx.strokeStyle = 'rgba(244,224,174,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, cx * 0.56, 0, Math.PI * 2); ctx.stroke();

    // POI markers inside minimap + clamped nearest uncleared POI beacon
    const rim = cx - 6;
    const nearest = findNearestUnclearedPoi(sim.pois, p.x, p.y);
    for (const poi of sim.pois.pois) {
      const dx = (poi.x - p.x) * scale;
      const dy = (poi.y - p.y) * scale;
      if (Math.hypot(dx, dy) > rim) continue;
      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = poi.cleared ? '#58ffd2' : poi.active ? '#ff4d4d' : getRingDef(poi.ring).color;
      ctx.strokeStyle = '#08121c';
      ctx.lineWidth = 1;
      const sz = poi.cleared ? 4.4 : 5;
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.strokeRect(-sz * 0.5, -sz * 0.5, sz, sz);
      if (poi.cleared) {
        ctx.strokeStyle = '#58ffd2';
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
      }
      ctx.restore();
    }
    if (nearest) {
      let ndx = (nearest.poi.x - p.x) * scale;
      let ndy = (nearest.poi.y - p.y) * scale;
      const nd = Math.hypot(ndx, ndy);
      if (nd > rim) {
        ndx = (ndx / nd) * (cx - 5);
        ndy = (ndy / nd) * (cx - 5);
        ctx.save();
        ctx.translate(cx + ndx, cy + ndy);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = '#ffe066';
        ctx.strokeStyle = '#1c1204';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
        ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
        ctx.restore();
      }
    }

    // Enemy blips from pool
    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      let dx = (e.x - p.x) * scale;
      let dy = (e.y - p.y) * scale;
      const d = Math.hypot(dx, dy);
      const maxR = cx - 6;
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      if (e.isSupreme) {
        ctx.fillStyle = e.phase2 ? '#ff3c38' : '#ffd84c';
        ctx.strokeStyle = '#fff5cc';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'colossus') {
        ctx.fillStyle = e.phase2 ? '#ff4e32' : '#ff9e38';
        ctx.strokeStyle = '#181006'; ctx.lineWidth = 1.4;
        ctx.fillRect(cx + dx - 5, cy + dy - 5, 10, 10);
        ctx.strokeRect(cx + dx - 5, cy + dy - 5, 10, 10);
        ctx.fillStyle = '#fff5cc';
        ctx.fillRect(cx + dx - 1.5, cy + dy - 1.5, 3, 3);
      } else if (e.kind === 'aa_turret') {
        ctx.fillStyle = '#ffc048'; ctx.strokeStyle = '#181006'; ctx.lineWidth = 1.1;
        ctx.fillRect(cx + dx - 3.2, cy + dy - 3.2, 6.4, 6.4);
        ctx.strokeRect(cx + dx - 3.2, cy + dy - 3.2, 6.4, 6.4);
        ctx.fillStyle = '#2b1a08';
        ctx.fillRect(cx + dx - 1, cy + dy - 1, 2, 2);
      } else if (e.kind === 'leviathan') {
        ctx.fillStyle = e.phase2 ? '#ff5228' : '#e0863a';
        ctx.strokeStyle = '#ffe8a4'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 5.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'wasp_queen') {
        ctx.fillStyle = e.phase2 ? '#9dff5a' : '#4ef5b8';
        ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'hive_carrier') {
        ctx.fillStyle = e.shielded ? '#ffe466' : '#d89020';
        ctx.strokeStyle = e.shielded ? '#68f2ff' : '#fff0b8'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 5.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'bee_queen') {
        ctx.fillStyle = '#d94832';
        ctx.strokeStyle = '#ffe466'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'bee_worker') {
        ctx.fillStyle = '#ffe252';
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 2.2, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === 'starfish') {
        ctx.fillStyle = e.phase2 ? '#ff5c18' : '#e8684c';
        ctx.strokeStyle = '#ffe888'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 5.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'mining_mothership' || e.kind === 'mining_crane') {
        ctx.fillStyle = e.kind === 'mining_mothership' ? '#4ef2ff' : '#ffae42';
        ctx.strokeStyle = '#fff5cc'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, e.kind === 'mining_mothership' ? 5.6 : 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (e.kind === 'mining_drone') {
        ctx.fillStyle = '#5ee8ff'; ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 2.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = e.kind === 'centipede' ? '#7eff42' : e.kind === 'crab' ? '#ff4438' : '#ff9236';
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, e.kind === 'crab' ? 3.8 : 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Mining station hexagon & transport base route pip
    const st = sim.mining.station;
    if (st) {
      let sdx = (st.x - p.x) * scale; let sdy = (st.y - p.y) * scale;
      const sd = Math.hypot(sdx, sdy); const mr = cx - 7;
      if (sd > mr) { sdx = (sdx / sd) * mr; sdy = (sdy / sd) * mr; }
      ctx.save(); ctx.translate(cx + sdx, cy + sdy);
      ctx.fillStyle = MINING_TIERS[st.tier].color; ctx.strokeStyle = st.sameClan ? '#58ffd2' : '#ff5a48'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; ctx[k === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * 5.2, Math.sin(a) * 5.2); }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    if (sim.mining.mission?.kind === 'transport') {
      let bdx = -p.x * scale; let bdy = -p.y * scale;
      const bd = Math.hypot(bdx, bdy); const mr = cx - 6;
      if (bd > mr) { bdx = (bdx / bd) * mr; bdy = (bdy / bd) * mr; }
      ctx.save(); ctx.translate(cx + bdx, cy + bdy);
      ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#1c1204'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }

    // NPC pilot encounter blips (ally / neutral patrol / hostile rival)
    const pSp = getHeroDef(sim.heroId).species;
    for (const n of sim.encounters.pilots) {
      let dx = (n.x - p.x) * scale;
      let dy = (n.y - p.y) * scale;
      const d = Math.hypot(dx, dy);
      const maxR = cx - 6;
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      if (n.stance === 'ally') {
        ctx.fillStyle = '#58ffd2'; ctx.strokeStyle = '#07241e'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (n.stance === 'hostile') {
        ctx.fillStyle = '#ff3848'; ctx.strokeStyle = '#fff0cc'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (!n.dismissed) {
        ctx.rotate(Math.PI * 0.25);
        ctx.fillStyle = isSameClan(pSp, n.species) ? '#58ffd2' : '#ffaa44';
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
        ctx.fillRect(-3.2, -3.2, 6.4, 6.4); ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
      }
      ctx.restore();
    }

    // Player chevron
    ctx.translate(cx, cy);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ff5244';
    ctx.strokeStyle = '#fff3d2';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4.5, -4); ctx.lineTo(-2.5, 0); ctx.lineTo(-4.5, 4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
