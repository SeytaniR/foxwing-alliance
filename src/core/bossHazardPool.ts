import type { PlayerState } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';

export interface MortarZone {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timer: number;
  warnDur: number;
  dmg: number;
}

export interface ToxicCloud {
  active: boolean;
  kind: 'toxic' | 'honey';
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  dmg: number;
  tickCd: number;
}

export interface BossHazardState {
  mortars: MortarZone[];
  toxicClouds: ToxicCloud[];
}

export function createBossHazardState(): BossHazardState {
  return {
    mortars: Array.from({ length: 12 }, () => ({
      active: false, x: 0, y: 0, radius: 66, timer: 0, warnDur: 1.4, dmg: 26
    })),
    toxicClouds: Array.from({ length: 16 }, () => ({
      active: false, kind: 'toxic', x: 0, y: 0, radius: 52, life: 0, maxLife: 5.5, dmg: 5, tickCd: 0
    }))
  };
}

export function clearBossHazards(bh: BossHazardState): void {
  for (const m of bh.mortars) m.active = false;
  for (const c of bh.toxicClouds) c.active = false;
}

export function spawnMortarZone(bh: BossHazardState, x: number, y: number, radius: number, warnDur: number, dmg: number): void {
  const m = bh.mortars.find((z) => !z.active);
  if (!m) return;
  m.active = true; m.x = x; m.y = y; m.radius = radius; m.timer = 0; m.warnDur = warnDur; m.dmg = dmg;
}

export function spawnToxicCloud(
  bh: BossHazardState, x: number, y: number, radius: number, maxLife: number, dmg: number,
  kind: 'toxic' | 'honey' = 'toxic'
): void {
  const c = bh.toxicClouds.find((z) => !z.active);
  if (!c) return;
  c.active = true; c.kind = kind; c.x = x; c.y = y; c.radius = radius; c.life = 0; c.maxLife = maxLife; c.dmg = dmg; c.tickCd = 0.15;
}

export function updateBossHazards(
  dt: number, bh: BossHazardState, player: PlayerState, hitboxR: number, cb: SimCallbacks
): void {
  for (const m of bh.mortars) {
    if (!m.active) continue;
    m.timer += dt;
    if (m.timer >= m.warnDur) {
      cb.spawnExplosion(m.x, m.y, 1.35);
      cb.spawnParticle('ring', m.x, m.y, 0, 0, 14, '#ff8838', 0.36, m.radius * 1.15);
      cb.emitEvent({ type: 'shake', mag: 6, dur: 0.2 });
      if (player.hp > 0 && Math.hypot(player.x - m.x, player.y - m.y) <= m.radius + hitboxR * 0.7) {
        cb.damagePlayer(m.dmg);
      }
      m.active = false;
    }
  }
  for (const c of bh.toxicClouds) {
    if (!c.active) continue;
    c.life += dt;
    if (c.life >= c.maxLife) { c.active = false; continue; }
    c.tickCd = Math.max(0, c.tickCd - dt);
    if (player.hp > 0 && c.tickCd <= 0 && Math.hypot(player.x - c.x, player.y - c.y) <= c.radius + hitboxR * 0.6) {
      c.tickCd = 0.75;
      if (c.kind === 'honey') {
        player.honeySlowTimer = 1.45;
        cb.damagePlayer(c.dmg, 3);
      } else {
        cb.damagePlayer(c.dmg, Math.max(3, Math.round(c.dmg * 0.7)));
      }
    }
  }
}
