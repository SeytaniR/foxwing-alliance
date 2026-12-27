import { t } from '../i18n';
import type { PlayerState } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';

export const LEVEL_UP_FX_DURATION = 1.65;

/** Per-sortie combat statistics since the last death/respawn. */
export interface SortieStats {
  kills: number;
  bossKills: number;
  damageDealt: number;
  damageTaken: number;
  xpGained: number;
  levelsGained: number;
  rivetsEarned: number;
  timeAliveSec: number;
  maxDistMeters: number;
}

export function createSortieStats(): SortieStats {
  return {
    kills: 0,
    bossKills: 0,
    damageDealt: 0,
    damageTaken: 0,
    xpGained: 0,
    levelsGained: 0,
    rivetsEarned: 0,
    timeAliveSec: 0,
    maxDistMeters: 0
  };
}

export function resetSortieStats(s: SortieStats): void {
  s.kills = 0;
  s.bossKills = 0;
  s.damageDealt = 0;
  s.damageTaken = 0;
  s.xpGained = 0;
  s.levelsGained = 0;
  s.rivetsEarned = 0;
  s.timeAliveSec = 0;
  s.maxDistMeters = 0;
}

export function recordSortieStep(s: SortieStats, dt: number, x: number, y: number): void {
  s.timeAliveSec += dt;
  const distM = Math.round(Math.hypot(x, y) / 10);
  if (distM > s.maxDistMeters) s.maxDistMeters = distM;
}

/** Triggers celebratory Level-Up aura, healing surge, starburst sparks, sound & floating text. */
export function triggerPilotLevelUpFx(p: PlayerState, cb: SimCallbacks): void {
  p.levelUpTimer = LEVEL_UP_FX_DURATION;
  if (p.hp > 0) {
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.25));
    if (p.maxShield > 0) {
      p.shield = Math.min(p.maxShield, p.shield + Math.round(p.maxShield * 0.5));
    }
  }
  cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ffe066', 0.62, 126);
  cb.spawnParticle('ring', p.x, p.y, 0, 0, 10, '#6ce8ff', 0.48, 92);
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.2;
    const sp = 95 + Math.random() * 145;
    const col = i % 3 === 0 ? '#7cf2ff' : (i % 2 === 0 ? '#fff6b8' : '#ffd24c');
    cb.spawnParticle('spark', p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, 3.4 + Math.random() * 2, col, 0.48 + Math.random() * 0.24);
  }
  cb.emitEvent({ type: 'level_up' });
  cb.emitEvent({ type: 'shake', mag: 3.5, dur: 0.16 });
  cb.spawnFloat(p.x, p.y - 44, t('hud.level_up_float', { n: p.pilotLevel }), '#ffe478');
}

export const PLAYER_DEATH_DURATION = 1.75;
export const PLAYER_DEATH_IMPACT_AT = 0.42;

/** Animates spiraling fall, smoke/fire trail, mid-air bursts, and final impact blast on death. */
export function stepPlayerDeath(dt: number, p: PlayerState, cb: SimCallbacks): boolean {
  if (p.hp > 0) {
    p.deathStarted = false; p.deathExploded = false; p.deathTimer = 0;
    return false;
  }
  if (!p.deathStarted) {
    p.deathStarted = true; p.deathExploded = false;
    p.deathTimer = PLAYER_DEATH_DURATION;
    p.deathSpin = (Math.random() < 0.5 ? 1 : -1) * 7.8;
    p.deathSmokeCd = 0;
    p.speed = Math.max(130, p.speed * 0.85);
    p.boosting = false; p.hooked = false;
    cb.spawnExplosion(p.x, p.y, 1.05);
    cb.emitEvent({ type: 'crunch_impact' });
    cb.emitEvent({ type: 'shake', mag: 8, dur: 0.32 });
  }
  const prev = p.deathTimer;
  p.deathTimer = Math.max(0, p.deathTimer - dt);
  if (!p.deathExploded) {
    p.speed = Math.max(35, p.speed * Math.pow(0.45, dt));
    p.angle += p.deathSpin * dt * 0.36;
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt + 26 * dt;
    p.deathSmokeCd -= dt;
    if (p.deathSmokeCd <= 0) {
      p.deathSmokeCd = 0.055;
      const sx = p.x + (Math.random() - 0.5) * 14;
      const sy = p.y + (Math.random() - 0.5) * 14;
      cb.spawnParticle('smoke', sx, sy, (Math.random() - 0.5) * 32, -18 - Math.random() * 20, 10 + Math.random() * 6, '#22242a', 0.72);
      cb.spawnParticle('fire', sx, sy, (Math.random() - 0.5) * 44, (Math.random() - 0.5) * 44, 7 + Math.random() * 5, Math.random() < 0.5 ? '#ff7426' : '#ffc048', 0.28);
      if (Math.random() < 0.7) cb.spawnParticle('spark', sx, sy, (Math.random() - 0.5) * 140, (Math.random() - 0.5) * 140, 2.8, '#ffe288', 0.3);
    }
    if ((prev > 1.22 && p.deathTimer <= 1.22) || (prev > 0.82 && p.deathTimer <= 0.82)) {
      cb.spawnExplosion(p.x + (Math.random() - 0.5) * 16, p.y + (Math.random() - 0.5) * 16, 0.92);
    }
    if (p.deathTimer <= PLAYER_DEATH_IMPACT_AT) {
      p.deathExploded = true;
      cb.spawnExplosion(p.x, p.y, 2.05, true);
      cb.spawnParticle('ring', p.x, p.y, 0, 0, 18, '#ff9c38', 0.58, 142);
      cb.spawnParticle('ring', p.x, p.y, 0, 0, 10, '#fff2b2', 0.38, 88);
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.2;
        const sp = 90 + Math.random() * 190;
        cb.spawnParticle('spark', p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, 3.2 + Math.random() * 2, i % 2 === 0 ? '#ffd866' : '#ff6a28', 0.52);
      }
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        cb.spawnParticle('smoke', p.x + Math.cos(a) * 18, p.y + Math.sin(a) * 18, Math.cos(a) * 48, Math.sin(a) * 48 - 18, 14 + Math.random() * 8, '#1e2026', 0.95);
      }
      cb.addLensFlash(0.32);
      cb.emitEvent({ type: 'kamikaze_boom' });
      cb.emitEvent({ type: 'shake', mag: 13, dur: 0.45 });
    }
  }
  return p.deathExploded && p.deathTimer <= 0;
}

/** Resets aircraft at the Alliance Central Safe Base (0, 0) and zeroes sortie combat stats. */
export function resetSortieAtBase(p: PlayerState, s: SortieStats, cruiseSpeed: number, cb: SimCallbacks): void {
  p.x = 0; p.y = 0; p.angle = -Math.PI * 0.25; p.speed = cruiseSpeed; p.bank = 0;
  p.hp = p.maxHp; p.shield = p.maxShield; p.boostFuel = 1; p.invuln = 2.0;
  p.poisonTimer = 0; p.honeySlowTimer = 0; p.levelUpTimer = 0;
  p.deathTimer = 0; p.deathStarted = false; p.deathExploded = false; p.deathSpin = 0; p.deathSmokeCd = 0;
  p.hooked = false; p.kbVx = 0; p.kbVy = 0; p.skill1Cd = 0; p.skill2Cd = 0;
  p.dashCooldown = 0; p.special = 0; p.specialActive = 0;
  resetSortieStats(s);
  cb.spawnParticle('ring', 0, 0, 0, 0, 18, '#6ce8ff', 0.55, 130);
  cb.spawnParticle('ring', 0, 0, 0, 0, 12, '#ffe066', 0.42, 86);
  cb.spawnFloat(0, -42, t('death.respawned_base'), '#7affdf');
}
