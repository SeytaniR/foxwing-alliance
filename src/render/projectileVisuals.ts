import type { Graphics } from 'pixi.js';
import type { PooledProjectile } from '../core/simTypes';

/**
 * 3-tier bullet-hell projectile renderer for unambiguous combat readability:
 * 1. Allied NPC (`pr.allyShot`): calm translucent Mint-Cyan so safe volleys recede visually.
 * 2. Hostile Enemy (`!pr.fromPlayer && !pr.allyShot`): high-contrast Crimson with dark outer rim + bright core.
 * 3. Player (`pr.fromPlayer && !pr.allyShot`): crisp warm Gold/Amber & bright Electric Cyan.
 */
export function drawAirProjectile(pg: Graphics, pr: PooledProjectile): void {
  const ca = Math.cos(pr.angle);
  const sa = Math.sin(pr.angle);

  if (pr.allyShot) {
    if (pr.kind === 'flamer' || pr.kind === 'flame') {
      const u = pr.life / pr.maxLife;
      const fa = Math.max(0, 1 - u);
      pg.circle(pr.x, pr.y, pr.radius * 0.96).fill({ color: 0x3adcc8, alpha: fa * 0.24 });
      pg.circle(pr.x, pr.y, pr.radius * 0.48).fill({ color: 0xc2fff4, alpha: fa * 0.36 });
    } else if (pr.kind === 'lightning') {
      pg.circle(pr.x, pr.y, 4.8).fill({ color: 0x52f2d8, alpha: 0.42 });
      pg.circle(pr.x, pr.y, 2.1).fill({ color: 0xdffef8, alpha: 0.56 });
    } else if (pr.kind === 'heavy' || pr.kind === 'shell') {
      pg.circle(pr.x, pr.y, 6.2).fill({ color: 0x3adcc8, alpha: 0.32 });
      pg.circle(pr.x, pr.y, 3.4).fill({ color: 0xa6fff0, alpha: 0.52 });
    } else if (pr.kind === 'missile') {
      pg.circle(pr.x, pr.y, 4.6).fill({ color: 0x42e0c8, alpha: 0.42 }).stroke({ width: 1.1, color: 0xc6fff4, alpha: 0.5 });
    } else {
      pg.moveTo(pr.x - ca * 11, pr.y - sa * 11).lineTo(pr.x, pr.y).stroke({ width: 2.3, color: 0x62f4e2, alpha: 0.44 });
      pg.circle(pr.x, pr.y, 1.8).fill({ color: 0xe6fffb, alpha: 0.52 });
    }
    return;
  }

  if (pr.fromPlayer) {
    if (pr.kind === 'lightning') {
      pg.circle(pr.x, pr.y, 7).fill({ color: 0x70f4ff, alpha: 0.85 });
      pg.circle(pr.x, pr.y, 3.2).fill({ color: 0xffffff });
    } else if (pr.kind === 'heavy') {
      pg.circle(pr.x, pr.y, 8).fill({ color: 0xff9232, alpha: 0.5 });
      pg.circle(pr.x, pr.y, 5).fill({ color: 0xfff4be });
    } else if (pr.kind === 'missile') {
      pg.circle(pr.x, pr.y, 5.5).fill({ color: 0xffb85c }).stroke({ width: 1.5, color: 0xd96a1c });
    } else if (pr.kind === 'flamer' || pr.kind === 'flame') {
      const u = pr.life / pr.maxLife;
      const fa = Math.max(0, 1 - u);
      pg.circle(pr.x, pr.y, pr.radius * 1.2).fill({ color: u > 0.62 ? 0xd94818 : 0xff8c20, alpha: fa * 0.58 });
      pg.circle(pr.x, pr.y, pr.radius * 0.62).fill({ color: u < 0.28 ? 0xfff4b0 : 0xffd04a, alpha: fa * 0.8 });
    } else if (pr.kind === 'arc_pulse') {
      pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0x5ee0ff, alpha: Math.max(0, 1 - pr.life / pr.maxLife) * 0.65 });
    } else if (pr.kind === 'mine') {
      pg.circle(pr.x, pr.y, 24).stroke({ width: 1.2, color: 0xffa838, alpha: 0.35 });
      pg.circle(pr.x, pr.y, 9).fill({ color: 0x2c343a }).stroke({ width: 1.5, color: 0xffc84a });
    } else {
      pg.moveTo(pr.x - ca * 12, pr.y - sa * 12).lineTo(pr.x, pr.y).stroke({ width: 3.4, color: 0xffd268 });
    }
    return;
  }

  // Hostile enemy projectiles — high-contrast dark outer rim + bright crimson danger aura + hot core
  if (pr.kind === 'flamer' || pr.kind === 'flame') {
    const u = pr.life / pr.maxLife;
    const fa = Math.max(0, 1 - u);
    pg.circle(pr.x, pr.y, pr.radius * 1.25).fill({ color: 0x2b040c, alpha: fa * 0.45 });
    pg.circle(pr.x, pr.y, pr.radius * 1.12).fill({ color: 0xe6183a, alpha: fa * 0.72 }).stroke({ width: 1.6, color: 0xff3b52, alpha: fa * 0.85 });
    pg.circle(pr.x, pr.y, pr.radius * 0.56).fill({ color: u < 0.3 ? 0xfff4c2 : 0xff7048, alpha: fa * 0.9 });
  } else if (pr.kind === 'lightning') {
    pg.circle(pr.x, pr.y, 9).fill({ color: 0x2b0416, alpha: 0.62 });
    pg.circle(pr.x, pr.y, 6.8).fill({ color: 0xff1e6c, alpha: 0.88 }).stroke({ width: 1.8, color: 0xff80b5, alpha: 0.9 });
    pg.circle(pr.x, pr.y, 2.8).fill({ color: 0xfff8de });
  } else if (pr.kind === 'missile') {
    pg.circle(pr.x, pr.y, 8).fill({ color: 0x24040a, alpha: 0.65 });
    pg.circle(pr.x, pr.y, 6).fill({ color: 0xff2240 }).stroke({ width: 1.8, color: 0xffe48a });
    pg.circle(pr.x, pr.y, 2.6).fill({ color: 0xfff8e0 });
  } else if (pr.kind === 'shell' || pr.kind === 'heavy') {
    pg.circle(pr.x, pr.y, pr.radius * 1.72).fill({ color: 0x24040a, alpha: 0.58 });
    pg.circle(pr.x, pr.y, pr.radius * 1.4).fill({ color: 0xff2240, alpha: 0.55 });
    pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0x3b0a12 }).stroke({ width: 2.2, color: 0xff4658 });
    pg.circle(pr.x, pr.y, pr.radius * 0.42).fill({ color: 0xfff6d2 });
  } else if (pr.kind === 'curved') {
    pg.circle(pr.x, pr.y, pr.radius * 1.68).fill({ color: 0x24040a, alpha: 0.55 });
    pg.circle(pr.x, pr.y, pr.radius * 1.15).fill({ color: 0xff2a46 }).stroke({ width: 1.8, color: 0xfff0aa });
    pg.circle(pr.x, pr.y, pr.radius * 0.42).fill({ color: 0xffffff });
  } else if (pr.kind === 'shrapnel') {
    pg.moveTo(pr.x + ca * 11, pr.y + sa * 11)
      .lineTo(pr.x + Math.cos(pr.angle + 2.4) * 7, pr.y + Math.sin(pr.angle + 2.4) * 7)
      .lineTo(pr.x + Math.cos(pr.angle - 2.4) * 7, pr.y + Math.sin(pr.angle - 2.4) * 7)
      .closePath().fill({ color: 0xff2846 }).stroke({ width: 1.8, color: 0x24040a });
  } else {
    pg.circle(pr.x, pr.y, pr.radius * 1.75).fill({ color: 0x24040a, alpha: 0.55 });
    pg.circle(pr.x, pr.y, pr.radius * 1.35).fill({ color: 0xff1e3e, alpha: 0.5 });
    pg.circle(pr.x, pr.y, pr.radius).fill({ color: 0xff364c });
    pg.circle(pr.x, pr.y, pr.radius * 0.44).fill({ color: 0xfff8e2 });
  }
}
