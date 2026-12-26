import type { GameSimulation } from '../core/simulation';
import type { TerrainLayer } from '../render/terrainLayer';
import { WORLD_CONFIG } from '../data/balance';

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

    // Enemy blips from pool
    for (const e of sim.enemyPool.items) {
      if (!e.active) continue;
      let dx = (e.x - p.x) * scale;
      let dy = (e.y - p.y) * scale;
      const d = Math.hypot(dx, dy);
      const maxR = cx - 6;
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      if (e.kind === 'aa_turret') {
        ctx.fillStyle = '#ffc048'; ctx.fillRect(cx + dx - 3, cy + dy - 3, 6, 6);
      } else {
        ctx.fillStyle = e.kind === 'centipede' ? '#7eff42' : e.kind === 'crab' ? '#ff4438' : '#ff9236';
        ctx.beginPath(); ctx.arc(cx + dx, cy + dy, e.kind === 'crab' ? 3.8 : 2.6, 0, Math.PI * 2); ctx.fill();
      }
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
