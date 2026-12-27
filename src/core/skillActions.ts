import { getHeroSkills } from '../data/skills';
import { isGroundEnemy } from '../data/enemies';
import { t } from '../i18n';
import { getEnemyClosestPoint } from './enemyHelpers';
import {
  clearEnemyBulletsInRadius, dealSkillDamage, distToSegment,
  dropBombAt, findNearestSkillTarget, SkillContext, spawnSkillProj
} from './skillHelpers';

export {
  clearEnemyBulletsInRadius, dealSkillDamage,
  findNearestSkillTarget, type SkillContext, spawnSkillProj
};

export function activatePilotSkill(slot: 1 | 2, ctx: SkillContext): boolean {
  const p = ctx.player;
  const s = ctx.skills;
  if (p.hp <= 0) return false;
  const def = getHeroSkills(ctx.heroId)[slot - 1];
  const cd = def.cooldownSec * ctx.stats.skillCdMult;
  if (slot === 1) {
    if (p.skill1Cd > 0) return false;
    p.skill1Cd = cd;
    s.skill1MaxCd = cd;
  } else {
    if (p.skill2Cd > 0) return false;
    p.skill2Cd = cd;
    s.skill2MaxCd = cd;
  }

  const dmgM = ctx.stats.dmgMult;
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);
  const perpX = -sin; const perpY = cos;
  const emit = (fx: 'mobility' | 'defense' | 'attack' | 'emp' | 'buff' | 'heal' | 'tactical') =>
    ctx.cb.emitEvent({ type: 'skill_fx', fx });

  ctx.cb.spawnFloat(p.x, p.y - 34, t(def.nameKey), '#ffe99c');

  switch (def.id) {
    case 'flash_roll':
      s.rollTimer = 0.55; p.invuln = Math.max(p.invuln, 0.68);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 14, '#e6f8ff', 0.34, 64); emit('mobility'); break;
    case 'smoke_screen':
      s.zones.push({ kind: 'smoke', x: p.x, y: p.y, vx: 0, vy: 0, radius: 120, life: 0, maxLife: 5.5, tick: 0.1, damage: 0, triggered: false });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.cb.spawnParticle('smoke', p.x + Math.cos(a) * 44, p.y + Math.sin(a) * 44, Math.cos(a) * 24, Math.sin(a) * 24, 18, '#cfd6dc', 0.9);
      }
      emit('defense'); break;
    case 'ember_afterburner':
      s.afterburnerTimer = 3.2; s.afterburnerTick = 0; p.boostFuel = 1;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ff983c', 0.38, 72); emit('mobility'); break;
    case 'immelmann_loop': {
      const oldAng = p.angle;
      p.angle += Math.PI; p.invuln = Math.max(p.invuln, 0.55);
      for (let i = -2; i <= 2; i++) spawnSkillProj(ctx, 'tracer', p.x, p.y, oldAng + i * 0.12, 760, 22 * dmgM, 5, 1.1);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#ffd86b', 0.4, 70); emit('mobility'); break;
    }
    case 'flare_decoys':
      for (let i = 0; i < 4; i++) {
        const a = p.angle + Math.PI + (i - 1.5) * 0.42;
        s.zones.push({ kind: 'flare', x: p.x, y: p.y, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, radius: 74, life: 0, maxLife: 4.5, tick: 0.1, damage: 0, triggered: false });
      }
      emit('tactical'); break;
    case 'ambush_beacon': {
      const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 420, true);
      const bx = tgt ? tgt.px : p.x + cos * 210;
      const by = tgt ? tgt.py : p.y + sin * 210;
      s.zones.push({ kind: 'beacon', x: bx, y: by, vx: 0, vy: 0, radius: 170, life: 0, maxLife: 1.25, tick: 0.25, damage: 85 * dmgM, triggered: false });
      emit('tactical'); break;
    }
    case 'radar_lock': {
      const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 820, true);
      if (tgt) {
        s.radarTargetId = tgt.enemy.id; s.radarTimer = 6.5;
        ctx.cb.spawnParticle('ring', tgt.px, tgt.py, 0, 0, 68, '#66e8ff', 0.42, 24);
        ctx.cb.spawnFloat(tgt.px, tgt.py - 28, 'ALVO TRAVADO!', '#66e8ff');
      } else {
        ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#66e8ff', 0.42, 160);
      }
      emit('tactical'); break;
    }
    case 'high_g_sweep': {
      const side = p.bank >= 0 ? 1 : -1;
      p.kbVx += perpX * side * 340; p.kbVy += perpY * side * 340;
      s.sweepTimer = 0.65; p.invuln = Math.max(p.invuln, 0.45);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 12, '#e2f4ff', 0.3, 58); emit('mobility'); break;
    }
    case 'iron_bulwark':
      s.bulwarkTimer = 4.5;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#cfdbe8', 0.38, 68); emit('defense'); break;
    case 'heavy_salvo':
      for (let i = 0; i < 6; i++) {
        spawnSkillProj(ctx, 'heavy', p.x + cos * 30, p.y + sin * 30, p.angle + (i - 2.5) * 0.08, 650, 38 * dmgM, 8, 1.35);
      }
      ctx.cb.emitEvent({ type: 'shake', mag: 5.5, dur: 0.22 }); emit('attack'); break;
    case 'boreal_dome':
      s.domeTimer = 6.5; s.domeMaxHp = Math.round(p.maxHp * 0.55); s.domeHp = s.domeMaxHp; p.poisonTimer = 0;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#ffe082', 0.45, 76); emit('defense'); break;
    case 'shockwave_nova':
      clearEnemyBulletsInRadius(ctx, p.x, p.y, 260);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ffb84a', 0.5, 255);
      ctx.cb.emitEvent({ type: 'shake', mag: 8.5, dur: 0.32 });
      for (const e of ctx.enemyPool.items) {
        if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
        const pt = getEnemyClosestPoint(e, p.x, p.y);
        const d = Math.hypot(pt.x - p.x, pt.y - p.y);
        if (d < 250) {
          dealSkillDamage(e, 68 * dmgM, pt.x, pt.y, ctx, '#ffc860');
          if (e.active && e.kind !== 'centipede') {
            const ang = Math.atan2(e.y - p.y, e.x - p.x);
            e.x += Math.cos(ang) * 70; e.y += Math.sin(ang) * 70;
          }
        }
      }
      emit('emp'); break;
    case 'armored_ram':
      s.ramTimer = 1.15; s.ramHitTick = 0; p.invuln = Math.max(p.invuln, 1.25);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#ffd27a', 0.32, 62); emit('attack'); break;
    case 'engine_overdrive':
      s.overdriveTimer = 5.0;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ff7828', 0.42, 80); emit('buff'); break;
    case 'cloud_cloak':
      s.cloakTimer = 3.6; p.invuln = Math.max(p.invuln, 3.6); p.hooked = false;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 14, '#cfeaff', 0.45, 78); emit('defense'); break;
    case 'rocket_barrage':
      for (let i = -2; i <= 2; i++) spawnSkillProj(ctx, 'missile', p.x + cos * 20, p.y + sin * 20, p.angle + i * 0.24, 500, 36 * dmgM, 6.5, 2.5);
      emit('attack'); break;
    case 'eagle_focus':
      s.focusTimer = 4.5;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 22, '#ffe47a', 0.5, 110); emit('buff'); break;
    case 'armor_piercer': {
      const ex = p.x + cos * 740; const ey = p.y + sin * 740;
      ctx.cb.spawnParticle('arc', p.x, p.y, 0, 0, 5, '#ffd878', 0.35, 0, ex, ey);
      ctx.cb.emitEvent({ type: 'shake', mag: 6, dur: 0.2 });
      for (const e of ctx.enemyPool.items) {
        if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
        const pt = getEnemyClosestPoint(e, p.x, p.y);
        if (distToSegment(pt.x, pt.y, p.x, p.y, ex, ey) < e.radius + 26) {
          dealSkillDamage(e, 95 * dmgM, pt.x, pt.y, ctx, '#ffd878');
        }
      }
      emit('attack'); break;
    }
    case 'carpet_bomb':
      for (let i = 0; i < 3; i++) {
        const bx = p.x + cos * (65 + i * 75); const by = p.y + sin * (65 + i * 75);
        const aa = ctx.enemyPool.items.find((e) => e.active && isGroundEnemy(e.kind) && Math.hypot(e.x - bx, e.y - by) < 220);
        dropBombAt(ctx, aa ? aa.x : bx, aa ? aa.y : by, aa ? aa.id : 0);
      }
      ctx.cb.emitEvent({ type: 'bomb_drop' }); emit('attack'); break;
    case 'napalm_drop':
      s.zones.push({ kind: 'napalm', x: p.x + cos * 160, y: p.y + sin * 160, vx: 0, vy: 0, radius: 128, life: 0, maxLife: 5.2, tick: 0.1, damage: 22 * dmgM, triggered: false });
      ctx.cb.spawnExplosion(p.x + cos * 160, p.y + sin * 160, 0.9, true); emit('attack'); break;
    case 'supersonic_dive':
      s.diveTimer = 0.85; p.invuln = Math.max(p.invuln, 0.92);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 12, '#a8efff', 0.34, 68); emit('mobility'); break;
    case 'wing_strafe':
      for (let i = 0; i < 8; i++) spawnSkillProj(ctx, 'tracer', p.x + cos * 18, p.y + sin * 18, p.angle - 0.46 + (i / 7) * 0.92, 760, 18 * dmgM, 4.5, 1.05);
      emit('attack'); break;
    case 'wingman_call':
      s.wingmanTimer = 8.0; s.wingmanFireCd = 0.15;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#8cf0a8', 0.45, 92); emit('tactical'); break;
    case 'command_aura':
      s.commandTimer = 6.0;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ffd966', 0.5, 120); emit('buff'); break;
    case 'emp_pulse':
      clearEnemyBulletsInRadius(ctx, p.x, p.y, 280);
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#62f2ff', 0.5, 275);
      for (const e of ctx.enemyPool.items) {
        if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
        const pt = getEnemyClosestPoint(e, p.x, p.y);
        if (Math.hypot(pt.x - p.x, pt.y - p.y) < 270) {
          ctx.cb.spawnParticle('arc', p.x, p.y, 0, 0, 3, '#62f2ff', 0.3, 0, pt.x, pt.y);
          dealSkillDamage(e, 56 * dmgM, pt.x, pt.y, ctx, '#78f4ff');
          if (e.active && e.kind === 'kamikaze') e.state = 0;
        }
      }
      emit('emp'); break;
    case 'cluster_munition':
      s.zones.push({ kind: 'cluster', x: p.x, y: p.y, vx: cos * 380, vy: sin * 380, radius: 165, life: 0, maxLife: 0.42, tick: 0, damage: 42 * dmgM, triggered: false });
      emit('attack'); break;
    case 'medkit_drop':
      s.zones.push({ kind: 'medkit', x: p.x, y: p.y - 90, vx: 0, vy: 0, radius: 44, life: 0, maxLife: 0.68, tick: 0, damage: 0, triggered: false });
      emit('heal'); break;
    case 'cruise_torpedo':
      spawnSkillProj(ctx, 'missile', p.x + cos * 28, p.y + sin * 28, p.angle, 430, 120 * dmgM, 11, 3.4);
      ctx.cb.spawnParticle('ring', p.x + cos * 28, p.y + sin * 28, 0, 0, 8, '#96f2ff', 0.3, 40); emit('attack'); break;
    case 'surgical_shot': {
      const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 880, false);
      const tx = tgt ? tgt.px : p.x + cos * 620; const ty = tgt ? tgt.py : p.y + sin * 620;
      ctx.cb.spawnParticle('arc', p.x, p.y, 0, 0, 4, '#fff29c', 0.32, 0, tx, ty);
      ctx.cb.spawnParticle('ring', tx, ty, 0, 0, 42, '#ffe066', 0.32, 12);
      if (tgt) dealSkillDamage(tgt.enemy, 135 * dmgM, tx, ty, ctx, '#fff080');
      emit('attack'); break;
    }
    case 'shrapnel_flak':
      s.zones.push({ kind: 'shrapnel', x: p.x + cos * 180, y: p.y + sin * 180, vx: cos * 90, vy: sin * 90, radius: 195, life: 0, maxLife: 0.28, tick: 0, damage: 62 * dmgM, triggered: false });
      emit('attack'); break;
    case 'rapid_retune':
      s.retuneTimer = 5.0;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#ffd27a', 0.42, 74); emit('buff'); break;
    case 'auto_turret':
      s.turretTimer = 7.5; s.turretFireCd = 0.12; s.turretAngle = p.angle;
      ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 14, '#e6c878', 0.38, 62); emit('tactical'); break;
  }
  return true;
}
