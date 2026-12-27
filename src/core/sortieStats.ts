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

/** Resets aircraft at the Alliance Central Safe Base (0, 0) and zeroes sortie combat stats. */
export function resetSortieAtBase(p: PlayerState, s: SortieStats, cruiseSpeed: number, cb: SimCallbacks): void {
  p.x = 0; p.y = 0; p.angle = -Math.PI * 0.25; p.speed = cruiseSpeed; p.bank = 0;
  p.hp = p.maxHp; p.shield = p.maxShield; p.boostFuel = 1; p.invuln = 2.0;
  p.poisonTimer = 0; p.honeySlowTimer = 0; p.levelUpTimer = 0;
  p.hooked = false; p.kbVx = 0; p.kbVy = 0; p.skill1Cd = 0; p.skill2Cd = 0;
  p.dashCooldown = 0; p.special = 0; p.specialActive = 0;
  resetSortieStats(s);
  cb.spawnParticle('ring', 0, 0, 0, 0, 18, '#6ce8ff', 0.55, 130);
  cb.spawnParticle('ring', 0, 0, 0, 0, 12, '#ffe066', 0.42, 86);
  cb.spawnFloat(0, -42, t('death.respawned_base'), '#7affdf');
}
