import { angleDiff, clamp } from './math';
import { isGroundEnemy } from '../data/enemies';
import type { PlayerState } from './simTypes';
import type { SkillRuntimeState } from './skillTypes';
import { getSkillModifiers } from './skillTypes';
import { getEnemyClosestPoint, SimCallbacks } from './enemyHelpers';
import {
  clearEnemyBulletsInRadius, dealSkillDamage,
  findNearestSkillTarget, SkillContext, spawnSkillProj
} from './skillActions';

export function absorbSkillDamage(
  skills: SkillRuntimeState, player: PlayerState, rawDmg: number, cb: SimCallbacks
): number {
  if (skills.cloakTimer > 0) return 0;
  if (skills.ultTimer > 0 && (skills.ultKind === 'aegis_fortress' || skills.ultKind === 'phoenix_ascension' || skills.ultKind === 'phantom_squadron' || skills.ultKind === 'meteor_comet')) return 0;
  let dmg = rawDmg;

  for (const z of skills.zones) {
    if (z.kind === 'smoke' && Math.hypot(player.x - z.x, player.y - z.y) <= z.radius) {
      dmg *= 0.4;
      break;
    }
  }
  if (skills.bulwarkTimer > 0) {
    dmg *= 0.5;
    cb.spawnParticle('ring', player.x, player.y, 0, 0, 22, '#dbe8f4', 0.24, 48);
  }
  if (skills.domeTimer > 0 && skills.domeHp > 0) {
    const abs = Math.min(skills.domeHp, dmg);
    skills.domeHp -= abs;
    dmg -= abs;
    player.poisonTimer = 0;
    cb.spawnParticle('ring', player.x, player.y, 0, 0, 24, '#ffe07a', 0.26, 54);
    if (skills.domeHp <= 0) skills.domeTimer = 0;
  }
  return Math.max(0, Math.round(dmg));
}

export function updateSkillSystems(dt: number, ctx: SkillContext): void {
  const p = ctx.player;
  const s = ctx.skills;
  const mods = getSkillModifiers(s);

  // Command Aura accelerates cooldown recovery beyond base dt tick in simulation.ts
  if (mods.cdRate > 1) {
    const extra = dt * (mods.cdRate - 1);
    p.skill1Cd = Math.max(0, p.skill1Cd - extra);
    p.skill2Cd = Math.max(0, p.skill2Cd - extra);
  }

  s.rollTimer = Math.max(0, s.rollTimer - dt);
  s.afterburnerTimer = Math.max(0, s.afterburnerTimer - dt);
  s.sweepTimer = Math.max(0, s.sweepTimer - dt);
  s.diveTimer = Math.max(0, s.diveTimer - dt);
  s.bulwarkTimer = Math.max(0, s.bulwarkTimer - dt);
  s.domeTimer = Math.max(0, s.domeTimer - dt);
  s.ramTimer = Math.max(0, s.ramTimer - dt);
  s.overdriveTimer = Math.max(0, s.overdriveTimer - dt);
  s.cloakTimer = Math.max(0, s.cloakTimer - dt);
  s.focusTimer = Math.max(0, s.focusTimer - dt);
  s.commandTimer = Math.max(0, s.commandTimer - dt);
  s.retuneTimer = Math.max(0, s.retuneTimer - dt);
  s.turretTimer = Math.max(0, s.turretTimer - dt);
  s.wingmanTimer = Math.max(0, s.wingmanTimer - dt);
  s.radarTimer = Math.max(0, s.radarTimer - dt);

  if (s.radarTargetId > 0) {
    const alive = ctx.enemyPool.items.some((e) => e.active && !e.defeated && e.id === s.radarTargetId);
    if (!alive || s.radarTimer <= 0) {
      s.radarTargetId = 0;
      s.radarTimer = 0;
    }
  }

  if (p.hp > 0) {
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    const dmgM = ctx.stats.dmgMult * mods.dmgMult;

    // Ember Afterburner fiery wake
    if (s.afterburnerTimer > 0) {
      s.afterburnerTick -= dt;
      if (s.afterburnerTick <= 0) {
        s.afterburnerTick = 0.07;
        spawnSkillProj(ctx, 'flame', p.x - cos * 30, p.y - sin * 30, p.angle + Math.PI, 85, 18 * dmgM, 14, 0.42);
      }
    }

    // Armored Ram & Supersonic Dive collision damage
    if (s.ramTimer > 0 || s.diveTimer > 0) {
      s.ramHitTick -= dt;
      if (s.ramHitTick <= 0) {
        s.ramHitTick = 0.14;
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
          const pt = getEnemyClosestPoint(e, p.x, p.y);
          if (Math.hypot(pt.x - p.x, pt.y - p.y) < e.radius + 34) {
            dealSkillDamage(e, (s.ramTimer > 0 ? 48 : 34) * dmgM, pt.x, pt.y, ctx, '#ffbe55');
          }
        }
      }
    }

    // Iron Bulwark frontal projectile reflection
    if (s.bulwarkTimer > 0) {
      for (const pr of ctx.projPool.items) {
        if (!pr.active || pr.fromPlayer) continue;
        if (Math.hypot(pr.x - p.x, pr.y - p.y) <= 68) {
          pr.fromPlayer = true;
          pr.angle = p.angle + (Math.random() - 0.5) * 0.2;
          pr.speed = 680;
          pr.vx = Math.cos(pr.angle) * pr.speed;
          pr.vy = Math.sin(pr.angle) * pr.speed;
          pr.damage = Math.max(18, Math.round(28 * dmgM));
          pr.life = 0; pr.maxLife = 1.1;
          ctx.cb.spawnParticle('spark', pr.x, pr.y, pr.vx * 0.1, pr.vy * 0.1, 5, '#e8f4ff', 0.2);
        }
      }
    }

    // Wingman Call: 2 flank fighters firing at nearest threat
    if (s.wingmanTimer > 0) {
      s.wingmanFireCd -= dt;
      if (s.wingmanFireCd <= 0) {
        const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 760, false);
        if (tgt) {
          s.wingmanFireCd = 0.26;
          for (const side of [-1, 1]) {
            const wx = p.x - cos * 30 - sin * (side * 58);
            const wy = p.y - sin * 30 + cos * (side * 58);
            const aim = Math.atan2(tgt.py - wy, tgt.px - wx);
            spawnSkillProj(ctx, 'tracer', wx + Math.cos(aim) * 14, wy + Math.sin(aim) * 14, aim, 760, 15 * dmgM, 4.5, 1.05);
          }
        }
      }
    }

    // Auto Turret: independent 360° dorsal gun
    if (s.turretTimer > 0) {
      const tgt = findNearestSkillTarget(p.x, p.y, ctx.enemyPool, 780, false);
      if (tgt) {
        const want = Math.atan2(tgt.py - p.y, tgt.px - p.x);
        s.turretAngle += clamp(angleDiff(s.turretAngle, want) * 12, -12 * dt, 12 * dt);
        s.turretFireCd -= dt;
        if (s.turretFireCd <= 0) {
          s.turretFireCd = 0.15;
          spawnSkillProj(ctx, 'tracer', p.x + Math.cos(s.turretAngle) * 18, p.y + Math.sin(s.turretAngle) * 18, s.turretAngle, 780, 14 * dmgM, 4.2, 1.0);
        }
      } else {
        s.turretAngle += dt * 1.4;
      }
    }

    // Subtle overclock spark feedback
    if ((s.overdriveTimer > 0 || s.retuneTimer > 0) && Math.random() < dt * 12) {
      ctx.cb.spawnParticle('spark', p.x - cos * 20, p.y - sin * 20, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 3, s.overdriveTimer > 0 ? '#ff9836' : '#ffe278', 0.25);
    }
  }

  // Update active skill zones
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    z.life += dt;
    z.x += z.vx * dt;
    z.y += z.vy * dt;

    if (z.kind === 'smoke') {
      clearEnemyBulletsInRadius(ctx, z.x, z.y, z.radius * 0.92);
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.35;
        ctx.cb.spawnParticle('smoke', z.x + (Math.random() - 0.5) * z.radius, z.y + (Math.random() - 0.5) * z.radius, (Math.random() - 0.5) * 14, -8, 16, '#c8d0d6', 0.85);
      }
    } else if (z.kind === 'flare') {
      z.vx *= Math.pow(0.18, dt); z.vy *= Math.pow(0.18, dt);
      for (const pr of ctx.projPool.items) {
        if (!pr.active || pr.fromPlayer) continue;
        const d = Math.hypot(z.x - pr.x, z.y - pr.y);
        if (d < 24) {
          ctx.cb.spawnParticle('spark', pr.x, pr.y, 0, 0, 5, '#ffd068', 0.22);
          ctx.projPool.release(pr);
        } else if (d < 220) {
          const a = Math.atan2(z.y - pr.y, z.x - pr.x);
          pr.vx += Math.cos(a) * 420 * dt; pr.vy += Math.sin(a) * 420 * dt;
        }
      }
    } else if (z.kind === 'beacon') {
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.3;
        ctx.cb.spawnParticle('ring', z.x, z.y, 0, 0, 14, '#ff7252', 0.34, z.radius);
      }
      if (z.life >= z.maxLife && !z.triggered) {
        z.triggered = true;
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3;
          ctx.cb.spawnExplosion(z.x + Math.cos(a) * 46, z.y + Math.sin(a) * 46, 1.15);
        }
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated) continue;
          const pt = getEnemyClosestPoint(e, z.x, z.y);
          if (Math.hypot(pt.x - z.x, pt.y - z.y) < z.radius) dealSkillDamage(e, z.damage, pt.x, pt.y, ctx, '#ff9852');
        }
      }
    } else if (z.kind === 'napalm') {
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = 0.38;
        ctx.cb.spawnParticle('fire', z.x + (Math.random() - 0.5) * z.radius, z.y + (Math.random() - 0.5) * z.radius, (Math.random() - 0.5) * 18, -12, 16, '#ff7c28', 0.42);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated) continue;
          const pt = getEnemyClosestPoint(e, z.x, z.y);
          if (Math.hypot(pt.x - z.x, pt.y - z.y) < z.radius) dealSkillDamage(e, z.damage, pt.x, pt.y, ctx, '#ff8e3c');
        }
      }
    } else if (z.kind === 'cluster' && z.life >= z.maxLife && !z.triggered) {
      z.triggered = true;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8 + Math.random() * 0.3;
        const r = 40 + Math.random() * 90;
        const bx = z.x + Math.cos(a) * r; const by = z.y + Math.sin(a) * r;
        ctx.cb.spawnExplosion(bx, by, 0.72);
        for (const e of ctx.enemyPool.items) {
          if (!e.active || e.defeated) continue;
          const pt = getEnemyClosestPoint(e, bx, by);
          if (Math.hypot(pt.x - bx, pt.y - by) < 88) dealSkillDamage(e, z.damage, pt.x, pt.y, ctx, '#ffbe58');
        }
      }
    } else if (z.kind === 'shrapnel' && z.life >= z.maxLife && !z.triggered) {
      z.triggered = true;
      ctx.cb.spawnExplosion(z.x, z.y, 1.15);
      ctx.cb.spawnParticle('ring', z.x, z.y, 0, 0, 20, '#ffd478', 0.38, z.radius);
      for (const e of ctx.enemyPool.items) {
        if (!e.active || e.defeated || isGroundEnemy(e.kind)) continue;
        const pt = getEnemyClosestPoint(e, z.x, z.y);
        if (Math.hypot(pt.x - z.x, pt.y - z.y) < z.radius) dealSkillDamage(e, z.damage, pt.x, pt.y, ctx, '#ffd478');
      }
    } else if (z.kind === 'medkit') {
      const u = clamp(z.life / z.maxLife, 0, 1);
      z.x = p.x; z.y = p.y - 90 * (1 - u);
      if (u >= 1 && !z.triggered) {
        z.triggered = true;
        const heal = Math.round(p.maxHp * 0.38);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        if (p.maxShield > 0) p.shield = Math.min(p.maxShield, p.shield + Math.round(p.maxShield * 0.4));
        p.poisonTimer = 0;
        ctx.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#88ff9c', 0.45, 76);
        ctx.cb.spawnFloat(p.x, p.y - 28, `+${heal} HP`, '#88ff9c');
      }
    }

    if (z.life >= z.maxLife) s.zones.splice(i, 1);
  }
}
