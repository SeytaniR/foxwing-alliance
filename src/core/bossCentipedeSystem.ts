import { angleDiff, clamp, lerp } from './math';
import { ObjectPool } from './pool';
import { COMBAT_BALANCE } from '../data/balance';
import type { PlayerState, PooledEnemy } from './simTypes';
import { CENTIPEDE_SEG_SPACING, SimCallbacks, spawnSparks } from './enemyHelpers';

// Centipede state constants matching prototype:
// 0=ZIGZAG_STALK, 1=SWOOP_TELEGRAPH, 2=ZIGZAG_LUNGE, 3=COIL_LOOP
export const CENT_STALK = 0;
export const CENT_TELEGRAPH = 1;
export const CENT_LUNGE = 2;
export const CENT_COIL = 3;

export function updateCentipedeBoss(
  dt: number, e: PooledEnemy, player: PlayerState,
  enemyPool: ObjectPool<PooledEnemy>, cb: SimCallbacks, hitboxR: number
): void {
  e.phase += dt;
  for (let i = 0; i < e.segments.length; i++) {
    if (e.segments[i].flash > 0) e.segments[i].flash = Math.max(0, e.segments[i].flash - dt * 6);
  }

  // Head-to-tail chain-reaction explosion on defeat
  if (e.defeated) {
    e.deathTimer -= dt;
    e.deathStep -= dt;
    if (e.deathStep <= 0 && e.deathIdx < e.segments.length) {
      const seg = e.segments[e.deathIdx++];
      e.deathStep = 0.11;
      cb.spawnExplosion(seg.x, seg.y, 0.72);
      spawnSparks(cb, seg.x, seg.y, 8, '#88ff4e', 60, 210);
      cb.emitEvent({ type: 'shake', mag: 6, dur: 0.18 });
    }
    if (e.deathTimer <= 0) enemyPool.release(e);
    return;
  }

  const head = e.segments[0];
  const dx = player.x - head.x;
  const dy = player.y - head.y;
  const dist = Math.hypot(dx, dy) || 1;
  const toPlayer = Math.atan2(dy, dx);

  // Low-HP damage smoke puffs
  if (e.hp < e.maxHp * 0.45) {
    e.smokeTimer += dt;
    if (e.smokeTimer > 0.14) {
      e.smokeTimer = 0;
      const seg = e.segments[1 + Math.floor(Math.random() * (e.segments.length - 2))];
      cb.spawnParticle('smoke', seg.x, seg.y, (Math.random() - 0.5) * 24, -22, 8, '#383838', 0.6);
    }
  }

  // Corrosive acid droplets dripping from mandibles and twin stinger tail
  e.dripTimer += dt;
  if (e.dripTimer >= (e.state === CENT_LUNGE ? 0.055 : 0.13)) {
    e.dripTimer = 0;
    const tail = e.segments[e.segments.length - 1];
    cb.spawnParticle('spark', tail.x + (Math.random() - 0.5) * 16, tail.y + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, 2.8 + Math.random() * 2.5, '#88ff4e', 0.42);
    if (e.state === CENT_LUNGE || Math.random() < 0.45) {
      cb.spawnParticle('spark', head.x + Math.cos(head.angle) * 26 + (Math.random() - 0.5) * 14, head.y + Math.sin(head.angle) * 26 + (Math.random() - 0.5) * 14, -Math.cos(head.angle) * 35 + (Math.random() - 0.5) * 30, -Math.sin(head.angle) * 35 + (Math.random() - 0.5) * 30, 2.4 + Math.random() * 2, '#b4ff5c', 0.34);
    }
  }

  // Patterned zigzag pursuit AI (zero shooting!)
  e.timer -= dt;
  let targetAngle = toPlayer;
  let targetSpeed = 230;
  let turnRate = 3.6;

  switch (e.state) {
    case CENT_STALK: {
      targetAngle = toPlayer + Math.sin(e.phase * 3.8) * 0.68;
      targetSpeed = dist > 560 ? 295 : 225;
      turnRate = 3.9;
      if (e.timer <= 0 && dist < 760) {
        e.state = CENT_TELEGRAPH; e.timer = 0.78;
        e.swoopBaseAngle = toPlayer; e.zigDir = Math.random() < 0.5 ? 1 : -1;
        cb.emitEvent({ type: 'centipede_hiss' });
      }
      break;
    }
    case CENT_TELEGRAPH: {
      if (e.timer > 0.32) e.swoopBaseAngle = toPlayer;
      targetAngle = e.swoopBaseAngle; targetSpeed = 108; turnRate = 4.6;
      if (e.timer <= 0) {
        e.state = CENT_LUNGE; e.timer = 1.65; e.phase = 0;
        cb.emitEvent({ type: 'centipede_hiss' });
      }
      break;
    }
    case CENT_LUNGE: {
      const zig = Math.sin(e.phase * 7.2) * 0.62 * e.zigDir;
      const home = clamp(angleDiff(e.swoopBaseAngle, toPlayer), -0.35, 0.35) * 0.35;
      targetAngle = e.swoopBaseAngle + home + zig;
      targetSpeed = 355; turnRate = 6.2;
      if (e.timer <= 0) {
        e.state = CENT_COIL; e.timer = 1.25;
        e.coilTurnDir = angleDiff(e.angle, toPlayer) >= 0 ? 1 : -1;
      }
      break;
    }
    case CENT_COIL: {
      targetAngle = e.angle + e.coilTurnDir * 1.45;
      targetSpeed = 245; turnRate = 2.6;
      if (e.timer <= 0) { e.state = CENT_STALK; e.timer = 3.0 + Math.random() * 0.9; }
      break;
    }
  }

  e.angle += clamp(angleDiff(e.angle, targetAngle), -turnRate * dt, turnRate * dt);
  e.speed = lerp(e.speed, targetSpeed, Math.min(1, dt * 5));

  head.x += Math.cos(e.angle) * e.speed * dt;
  head.y += Math.sin(e.angle) * e.speed * dt;
  head.angle = e.angle;
  e.x = head.x; e.y = head.y;

  // Articulated trailing spine follow-the-leader chain
  for (let i = 1; i < e.segments.length; i++) {
    const prev = e.segments[i - 1];
    const curr = e.segments[i];
    const segAng = Math.atan2(prev.y - curr.y, prev.x - curr.x);
    curr.angle = segAng;
    curr.x = prev.x - Math.cos(segAng) * CENTIPEDE_SEG_SPACING;
    curr.y = prev.y - Math.sin(segAng) * CENTIPEDE_SEG_SPACING;
  }

  // Collision check against ALL 12 segments -> impact damage + corrosive acid poison
  if (player.hp > 0) {
    for (let i = 0; i < e.segments.length; i++) {
      const s = e.segments[i];
      const pdx = player.x - s.x; const pdy = player.y - s.y;
      const hitR = s.radius + hitboxR;
      if (pdx * pdx + pdy * pdy <= hitR * hitR) {
        const isHead = i === 0;
        const dmg = Math.round((isHead ? 20 : 14) * e.dmgMult);
        if (cb.damagePlayer(dmg, Math.max(1, Math.round(COMBAT_BALANCE.centipedePoisonDps * e.dmgMult)))) {
          const nd = Math.hypot(pdx, pdy) || 1;
          cb.applyKnockback((pdx / nd) * 340, (pdy / nd) * 340);
          cb.spawnFloat(player.x, player.y - 24, isHead ? `MORDIDA! -${dmg}` : `VENENO! -${dmg}`, '#a6ff78');
          spawnSparks(cb, player.x, player.y, 14, '#84ff4e', 75, 240);
          cb.spawnParticle('ring', player.x, player.y, 0, 0, 8, '#8cff4e', 0.36, 62);
          cb.emitEvent({ type: 'venom_splash' });
        }
        break;
      }
    }
  }
}
