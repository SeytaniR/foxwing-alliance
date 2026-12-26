import { angleDiff, clamp, lerp } from './math';
import { ObjectPool } from './pool';
import { FiniteWorldMap } from './worldGen';
import { COMBAT_BALANCE, WORLD_CONFIG } from '../data/balance';
import { AircraftBuild, ComputedStats, computeAircraftStats } from '../data/modules';
import { getHeroDef, HeroId } from '../data/heroes';
import type { InputCommand } from './netAdapter';
import type { FloatTextItem, PlayerState, PooledEnemy, PooledParticle, PooledProjectile, SimEvent } from './simTypes';
import { findLandSpawn, SimCallbacks, spawnEnemyFromPool, updateEnemies } from './enemySystems';
import { firePlayerWeapons, updateProjectiles } from './combatSystems';

export class GameSimulation {
  readonly enemyPool: ObjectPool<PooledEnemy>;
  readonly projPool: ObjectPool<PooledProjectile>;
  readonly particlePool: ObjectPool<PooledParticle>;
  readonly floats: FloatTextItem[] = [];
  readonly events: SimEvent[] = [];

  readonly world: FiniteWorldMap;
  heroId: HeroId;
  build: AircraftBuild;
  stats: ComputedStats;
  player: PlayerState;
  time = 0;
  private nextEnemyId = 1;
  private spawnTimer = 0.6;
  private readonly cb: SimCallbacks;

  constructor(world: FiniteWorldMap, heroId: HeroId, build: AircraftBuild, posX = 0, posY = 0, pilotLevel = 1, pilotXp = 0, kills = 0, playTimeSec = 0) {
    this.world = world;
    this.heroId = heroId;
    this.build = build;
    this.stats = computeAircraftStats(build, getHeroDef(heroId));

    this.enemyPool = new ObjectPool<PooledEnemy>(12, WORLD_CONFIG.maxActiveEnemies, () => ({
      active: false, id: 0, kind: 'kamikaze', x: 0, y: 0, vx: 0, vy: 0, angle: 0, turretAngle: 0,
      hp: 1, maxHp: 1, pips: 0, maxPips: 0, radius: 16, flash: 0, timer: 0, aimTimer: 0,
      bombCooldown: 0, recoil: 0, state: 0, lockX: 0, lockY: 0, seaPlatform: false,
      phase: 0, sx: 0, sy: 0, cx: 0, cy: 0
    }), (e) => { e.hp = 1; e.flash = 0; e.aimTimer = 0; });

    this.projPool = new ObjectPool<PooledProjectile>(96, WORLD_CONFIG.maxActiveProjectiles, () => ({
      active: false, fromPlayer: true, kind: 'tracer', x: 0, y: 0, x0: 0, y0: 0, tx: 0, ty: 0,
      vx: 0, vy: 0, angle: 0, speed: 0, damage: 1, radius: 4, life: 0, maxLife: 1, z: 1, vz: 0,
      targetId: 0, hitChecked: false, flybyDone: false
    }), (p) => { p.life = 0; p.hitChecked = false; p.flybyDone = false; });

    this.particlePool = new ObjectPool<PooledParticle>(80, WORLD_CONFIG.maxActiveParticles, () => ({
      active: false, kind: 'spark', x: 0, y: 0, x2: 0, y2: 0, vx: 0, vy: 0, size: 3, r1: 0, color: '#ffd478', life: 0, maxLife: 0.3
    }), (p) => { p.life = 0; });

    this.player = {
      id: 1, x: posX, y: posY, angle: -Math.PI * 0.25, speed: this.stats.cruiseSpeed, bank: 0,
      hp: this.stats.maxHp, maxHp: this.stats.maxHp, shield: this.stats.maxShield, maxShield: this.stats.maxShield,
      shieldDelay: 0, boostFuel: 1, boosting: false, boostHeat: 0,
      dashTimer: 0, dashCooldown: 0, special: 25, specialActive: 0, skill1Cd: 0, skill2Cd: 0,
      invuln: 0.8, flash: 0, poisonTimer: 0, poisonTick: 0, poisonDps: 4,
      fireCd: 0, sideCd: 0.3, flamerCd: 0, rearCd: 0, mineCd: 0.9, trailCd: 0,
      turretAngle: Math.PI * 0.75, turretLocalAngle: Math.PI,
      godMode: false, borderWarn: false, pilotLevel, pilotXp, kills, playTimeSec
    };

    this.cb = {
      emitEvent: (e) => { this.events.push(e); },
      spawnParticle: (kind, x, y, vx, vy, size, color, maxLife, r1 = 0, x2 = 0, y2 = 0) => {
        const pt = this.particlePool.acquire();
        if (!pt) return;
        pt.kind = kind; pt.x = x; pt.y = y; pt.x2 = x2; pt.y2 = y2;
        pt.vx = vx; pt.vy = vy; pt.size = size; pt.r1 = r1; pt.color = color; pt.maxLife = maxLife;
      },
      spawnExplosion: (x, y, scale, ground = false) => {
        this.cb.spawnParticle('ring', x, y, 0, 0, 8 * scale, '#ffd882', 0.38, 68 * scale);
        const n = Math.min(8, Math.round(6 * scale));
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (30 + Math.random() * 90) * scale;
          this.cb.spawnParticle('fire', x, y, Math.cos(a) * sp, Math.sin(a) * sp, (9 + Math.random() * 10) * scale, '#ff9836', 0.36);
        }
        this.events.push({ type: 'boom', scale, ground });
        this.events.push({ type: 'shake', mag: 4.5 * scale, dur: 0.18 });
      },
      spawnFloat: (x, y, text, color) => {
        if (this.floats.length > 18) this.floats.shift();
        this.floats.push({ x: x + (Math.random() - 0.5) * 14, y, vy: -36, text, color, life: 0, maxLife: 0.52 });
      },
      damagePlayer: (dmg, poisonDps) => this.damagePlayer(dmg, poisonDps)
    };

    this.spawnInitialWave();
  }

  applyBuild(build: AircraftBuild, heroId: HeroId = this.heroId): void {
    this.heroId = heroId;
    this.build = build;
    this.stats = computeAircraftStats(build, getHeroDef(heroId));
    this.player.maxHp = this.stats.maxHp;
    this.player.hp = this.stats.maxHp;
    this.player.maxShield = this.stats.maxShield;
    this.player.shield = this.stats.maxShield;
  }

  respawn(): void {
    this.player.hp = this.player.maxHp;
    this.player.shield = this.player.maxShield;
    this.player.invuln = 1.4;
    this.player.poisonTimer = 0;
    this.player.boostFuel = 1;
    this.projPool.releaseAll();
  }

  spawnInitialWave(): void {
    for (let i = 0; i < 2; i++) this.spawnAaTurret(i === 0 ? 250 : 390);
    this.spawnKind('kamikaze');
    this.spawnKind('kamikaze');
  }

  spawnAaTurret(dist = 340): void {
    const spot = findLandSpawn(this.world, this.player.x, this.player.y, this.player.angle + (Math.random() - 0.5) * 1.4, dist);
    spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, 'aa_turret', spot.x, spot.y, 0, spot.sea);
  }

  spawnKind(kind: PooledEnemy['kind']): void {
    if (kind === 'aa_turret') { this.spawnAaTurret(300); return; }
    const a = this.player.angle + (Math.random() - 0.5) * 1.8;
    const d = kind === 'crab' || kind === 'centipede' ? 420 : 370;
    spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, kind, this.player.x + Math.cos(a) * d, this.player.y + Math.sin(a) * d, a + Math.PI);
  }

  clearEnemies(): void {
    this.enemyPool.releaseAll();
    this.projPool.releaseAll();
  }

  private damagePlayer(dmg: number, poisonDps?: number): void {
    const p = this.player;
    if (p.godMode || p.invuln > 0 || p.hp <= 0) return;
    p.shieldDelay = 4.5;
    let rem = dmg;
    let hitShield = false;
    if (p.shield > 0) {
      hitShield = true;
      const abs = Math.min(p.shield, rem);
      p.shield -= abs;
      rem -= abs;
      this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#78f4ff', 0.25, 48);
    }
    if (rem > 0) p.hp = Math.max(0, p.hp - rem);
    if (poisonDps) {
      p.poisonTimer = COMBAT_BALANCE.centipedePoisonDuration;
      p.poisonDps = Math.max(1, Math.round(poisonDps * (1 - this.stats.poisonResist)));
      if (p.poisonTick <= 0) p.poisonTick = 0.9;
    }
    p.invuln = 0.58;
    p.flash = 0.85;
    if (this.stats.shockOnHit) {
      this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#76f2ff', 0.34, 150);
    }
    this.events.push({ type: 'hit_player', shield: hitShield && rem === 0 });
    this.events.push({ type: 'shake', mag: hitShield ? 3.0 : 6.5, dur: 0.2 });
    if (p.hp <= 0) this.cb.spawnExplosion(p.x, p.y, 1.4);
  }

  private onKill = (x: number, y: number, xp: number): void => {
    const p = this.player;
    p.kills++;
    p.pilotXp += xp;
    p.special = Math.min(COMBAT_BALANCE.specialMax, p.special + COMBAT_BALANCE.specialGainKill);
    const req = 100 + (p.pilotLevel - 1) * 65;
    if (p.pilotXp >= req) { p.pilotXp -= req; p.pilotLevel++; }
    this.cb.spawnFloat(x, y - 22, `+${xp} XP`, '#a6ff8c');
  };

  step(dt: number, cmd: InputCommand): void {
    this.time += dt;
    const p = this.player;
    if (p.hp > 0) p.playTimeSec += dt;
    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt * 5);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.specialActive = Math.max(0, p.specialActive - dt);
    p.skill1Cd = Math.max(0, p.skill1Cd - dt);
    p.skill2Cd = Math.max(0, p.skill2Cd - dt);

    if (p.hp > 0) {
      // Shield regen
      if (p.maxShield > 0) {
        if (p.shieldDelay > 0) p.shieldDelay = Math.max(0, p.shieldDelay - dt);
        else p.shield = Math.min(p.maxShield, p.shield + dt * 10);
      }
      // Poison DoT
      if (p.poisonTimer > 0) {
        p.poisonTimer = Math.max(0, p.poisonTimer - dt);
        p.poisonTick -= dt;
        if (p.poisonTick <= 0 && !p.godMode) {
          p.poisonTick = 1;
          p.hp = Math.max(0, p.hp - p.poisonDps);
        }
      }
      // Trigger Dash / Special / Skill hooks
      if (cmd.dash && p.dashCooldown <= 0) {
        p.dashTimer = COMBAT_BALANCE.dashDuration;
        p.dashCooldown = COMBAT_BALANCE.dashCooldown;
        p.invuln = Math.max(p.invuln, COMBAT_BALANCE.dashInvuln);
        this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 12, '#fff0b2', 0.25, 44);
        this.events.push({ type: 'dash' });
      }
      if (cmd.special && p.special >= COMBAT_BALANCE.specialMax) {
        p.special = 0;
        p.specialActive = COMBAT_BALANCE.specialDuration;
        this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#ffd85e', 0.55, 290);
        for (const e of this.enemyPool.items) {
          if (e.active && Math.hypot(e.x - p.x, e.y - p.y) < 310) {
            e.hp -= e.kind === 'aa_turret' ? 1 : 90;
            e.flash = 1;
            if (e.kind === 'aa_turret') { e.pips -= 1; if (e.pips <= 0) { this.onKill(e.x, e.y, 45); this.enemyPool.release(e); } }
            else if (e.hp <= 0) { this.onKill(e.x, e.y, 25); this.enemyPool.release(e); }
          }
        }
        this.events.push({ type: 'special' });
        this.events.push({ type: 'shake', mag: 8, dur: 0.35 });
      }
      if (cmd.skill1 && p.skill1Cd <= 0) p.skill1Cd = COMBAT_BALANCE.skill1Cooldown;
      if (cmd.skill2 && p.skill2Cd <= 0) p.skill2Cd = COMBAT_BALANCE.skill2Cooldown;

      // Steering (plane NEVER stops mid-air; continues straight on last heading!)
      const maxTurn = p.boosting ? this.stats.turnRate * 0.85 : this.stats.turnRate;
      let turn = 0;
      if (cmd.hasDir) {
        const diff = angleDiff(p.angle, Math.atan2(cmd.dirY, cmd.dirX));
        turn = clamp(diff * 6.5, -maxTurn, maxTurn);
      }
      p.angle += turn * dt;
      p.bank = lerp(p.bank, clamp(turn / maxTurn, -1, 1), Math.min(1, dt * 10));

      // Boost fuel
      const wantBoost = cmd.boost && (p.boostFuel > 0.04 || (p.boosting && p.boostFuel > 0));
      p.boosting = wantBoost;
      p.boostFuel = wantBoost
        ? Math.max(0, p.boostFuel - dt * this.stats.boostDrain)
        : Math.min(1, p.boostFuel + dt * this.stats.boostRegen);
      p.boostHeat = lerp(p.boostHeat, wantBoost ? 1 : 0, Math.min(1, dt * 9));

      const baseSpd = p.boosting ? this.stats.boostSpeed : Math.max(this.stats.minSpeed, this.stats.cruiseSpeed * (cmd.hasDir ? clamp(0.72 + cmd.magnitude * 0.3, 0.7, 1.05) : 1));
      const targetSpd = p.dashTimer > 0 ? this.stats.cruiseSpeed * COMBAT_BALANCE.dashSpeedMult : baseSpd;
      p.speed = lerp(p.speed, targetSpd, Math.min(1, dt * 8));
      p.x += Math.cos(p.angle) * p.speed * dt;
      p.y += Math.sin(p.angle) * p.speed * dt;

      // Soft finite border of the 20-min archipelago
      const limit = this.world.halfSize - 600;
      p.borderWarn = Math.abs(p.x) > limit - 2500 || Math.abs(p.y) > limit - 2500;
      if (Math.abs(p.x) > limit || Math.abs(p.y) > limit) {
        p.x = clamp(p.x, -limit, limit);
        p.y = clamp(p.y, -limit, limit);
        p.angle = Math.atan2(-p.y, -p.x);
      }

      // Passive trickle into special bar
      p.special = Math.min(COMBAT_BALANCE.specialMax, p.special + dt * 2.4);
    }

    // Gentle open-world pool spawner (no debug buttons needed!)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemyPool.activeCount < 7 && p.hp > 0) {
      this.spawnTimer = 3.2;
      const roll = Math.random();
      if (roll < 0.42) this.spawnAaTurret(420);
      else if (roll < 0.86) this.spawnKind('kamikaze');
      else this.spawnKind(Math.random() < 0.5 ? 'crab' : 'centipede');
    }

    firePlayerWeapons(dt, p, this.build, this.stats, this.enemyPool, this.projPool, this.cb);
    updateEnemies(dt, p, this.enemyPool, this.projPool, this.cb, this.onKill);
    updateProjectiles(dt, p, this.stats.hitboxRadius, this.enemyPool, this.projPool, this.cb, this.onKill);

    for (const pt of this.particlePool.items) {
      if (!pt.active) continue;
      pt.life += dt;
      if (pt.life >= pt.maxLife) { this.particlePool.release(pt); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.kind === 'smoke') pt.size += dt * 11;
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life += dt; f.y += f.vy * dt; f.vy *= 0.92;
      if (f.life >= f.maxLife) this.floats.splice(i, 1);
    }
  }
}
