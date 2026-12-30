import { isGroundEnemy } from '../data/enemies';
import { getEnemyClosestPoint } from './enemyHelpers';
import {
  dealSkillDamage, findNearestSkillTarget, SkillContext, spawnSkillProj
} from './skillHelpers';
import { emitRepulsorWave } from './ultimateActions';

export function updateUltimateSystems(dt: number, ctx: SkillContext): void {
  const s = ctx.skills;
  if (s.ultTimer <= 0) return;

  s.ultTimer = Math.max(0, s.ultTimer - dt);
  s.ultTick -= dt;
  const p = ctx.player;
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);
  const dmgM = ctx.stats.dmgMult;

  if (p.hp <= 0) { s.ultTimer = 0; return; }

  switch (s.ultKind) {
    case 'phoenix_ascension':
      if (s.ultTick <= 0) {
        s.ultTick = 0.14;
        ctx.cb.spawnParticle('fire', p.x - cos * 18, p.y - sin * 18, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 14, '#ffae38', 0.36);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
          const pt = getEnemyClosestPoint(e, p.x, p.y);
          if (Math.hypot(pt.x - p.x, pt.y - p.y) < 118) dealSkillDamage(e, 24 * dmgM, pt.x, pt.y, ctx, '#ffba42');
        }
      }
      break;
    case 'flak_storm':
      if (s.ultTick <= 0) {
        s.ultTick = 0.25;
        const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 520, true);
        const bx = tgt ? tgt.px + (Math.random() - 0.5) * 80 : p.x + (Math.random() - 0.5) * 520;
        const by = tgt ? tgt.py + (Math.random() - 0.5) * 80 : p.y + (Math.random() - 0.5) * 420;
        ctx.cb.spawnExplosion(bx, by, 1.15);
        ctx.cb.spawnParticle('arc', p.x, p.y - 200, 0, 0, 3, '#ffe28a', 0.22, 0, bx, by);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated) continue;
          const pt = getEnemyClosestPoint(e, bx, by);
          if (Math.hypot(pt.x - bx, pt.y - by) < 125) dealSkillDamage(e, 82 * dmgM, pt.x, pt.y, ctx, '#ffd478');
        }
      }
      break;
    case 'dreadnought_zeppelin': {
      // Smoothly cruise above & slightly behind player
      const tx = p.x - cos * 90 - sin * 60;
      const ty = p.y - sin * 90 + cos * 60;
      s.ultX += (tx - s.ultX) * Math.min(1, dt * 3.5);
      s.ultY += (ty - s.ultY) * Math.min(1, dt * 3.5);
      if (s.ultTick <= 0) {
        s.ultTick = 0.34;
        const tgt = findNearestSkillTarget(s.ultX, s.ultY, ctx.enemyPool, 840, false);
        const ang = tgt ? Math.atan2(tgt.py - s.ultY, tgt.px - s.ultX) : p.angle;
        spawnSkillProj(ctx, 'heavy', s.ultX, s.ultY, ang, 640, 48 * dmgM, 8.5, 1.4);
        if (Math.random() < 0.45) spawnSkillProj(ctx, 'missile', s.ultX, s.ultY, ang + (Math.random() - 0.5) * 0.5, 480, 40 * dmgM, 6.5, 2.4);
      }
      break;
    }
    case 'meteor_comet':
      if (s.ultTick <= 0) {
        s.ultTick = 0.1;
        spawnSkillProj(ctx, 'flame', p.x - cos * 24, p.y - sin * 24, p.angle + Math.PI, 120, 26 * dmgM, 18, 0.38);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
          const pt = getEnemyClosestPoint(e, p.x, p.y);
          if (Math.hypot(pt.x - p.x, pt.y - p.y) < e.radius + 52) dealSkillDamage(e, 58 * dmgM, pt.x, pt.y, ctx, '#ff9836');
        }
      }
      break;
    case 'repulsor_pulse':
      if (s.ultTick <= 0) {
        s.ultTick = 0.8;
        emitRepulsorWave(ctx);
      }
      break;
    case 'zeus_tempest':
      if (s.ultTick <= 0) {
        s.ultTick = 0.42;
        const targets = ctx.enemyPool.items.filter((e) => e.active && !e.defeated && !isGroundEnemy(e.kind) && Math.hypot(e.x - p.x, e.y - p.y) < 560).slice(0, 3);
        for (const e of targets) {
          const pt = getEnemyClosestPoint(e, p.x, p.y);
          ctx.cb.spawnParticle('arc', pt.x + (Math.random() - 0.5) * 60, pt.y - 280, 0, 0, 4, '#88f6ff', 0.28, 0, pt.x, pt.y);
          dealSkillDamage(e, 76 * dmgM, pt.x, pt.y, ctx, '#88f6ff');
        }
        if (targets.length === 0) {
          const rx = p.x + (Math.random() - 0.5) * 320; const ry = p.y + (Math.random() - 0.5) * 260;
          ctx.cb.spawnParticle('arc', rx, ry - 260, 0, 0, 3.5, '#88f6ff', 0.24, 0, rx, ry);
        }
      }
      break;
    case 'aegis_fortress':
      for (const pr of ctx.projPool.items) {
        if (!pr.active || pr.fromPlayer) continue;
        if (Math.hypot(pr.x - p.x, pr.y - p.y) <= 78) {
          pr.fromPlayer = true;
          pr.angle = Math.atan2(pr.y - p.y, pr.x - p.x);
          pr.speed = 680;
          pr.vx = Math.cos(pr.angle) * pr.speed; pr.vy = Math.sin(pr.angle) * pr.speed;
          pr.damage = Math.max(24, Math.round(36 * dmgM)); pr.life = 0; pr.maxLife = 1.2;
          ctx.cb.spawnParticle('spark', pr.x, pr.y, pr.vx * 0.1, pr.vy * 0.1, 5, '#ffe88a', 0.2);
        }
      }
      break;
    case 'orbital_sunbeam': {
      const tgt = findNearestSkillTarget(s.ultX, s.ultY, ctx.enemyPool, 420, true);
      if (tgt) {
        s.ultX += (tgt.px - s.ultX) * Math.min(1, dt * 4.5);
        s.ultY += (tgt.py - s.ultY) * Math.min(1, dt * 4.5);
      } else {
        s.ultX += (p.x + cos * 200 - s.ultX) * Math.min(1, dt * 2.5);
        s.ultY += (p.y + sin * 200 - s.ultY) * Math.min(1, dt * 2.5);
      }
      if (s.ultTick <= 0) {
        s.ultTick = 0.2;
        ctx.cb.spawnParticle('fire', s.ultX, s.ultY, (Math.random() - 0.5) * 45, (Math.random() - 0.5) * 45, 18, '#fff09c', 0.3);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated) continue;
          const pt = getEnemyClosestPoint(e, s.ultX, s.ultY);
          if (Math.hypot(pt.x - s.ultX, pt.y - s.ultY) < 110) dealSkillDamage(e, 48 * dmgM, pt.x, pt.y, ctx, '#fff09c');
        }
      }
      break;
    }
    case 'phantom_squadron':
      if (s.ultTick <= 0) {
        s.ultTick = 0.2;
        const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 800, false);
        const offsets = [[-36, -68], [-36, 68], [-74, -120], [-74, 120]];
        for (const [fwd, lat] of offsets) {
          const wx = p.x + cos * fwd - sin * lat;
          const wy = p.y + sin * fwd + cos * lat;
          const aim = tgt ? Math.atan2(tgt.py - wy, tgt.px - wx) : p.angle;
          spawnSkillProj(ctx, 'tracer', wx, wy, aim, 780, 16 * dmgM, 4.5, 1.05);
        }
      }
      break;
    case 'dragon_inferno':
      if (s.ultTick <= 0) {
        s.ultTick = 0.08;
        for (let i = -1; i <= 1; i++) {
          spawnSkillProj(ctx, 'flamer', p.x + cos * 32, p.y + sin * 32, p.angle + i * 0.16, Math.max(680, p.speed + 660), 22 * dmgM, 14, 0.85);
        }
      }
      break;
  }

  if (s.ultTimer <= 0) s.ultKind = '';
}
