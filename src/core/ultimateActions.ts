import { COMBAT_BALANCE } from '../data/balance';
import { getUltimateDef } from '../data/ultimates';
import { isGroundEnemy } from '../data/enemies';
import { t } from '../i18n';
import { getEnemyClosestPoint } from './enemyHelpers';
import {
  clearEnemyBulletsInRadius, dealSkillDamage, dropBombAt,
  findNearestSkillTarget, SkillContext, spawnSkillProj
} from './skillHelpers';

export function emitRepulsorWave(ctx: SkillContext): void {
  const p = ctx.player;
  const dmgM = ctx.stats.dmgMult;
  clearEnemyBulletsInRadius(ctx, p.x, p.y, 330);
  ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 22, '#ffe89c', 0.48, 330);
  ctx.cb.emitEvent({ type: 'shake', mag: 7.5, dur: 0.28 });
  for (const e of ctx.enemyPool.items) {
    if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
    const pt = getEnemyClosestPoint(e, p.x, p.y);
    if (Math.hypot(pt.x - p.x, pt.y - p.y) < 310) {
      dealSkillDamage(e, 75 * dmgM, pt.x, pt.y, ctx, '#ffe28a');
      if (e.active && e.kind !== 'centipede') {
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        e.x += Math.cos(ang) * 110; e.y += Math.sin(ang) * 110;
      }
    }
  }
}

export function activateUltimate(ultimateId: string | undefined, ctx: SkillContext): void {
  const p = ctx.player;
  const s = ctx.skills;
  if (p.hp <= 0) return;
  const def = getUltimateDef(ultimateId);
  const dmgM = ctx.stats.dmgMult;
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);

  p.special = 0;
  p.specialActive = COMBAT_BALANCE.specialDuration;
  s.ultKind = def.id;
  s.ultTimer = 0;
  s.ultMaxTimer = 1;
  s.ultTick = 0;

  ctx.cb.spawnFloat(p.x, p.y - 40, t(def.nameKey), '#ffe066');
  ctx.cb.emitEvent({ type: 'special' });
  ctx.cb.emitEvent({ type: 'shake', mag: 8.5, dur: 0.36 });

  const startTimed = (dur: number, tick = 0) => {
    s.ultTimer = dur; s.ultMaxTimer = dur; s.ultTick = tick;
  };

  switch (def.id) {
    case 'bomber_armada':
      for (let i = 0; i < 10; i++) {
        const spread = (i - 4.5) * 34;
        const dist = 80 + (i % 3) * 85;
        const bx = p.x + cos * dist - sin * spread;
        const by = p.y + sin * dist + cos * spread;
        const aa = ctx.enemyPool.items.find((e) => e.active && isGroundEnemy(e.kind) && Math.hypot(e.x - bx, e.y - by) < 240);
        dropBombAt(ctx, aa ? aa.x : bx, aa ? aa.y : by, aa ? aa.id : 0);
      }
      ctx.cb.emitEvent({ type: 'bomb_drop' });
      break;
    case 'atomic_nova':
      clearEnemyBulletsInRadius(ctx, p.x, p.y, 480);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 24, '#fff29c', 0.72, 400);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 14, '#ff7828', 0.56, 300);
      ctx.cb.spawnExplosion(p.x, p.y, 2.2);
      ctx.cb.addLensFlash(0.65);
      for (const e of ctx.enemyPool.items) {
        if (!e.active || e.defeated) continue;
        const pt = getEnemyClosestPoint(e, p.x, p.y);
        if (Math.hypot(pt.x - p.x, pt.y - p.y) < 380) dealSkillDamage(e, 210 * dmgM, pt.x, pt.y, ctx, '#ffe066');
      }
      break;
    case 'phoenix_ascension':
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.5));
      p.poisonTimer = 0; p.invuln = Math.max(p.invuln, 5.0);
      startTimed(5.0, 0.08);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 22, '#ffae38', 0.55, 160);
      break;
    case 'flak_storm':
      startTimed(3.0, 0.05);
      break;
    case 'dreadnought_zeppelin':
      startTimed(7.0, 0.1);
      s.ultX = p.x - cos * 90; s.ultY = p.y - sin * 90;
      ctx.cb.spawnParticle('ring', s.ultX, s.ultY, 0, 0, 30, '#8cf0a8', 0.5, 120);
      break;
    case 'meteor_comet':
      p.invuln = Math.max(p.invuln, 3.5);
      startTimed(3.5, 0.06);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ff7828', 0.45, 110);
      break;
    case 'repulsor_pulse':
      emitRepulsorWave(ctx);
      startTimed(2.4, 0.8);
      break;
    case 'zeus_tempest':
      startTimed(5.0, 0.08);
      break;
    case 'battleship_barrage':
      for (let i = 0; i < 6; i++) {
        const a = p.angle + (i - 2.5) * 0.25;
        const d = 150 + (i % 2) * 120;
        const e = ctx.enemyPool.items.find((it) => it.active && !it.defeated && Math.hypot(it.x - p.x, it.y - p.y) < 560 && it.id % 6 === i);
        const bx = e ? e.x : p.x + Math.cos(a) * d;
        const by = e ? e.y : p.y + Math.sin(a) * d;
        s.zones.push({ kind: 'beacon', x: bx, y: by, vx: 0, vy: 0, radius: 185, life: 0, maxLife: 0.9 + i * 0.18, tick: 0.22, damage: 125 * dmgM, triggered: false });
      }
      break;
    case 'aegis_fortress':
      p.poisonTimer = 0; p.invuln = Math.max(p.invuln, 6.0);
      startTimed(6.0, 0);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#ffe47a', 0.5, 120);
      break;
    case 'hellfire_carpet':
      for (let i = 0; i < 4; i++) {
        const a = p.angle + (i - 1.5) * 0.45;
        const bx = p.x + Math.cos(a) * 170;
        const by = p.y + Math.sin(a) * 170;
        s.zones.push({ kind: 'napalm', x: bx, y: by, vx: 0, vy: 0, radius: 145, life: 0, maxLife: 6.0, tick: 0.1, damage: 30 * dmgM, triggered: false });
        ctx.cb.spawnExplosion(bx, by, 1.0, true);
      }
      break;
    case 'sky_hydra_salvo':
      for (let i = 0; i < 14; i++) {
        spawnSkillProj(ctx, 'missile', p.x + cos * 16, p.y + sin * 16, p.angle + (i - 6.5) * 0.18, 520, 42 * dmgM, 6.5, 2.8);
      }
      break;
    case 'orbital_sunbeam': {
      const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 720, true);
      s.ultX = tgt ? tgt.px : p.x + cos * 220;
      s.ultY = tgt ? tgt.py : p.y + sin * 220;
      startTimed(3.2, 0.08);
      ctx.cb.addLensFlash(0.42);
      break;
    }
    case 'chrono_hourglass':
      p.skill1Cd = 0; p.skill2Cd = 0; p.dashCooldown = 0;
      startTimed(5.5, 0);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 24, '#78f2ff', 0.65, 340);
      break;
    case 'torpedo_tsunami':
      for (let i = 0; i < 8; i++) {
        spawnSkillProj(ctx, 'missile', p.x + cos * 24, p.y + sin * 24, p.angle + (i - 3.5) * 0.14, 460, 78 * dmgM, 10, 3.2);
      }
      break;
    case 'iron_minefield':
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        spawnSkillProj(ctx, 'mine', p.x + Math.cos(a) * 62, p.y + Math.sin(a) * 62, a, 120, 95 * dmgM, 12, 12.0);
      }
      break;
    case 'shatter_domes':
      clearEnemyBulletsInRadius(ctx, p.x, p.y, 320);
      for (let i = 0; i < 4; i++) {
        const a = p.angle + (i * Math.PI) / 2;
        const bx = p.x + Math.cos(a) * 140; const by = p.y + Math.sin(a) * 140;
        ctx.cb.spawnExplosion(bx, by, 1.5);
        ctx.cb.spawnParticle('ring', bx, by, 0, 0, 20, '#ffd878', 0.45, 195);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated) continue;
          const pt = getEnemyClosestPoint(e, bx, by);
          if (Math.hypot(pt.x - bx, pt.y - by) < 195) dealSkillDamage(e, 165 * dmgM, pt.x, pt.y, ctx, '#ffe07a');
        }
      }
      break;
    case 'phantom_squadron':
      p.invuln = Math.max(p.invuln, 6.5);
      startTimed(6.5, 0.1);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#a8e8ff', 0.48, 120);
      break;
    case 'dragon_inferno':
      startTimed(3.6, 0.05);
      break;
    case 'alliance_banner':
      if (p.maxShield > 0) p.shield = Math.min(p.maxShield, p.shield + Math.round(p.maxShield * 0.5));
      startTimed(7.0, 0);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 24, '#ffd966', 0.65, 220);
      break;
  }
}
