import { angleDiff, clamp, lerp } from './math';
import { ObjectPool } from './pool';
import { FiniteWorldMap } from './worldGen';
import { COMBAT_BALANCE, pilotXpForNextLevel, WORLD_CONFIG } from '../data/balance';
import { AircraftBuild, ComputedStats, computeAircraftStats, migrateAircraftBuild } from '../data/modules';
import { getHeroDef, HeroId } from '../data/heroes';
import type { InputCommand } from './netAdapter';
import type { FloatTextItem, GroundRuin, PlayerState, PooledEnemy, PooledParticle, PooledProjectile, SimEvent } from './simTypes';
import { createEmptyEnemy, findDryLandSpawn, isDryLand, resetEnemy, SimCallbacks, spawnEnemyFromPool, updateEnemies } from './enemySystems';
import { firePlayerWeapons, updateProjectiles } from './combatSystems';
import { createSkillRuntimeState, getSkillModifiers, resetSkillRuntimeState } from './skillTypes';
import { activatePilotSkill, SkillContext } from './skillActions';
import { absorbSkillDamage, updateSkillSystems } from './skillSystems';
import { activateUltimate } from './ultimateActions';
import { updateUltimateSystems } from './ultimateSystems';
import { computeEnemyScaling, getRingDef, getZoneAt, toRomanTier } from '../data/worldZones';
import { createPoiState, PoiSystemState, updatePoiSystem } from './poiSystem';
import { createAscensionState, updateAscensionAndBeacons } from './ascensionSystem';
import { clearWeatherHazards, createWeatherState, updateWeatherSystem, WeatherState } from './weatherSystem';
import { createRecallState, DockContext, getDockContext, interruptRecall, toggleRecall, updateRecall } from './dockingSystem';
import { clearBossHazards, createBossHazardState, updateBossHazards } from './bossHazardPool';
import { createSortieStats, recordSortieStep, resetSortieAtBase, stepPlayerDeath, triggerPilotLevelUpFx } from './sortieStats';
import { computeSquadRelationBuffs, createEncounterState, findNearestHostilePilot, getAlliedPilots, onPlayerReturnToBase, recordAllyCombatKill, resetEncounters, spawnPilotEncounter, updateEncounters } from './encounterSystem';
import { createInitialInventory, type InventoryState } from '../data/items';
import { cycleEquippedAmmo, rollEnemyLootDrops, useWeldingKit, wearModulesOnHit } from './inventorySystem';
import { createMiningState } from './miningTypes';
import { failActiveMiningMission, updateMiningSystem } from './miningSystem';
import { hasActiveBossOrMega } from './enemyHelpers';
import { ENEMY_ARCHETYPES, isGroundEnemy } from '../data/enemies';
import { createMetaState, MetaMissionState, recordMetaKill } from '../data/metaMissions';
import { grantAirshipVaultLoot, spawnVaultAirship, updateAirshipSystems } from './bossAirshipSystem';
import { checkVeilBaseReturn, createVeilState, recordVeilPlayerBossDmg, updateVeilSystem } from './veilSystem';
import { createDossierState, discoverDossier, DossierState, scanDossierEncounters } from './dossierSystem';
import { t } from '../i18n';

export class GameSimulation {
  readonly enemyPool: ObjectPool<PooledEnemy>; readonly projPool: ObjectPool<PooledProjectile>; readonly particlePool: ObjectPool<PooledParticle>;
  readonly skills = createSkillRuntimeState(); readonly ascension = createAscensionState(); readonly weather: WeatherState; readonly recall = createRecallState(); readonly bossHazards = createBossHazardState();
  readonly sortie = createSortieStats(); readonly encounters = createEncounterState(); readonly mining = createMiningState(); readonly veil = createVeilState(); readonly inventory: InventoryState; readonly meta: MetaMissionState; readonly dossier: DossierState; readonly ruins: GroundRuin[] = []; readonly floats: FloatTextItem[] = []; readonly events: SimEvent[] = []; readonly world: FiniteWorldMap;
  heroId: HeroId; build: AircraftBuild; talents: Record<string, number>; relationships: Record<string, number>; stats: ComputedStats; player: PlayerState;
  worldTier: number; pois: PoiSystemState; introSeen: boolean; time = 0; lensFlashAlpha = 0;
  private nextEnemyId = 1; private spawnTimer = 0.9; private readonly cb: SimCallbacks;
  constructor(
    world: FiniteWorldMap, heroId: HeroId, build: AircraftBuild, posX = 0, posY = 0,
    pilotLevel = 1, pilotXp = 0, kills = 0, playTimeSec = 0, rivets = 0,
    talents: Record<string, number> = {}, worldTier = 1, clearedPoiIds: string[] = [],
    dayProgress = 0.35, weatherKind: import('../data/weather').WeatherKind = 'clear', relationships: Record<string, number> = {},
    savedInventory?: Partial<InventoryState>, metaInit?: { kills?: Record<string, number>; claimed?: Record<string, number>; introSeen?: boolean; dossierDiscovered?: Record<string, number>; dossierClaimed?: Record<string, boolean> }
  ) {
    this.world = world; this.heroId = heroId; this.build = migrateAircraftBuild(build); this.talents = { ...talents }; this.relationships = { ...relationships }; this.inventory = createInitialInventory(savedInventory);
    this.meta = createMetaState(metaInit?.kills, metaInit?.claimed); this.dossier = createDossierState(metaInit?.dossierDiscovered, metaInit?.dossierClaimed, metaInit?.kills); this.introSeen = metaInit?.introSeen ?? true;
    this.worldTier = Math.max(1, Math.floor(worldTier));
    this.pois = createPoiState(world.seed, this.worldTier, clearedPoiIds, world);
    this.weather = createWeatherState(dayProgress, weatherKind);
    this.stats = computeAircraftStats(build, getHeroDef(heroId), this.talents);

    this.enemyPool = new ObjectPool<PooledEnemy>(16, WORLD_CONFIG.maxActiveEnemies, createEmptyEnemy, resetEnemy);
    this.projPool = new ObjectPool<PooledProjectile>(96, WORLD_CONFIG.maxActiveProjectiles, () => ({
      active: false, fromPlayer: true, allyShot: false, kind: 'tracer', x: 0, y: 0, x0: 0, y0: 0, tx: 0, ty: 0,
      vx: 0, vy: 0, angle: 0, speed: 0, damage: 1, radius: 4, life: 0, maxLife: 1, z: 1, vz: 0, targetId: 0, hitChecked: false, flybyDone: false
    }), (p) => { p.life = 0; p.hitChecked = false; p.flybyDone = false; p.allyShot = false; });
    this.particlePool = new ObjectPool<PooledParticle>(80, WORLD_CONFIG.maxActiveParticles, () => ({
      active: false, kind: 'spark', x: 0, y: 0, x2: 0, y2: 0, vx: 0, vy: 0, size: 3, r1: 0, color: '#ffd478', life: 0, maxLife: 0.3
    }), (p) => { p.life = 0; });

    this.player = {
      id: 1, x: posX, y: posY, angle: -Math.PI * 0.25, speed: this.stats.cruiseSpeed, bank: 0,
      hp: this.stats.maxHp, maxHp: this.stats.maxHp, shield: this.stats.maxShield, maxShield: this.stats.maxShield,
      shieldDelay: 0, boostFuel: 1, boosting: false, boostHeat: 0, dashTimer: 0, dashCooldown: 0,
      special: 25, specialActive: 0, skill1Cd: 0, skill2Cd: 0, invuln: 0.8, flash: 0,
      poisonTimer: 0, poisonTick: 0, poisonDps: 4, honeySlowTimer: 0, levelUpTimer: 0, hooked: false, kbVx: 0, kbVy: 0,
      fireCd: 0, sideCd: 0.3, flamerCd: 0, rearCd: 0, mineCd: 0.9, trailCd: 0,
      turretAngle: Math.PI * 0.75, turretLocalAngle: Math.PI,
      godMode: false, borderWarn: false, pilotLevel, pilotXp, rivets, kills, playTimeSec,
      deathTimer: 0, deathStarted: false, deathExploded: false, deathSpin: 0, deathSmokeCd: 0
    };

    this.cb = {
      emitEvent: (e) => { this.events.push(e); },
      spawnParticle: (kind, x, y, vx, vy, size, color, maxLife, r1 = 0, x2 = 0, y2 = 0) => {
        const pt = this.particlePool.acquire(); if (!pt) return;
        pt.kind = kind; pt.x = x; pt.y = y; pt.x2 = x2; pt.y2 = y2; pt.vx = vx; pt.vy = vy; pt.size = size; pt.r1 = r1; pt.color = color; pt.maxLife = maxLife;
      },
      spawnExplosion: (x, y, scale, ground = false) => {
        this.cb.spawnParticle('ring', x, y, 0, 0, 8 * scale, '#ffd882', 0.38, 68 * scale);
        const n = Math.min(8, Math.round(6 * scale));
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2; const sp = (30 + Math.random() * 90) * scale;
          this.cb.spawnParticle('fire', x, y, Math.cos(a) * sp, Math.sin(a) * sp, (9 + Math.random() * 10) * scale, '#ff9836', 0.36);
        }
        this.events.push({ type: 'boom', scale, ground }, { type: 'shake', mag: 4.5 * scale, dur: 0.18 });
      },
      spawnFloat: (x, y, text, color) => {
        if (this.floats.length > 18) this.floats.shift();
        this.floats.push({ x: x + (Math.random() - 0.5) * 14, y, vy: -36, text, color, life: 0, maxLife: 0.58 });
      },
      damagePlayer: (dmg, poisonDps) => this.damagePlayer(dmg, poisonDps),
      applyKnockback: (vx, vy) => { const k = 1 - this.stats.kbResist; this.player.kbVx += vx * k; this.player.kbVy += vy * k; },
      spawnRuin: (x, y, seaPlatform) => { this.ruins.push({ x, y, rot: Math.random() * Math.PI * 2, life: 0, maxLife: 18, smokeTimer: 0.1, seaPlatform }); },
      addLensFlash: (a) => { this.lensFlashAlpha = Math.max(this.lensFlashAlpha, a); },
      recordDamageDealt: (amt) => { this.sortie.damageDealt += Math.max(0, Math.round(amt)); if (this.veil.active && this.veil.mode === 'global_boss') recordVeilPlayerBossDmg(this, amt); }
    };
    this.spawnInitialWave();
  }

  recomputeStats(healDelta = true): void {
    const p = this.player; const oldMaxHp = p.maxHp; const oldMaxSh = p.maxShield;
    this.stats = computeAircraftStats(this.build, getHeroDef(this.heroId), this.talents);
    p.maxHp = this.stats.maxHp; p.maxShield = this.stats.maxShield;
    p.hp = clamp(healDelta ? p.hp + Math.max(0, p.maxHp - oldMaxHp) : p.hp, p.hp > 0 ? 1 : 0, p.maxHp);
    p.shield = clamp(healDelta ? p.shield + Math.max(0, p.maxShield - oldMaxSh) : p.shield, 0, p.maxShield);
  }

  applyBuild(build: AircraftBuild, heroId: HeroId = this.heroId): void {
    this.heroId = heroId; this.build = build;
    this.stats = computeAircraftStats(build, getHeroDef(heroId), this.talents);
    this.player.maxHp = this.stats.maxHp; this.player.hp = this.stats.maxHp;
    this.player.maxShield = this.stats.maxShield; this.player.shield = this.stats.maxShield;
  }

  private skillCtx(): SkillContext { return { heroId: this.heroId, player: this.player, stats: this.stats, skills: this.skills, enemyPool: this.enemyPool, projPool: this.projPool, cb: this.cb, onKill: this.onKill }; }
  respawn(): void {
    if (this.mining.mission) failActiveMiningMission(this, 'mining.failed_dead');
    this.clearEnemies(); clearWeatherHazards(this.weather); resetEncounters(this.encounters);
    this.ascension.active = false; this.ascension.bossId = 0; this.ascension.phase2Summoned = false;
    this.recall.active = false; this.recall.timer = 0; resetSkillRuntimeState(this.skills);
    resetSortieAtBase(this.player, this.sortie, this.stats.cruiseSpeed, this.cb);
  }
  spawnEncounter(clan: 'same' | 'enemy', count = 1, aiLevel?: import('../data/pilotAiProfiles').AiLevel, forceHostile = false): void { spawnPilotEncounter(this.encounters, this.heroId, this.player, this.worldTier, { forceClan: clan, count, dist: forceHostile ? 420 : 270, aiLevel, forceHostile }, this.cb, this.relationships); }
  useWeldKit(): boolean { const r = useWeldingKit(this.inventory, this.player, this.build, this.getDockContext().kind === 'base', this.cb, this.veil.active); if (r.crossedRepair) this.recomputeStats(false); return r.used; }
  cycleAmmo(): void { cycleEquippedAmmo(this.inventory); this.events.push({ type: 'skill_fx', fx: 'tactical' }); }
  getDockContext(): DockContext { return getDockContext(this.player, this.pois); }
  toggleRecall(): boolean { if (this.mining.mission) { this.cb.spawnFloat(this.player.x, this.player.y - 38, t('mining.recall_blocked'), '#ff8a58'); return false; } return toggleRecall(this.recall, this.player, this.cb); }
  teleportTo(x: number, y: number, label: string): void {
    if (this.mining.mission) failActiveMiningMission(this, 'mining.failed_left');
    this.clearEnemies(); const p = this.player; p.x = x; p.y = y; p.invuln = 1.6; p.kbVx = 0; p.kbVy = 0; p.hooked = false; p.honeySlowTimer = 0;
    if (x === 0 && y === 0) onPlayerReturnToBase(this.encounters, this.cb, true, this.heroId, this.relationships); else for (const n of this.encounters.pilots) if (n.stance === 'ally') { n.x = x + (Math.random() - 0.5) * 140; n.y = y + (Math.random() - 0.5) * 140; }
    this.ascension.active = false; this.ascension.bossId = 0; this.recall.active = false; this.recall.timer = 0; clearWeatherHazards(this.weather); clearBossHazards(this.bossHazards);
    this.cb.spawnParticle('ring', x, y, 0, 0, 14, '#58ffd2', 0.45, 160); this.cb.spawnFloat(x, y - 38, t('world.warped', { name: label }), '#7affdf'); this.events.push({ type: 'dash' });
  }
  startAscensionTrial(): boolean {
    if (this.ascension.active || this.player.hp <= 0) return false;
    this.clearEnemies(); const p = this.player; const sx = p.x + Math.cos(p.angle) * 520; const sy = p.y + Math.sin(p.angle) * 520;
    const sc = computeEnemyScaling(sx, sy, this.worldTier, ''); sc.isSupreme = true;
    const boss = spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, 'crab', sx, sy, p.angle + Math.PI, false, sx, sy, sc); if (!boss) return false;
    this.ascension.active = true; this.ascension.bossId = boss.id; this.ascension.phase2Summoned = false;
    this.cb.spawnFloat(p.x, p.y - 44, t('world.boss_name'), '#ffd84c'); this.events.push({ type: 'special' }, { type: 'shake', mag: 8, dur: 0.35 }); return true;
  }
  ascendWorldTier(): void { this.worldTier += 1; this.clearEnemies(); this.pois = createPoiState(this.world.seed, this.worldTier, [], this.world); this.cb.spawnFloat(this.player.x, this.player.y - 44, t('world.ascended_toast', { t: toRomanTier(this.worldTier) }), '#ffe066'); this.events.push({ type: 'special' }, { type: 'shake', mag: 7, dur: 0.3 }); }
  spawnInitialWave(): void { const a = this.player.angle; this.spawnEnemyAt('aa_turret', Math.cos(a) * 1080, Math.sin(a) * 1080, ''); this.spawnEnemyAt('kamikaze', Math.cos(a + 0.35) * 1140, Math.sin(a + 0.35) * 1140, ''); }
  spawnEnemyAt(kind: PooledEnemy['kind'], x: number, y: number, poiId = ''): PooledEnemy | null { if (!poiId.startsWith('mining_raid:') && isGroundEnemy(kind)) { const pad = kind === 'colossus' ? 76 : 28; if (!isDryLand(this.world, x, y, pad)) { const sp = findDryLandSpawn(this.world, x, y, 0, this.enemyPool, this.ruins, 80, pad, 560); if (sp) { x = sp.x; y = sp.y; } else kind = kind === 'colossus' ? 'crab' : 'kamikaze'; } } const sc = computeEnemyScaling(x, y, this.worldTier, poiId); const ang = Math.atan2(this.player.y - y, this.player.x - x); const ad = kind === 'kamikaze' ? 190 : 0; return spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, kind, x, y, ang, false, x + Math.cos(ang) * ad, y + Math.sin(ang) * ad, sc); }
  spawnMiningEnemy(kind: PooledEnemy['kind'], x: number, y: number, poiId: string, tierMult?: { hp: number; dmg: number }): PooledEnemy | null { const sc = computeEnemyScaling(x, y, this.worldTier, poiId); if (tierMult) { sc.hpMult *= tierMult.hp; sc.dmgMult *= tierMult.dmg; } return spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, kind, x, y, Math.atan2(this.player.y - y, this.player.x - x), false, x, y, sc); }
  spawnGroundUnit(kind: 'aa_turret' | 'colossus', dist = 340, wide = false, replaceBoss = false): boolean { const pad = kind === 'colossus' ? 76 : 28; const s = findDryLandSpawn(this.world, this.player.x, this.player.y, this.player.angle + (Math.random() - 0.5) * 1.4, this.enemyPool, this.ruins, dist, pad, wide ? 1800 : 920); if (!s) return false; if (replaceBoss && kind === 'colossus') for (const o of this.enemyPool.items) if (o.active && ENEMY_ARCHETYPES[o.kind].isBoss) this.enemyPool.release(o); return !!spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, kind, s.x, s.y, 0, false, s.x, s.y, computeEnemyScaling(s.x, s.y, this.worldTier)); }
  spawnAaTurret(dist = 340): boolean { return this.spawnGroundUnit('aa_turret', dist); }
  spawnKind(kind: PooledEnemy['kind']): void { if (kind === 'vault_airship') { spawnVaultAirship(this); return; } if (isGroundEnemy(kind)) { if (!this.spawnGroundUnit(kind as 'aa_turret' | 'colossus', kind === 'colossus' ? 380 : 300, true, true)) this.cb.spawnFloat(this.player.x, this.player.y - 38, 'Sem terra firme próxima!', '#ffcc66'); return; } if (ENEMY_ARCHETYPES[kind].isBoss) { for (const o of this.enemyPool.items) if (o.active && ENEMY_ARCHETYPES[o.kind].isBoss) this.enemyPool.release(o); } const a = this.player.angle + (Math.random() - 0.5) * 1.6; const d = kind === 'kamikaze' || kind === 'bee_worker' ? 480 : (kind === 'leviathan' || kind === 'hive_carrier' ? 460 : 440); const sx = this.player.x + Math.cos(a) * d; const sy = this.player.y + Math.sin(a) * d; spawnEnemyFromPool(this.enemyPool, this.nextEnemyId++, kind, sx, sy, a + Math.PI, false, this.player.x + Math.cos(a) * (270 + Math.random() * 80), this.player.y + Math.sin(a) * (270 + Math.random() * 80), computeEnemyScaling(sx, sy, this.worldTier)); }
  clearEnemies(): void {
    this.enemyPool.releaseAll(); this.projPool.releaseAll(); clearBossHazards(this.bossHazards);
    this.ruins.length = 0; this.skills.zones.length = 0; this.skills.radarTargetId = 0;
    this.player.hooked = false; this.lensFlashAlpha = 0;
    if (this.pois?.activePoiId) {
      const q = this.pois.pois.find((x) => x.id === this.pois.activePoiId);
      if (q) { q.active = false; q.wave = 0; q.waveDelay = 0; }
      this.pois.activePoiId = null;
    }
  }

  private damagePlayer(dmg: number, poisonDps?: number): boolean {
    const p = this.player;
    if (p.godMode || p.invuln > 0 || p.hp <= 0) return false;
    let rem = absorbSkillDamage(this.skills, p, dmg, this.cb);
    if (rem <= 0) { p.invuln = 0.25; return false; }
    interruptRecall(this.recall, p, this.cb);
    const sh0 = p.shield; const hp0 = p.hp;
    p.shieldDelay = 4.5; let hitShield = false;
    if (p.shield > 0) {
      hitShield = true; const abs = Math.min(p.shield, rem); p.shield -= abs; rem -= abs;
      this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 20, '#78f4ff', 0.25, 48);
    }
    if (rem > 0) p.hp = Math.max(0, p.hp - rem);
    this.sortie.damageTaken += (sh0 - p.shield) + (hp0 - p.hp);
    if (poisonDps && this.skills.domeTimer <= 0) { p.poisonTimer = COMBAT_BALANCE.centipedePoisonDuration; p.poisonDps = Math.max(1, Math.round(poisonDps * (1 - this.stats.poisonResist))); if (p.poisonTick <= 0) p.poisonTick = 0.9; }
    p.invuln = 0.58; p.flash = 0.85;
    if (this.stats.shockOnHit) this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 16, '#76f2ff', 0.34, 150);
    if (!this.veil.active && wearModulesOnHit(this.build, ((sh0 - p.shield) + (hp0 - p.hp)) / Math.max(1, p.maxHp))) this.recomputeStats(false);
    this.events.push({ type: 'hit_player', shield: hitShield && rem === 0 }, { type: 'shake', mag: hitShield ? 3.0 : 6.5, dur: 0.2 });
    return true;
  }
  grantPilotXp(xp: number): void {
    const p = this.player; if (xp > 0) this.sortie.xpGained += xp; p.pilotXp += xp; let leveled = false;
    while (p.pilotXp >= pilotXpForNextLevel(p.pilotLevel)) { p.pilotXp -= pilotXpForNextLevel(p.pilotLevel); p.pilotLevel++; this.sortie.levelsGained++; leveled = true; }
    if (leveled) triggerPilotLevelUpFx(p, this.cb);
  }
  private onKill = (x: number, y: number, xp: number, rivets = 0, isBoss = false, isMega = false, kind?: PooledEnemy['kind']): void => {
    const p = this.player; const gain = Math.max(1, Math.round(xp * this.stats.xpMult));
    p.kills++; this.sortie.kills++; if (isBoss) { this.sortie.bossKills++; if (kind === 'vault_airship') grantAirshipVaultLoot(this.inventory, p, getZoneAt(x, y, this.worldTier).ring, this.worldTier, x, y, this.cb); else rollEnemyLootDrops(isMega ? 'mega_boss' : 'boss', this.inventory, x, y, this.cb); }
    if (kind) { discoverDossier(this, `enemy:${kind}`); if (recordMetaKill(this.meta, kind)) this.events.push({ type: 'skill_fx', fx: 'tactical' }); }
    recordAllyCombatKill(this.encounters, this.relationships, this.heroId);
    if (rivets > 0) { p.rivets += rivets; this.sortie.rivetsEarned += rivets; }
    this.grantPilotXp(gain);
    p.special = Math.min(COMBAT_BALANCE.specialMax, p.special + COMBAT_BALANCE.specialGainKill * this.stats.specialGainMult);
    this.cb.spawnFloat(x, y - 22, rivets > 0 ? `+${gain} XP +${rivets}` : `+${gain} XP`, '#a6ff8c');
  };

  step(dt: number, cmd: InputCommand): void {
    this.time += dt; this.lensFlashAlpha = Math.max(0, this.lensFlashAlpha - dt * 1.8); this.inventory.weldCooldown = Math.max(0, this.inventory.weldCooldown - dt);
    if (this.veil.active) { updateVeilSystem(dt, this, cmd, this.cb, this.skillCtx(), this.onKill); return; }
    checkVeilBaseReturn(this, dt);
    if (this.meta.lastToast) { this.meta.lastToast.ttl -= dt; if (this.meta.lastToast.ttl <= 0) this.meta.lastToast = null; }
    scanDossierEncounters(this, dt);
    const p = this.player; const relBuff = computeSquadRelationBuffs(this.relationships, this.heroId, getAlliedPilots(this.encounters));
    if (p.hp > 0) { p.playTimeSec += dt; recordSortieStep(this.sortie, dt, p.x, p.y); } else stepPlayerDeath(dt, p, this.cb);
    p.invuln = Math.max(0, p.invuln - dt); p.flash = Math.max(0, p.flash - dt * 5);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt); p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.specialActive = Math.max(0, p.specialActive - dt); p.levelUpTimer = Math.max(0, p.levelUpTimer - dt);
    p.skill1Cd = Math.max(0, p.skill1Cd - dt); p.skill2Cd = Math.max(0, p.skill2Cd - dt);

    if (p.hp > 0) {
      const regen = this.stats.hpRegenPerSec + relBuff.hpRegen;
      if (regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + regen * dt);
      if (p.maxShield > 0) { if (p.shieldDelay > 0) p.shieldDelay = Math.max(0, p.shieldDelay - dt); else p.shield = Math.min(p.maxShield, p.shield + dt * 10 * this.stats.shieldRegenMult); }
      if (p.poisonTimer > 0) {
        p.poisonTimer = Math.max(0, p.poisonTimer - dt); p.poisonTick -= dt;
        if (p.poisonTick <= 0 && !p.godMode) { const h0 = p.hp; p.poisonTick = 1; p.hp = Math.max(0, p.hp - p.poisonDps); this.sortie.damageTaken += h0 - p.hp; }
      }
      if (p.honeySlowTimer > 0) p.honeySlowTimer = Math.max(0, p.honeySlowTimer - dt);
      if (cmd.dash && p.dashCooldown <= 0 && !p.hooked) {
        p.dashTimer = COMBAT_BALANCE.dashDuration; p.dashCooldown = COMBAT_BALANCE.dashCooldown * this.stats.dashCdMult;
        p.invuln = Math.max(p.invuln, COMBAT_BALANCE.dashInvuln);
        this.cb.spawnParticle('ring', p.x, p.y, 0, 0, 12, '#fff0b2', 0.25, 44);
        this.events.push({ type: 'dash' });
      }
      if (cmd.special && p.special >= COMBAT_BALANCE.specialMax) activateUltimate(this.build.slots.ultimate, this.skillCtx());
      if (cmd.skill1 && p.skill1Cd <= 0) activatePilotSkill(1, this.skillCtx());
      if (cmd.skill2 && p.skill2Cd <= 0) activatePilotSkill(2, this.skillCtx());
      const mods = getSkillModifiers(this.skills);
      const maxTurn = (p.boosting ? this.stats.turnRate * 0.85 : this.stats.turnRate) * mods.turnMult;
      const turn = cmd.hasDir ? clamp(angleDiff(p.angle, Math.atan2(cmd.dirY, cmd.dirX)) * 6.5, -maxTurn, maxTurn) : 0;
      p.angle += turn * dt; p.bank = lerp(p.bank, clamp(turn / maxTurn, -1, 1), Math.min(1, dt * 10));
      const wantBoost = cmd.boost && (p.boostFuel > 0.04 || (p.boosting && p.boostFuel > 0));
      p.boosting = wantBoost;
      p.boostFuel = wantBoost ? Math.max(0, p.boostFuel - dt * this.stats.boostDrain) : Math.min(1, p.boostFuel + dt * this.stats.boostRegen);
      p.boostHeat = lerp(p.boostHeat, wantBoost ? 1 : 0, Math.min(1, dt * 9));
      if (!p.hooked) {
        const baseSpd = p.boosting ? this.stats.boostSpeed : Math.max(this.stats.minSpeed, this.stats.cruiseSpeed * (cmd.hasDir ? clamp(0.72 + cmd.magnitude * 0.3, 0.7, 1.05) : 1));
        p.speed = lerp(p.speed, (p.dashTimer > 0 ? this.stats.cruiseSpeed * COMBAT_BALANCE.dashSpeedMult : baseSpd) * mods.speedMult * relBuff.speedMult * (p.honeySlowTimer > 0 ? 0.72 : 1), Math.min(1, dt * 8));
        p.x += Math.cos(p.angle) * p.speed * dt; p.y += Math.sin(p.angle) * p.speed * dt;
      }
      p.x += p.kbVx * dt; p.y += p.kbVy * dt;
      const kbD = Math.pow(0.015, dt); p.kbVx *= kbD; p.kbVy *= kbD;
      const limit = this.world.halfSize - 600;
      p.borderWarn = Math.abs(p.x) > limit - 2500 || Math.abs(p.y) > limit - 2500;
      if (Math.abs(p.x) > limit || Math.abs(p.y) > limit) { p.x = clamp(p.x, -limit, limit); p.y = clamp(p.y, -limit, limit); p.angle = Math.atan2(-p.y, -p.x); }
      p.special = Math.min(COMBAT_BALANCE.specialMax, p.special + dt * 2.4 * this.stats.specialGainMult);
    }

    const bossBusy = hasActiveBossOrMega(this.enemyPool, this.ascension.active, this.mining.mission?.kind);
    updatePoiSystem(dt, this.pois, p, this.enemyPool, (k, x, y, pid) => this.spawnEnemyAt(k, x, y, pid), (poi, xp, rivets) => {
      p.rivets += rivets; this.sortie.rivetsEarned += rivets; this.onKill(poi.x, poi.y, xp, 0);
      this.cb.spawnExplosion(poi.x, poi.y, 1.6); this.cb.spawnFloat(p.x, p.y - 44, t('world.sector_cleared', { rivets }), '#ffd966');
      this.events.push({ type: 'special' }, { type: 'shake', mag: 8, dur: 0.3 });
    }, bossBusy || this.mining.mission !== null);
    updateAscensionAndBeacons(dt, this.ascension, this.pois, p, this.enemyPool, this.worldTier, this.cb,
      (k, x, y) => this.spawnEnemyAt(k, x, y, ''),
      (xp, rivets) => { p.rivets += rivets; this.sortie.rivetsEarned += rivets; this.onKill(p.x, p.y, xp, 0); this.cb.spawnFloat(p.x, p.y - 54, t('world.boss_defeated', { rivets }), '#ffd84c'); this.ascendWorldTier(); }
    );
    const z = getZoneAt(p.x, p.y, this.worldTier); const rDef = getRingDef(z.ring); this.spawnTimer -= dt;
    updateWeatherSystem(dt, this.weather, p, this.stats.hitboxRadius, z.ring, z.isSafe, this.worldTier, this.cb);
    updateRecall(dt, this.recall, p, this.cb, () => this.teleportTo(0, 0, t('zone.safe')));
    updateMiningSystem(dt, this, this.cb);
    const inArena = this.mining.mission?.kind === 'sweep' || this.mining.mission?.kind === 'raid';
    if (!z.isSafe && !this.pois.activePoiId && !this.ascension.active && !inArena && this.spawnTimer <= 0 && this.enemyPool.activeCount < rDef.maxActiveEnemies && p.hp > 0) {
      this.spawnTimer = rDef.spawnInterval; const roll = Math.random();
      if (roll < 0.34) { if (!this.spawnGroundUnit('aa_turret', 420)) this.spawnKind('kamikaze'); } else if (roll < 1 - rDef.bossChance || bossBusy) this.spawnKind('kamikaze');
      else if (z.ring >= 3 && Math.random() < 0.18) spawnVaultAirship(this);
      else { const pool: PooledEnemy['kind'][] = z.ring <= 1 ? ['crab', 'centipede'] : ['crab', 'centipede', 'leviathan', 'wasp_queen', 'colossus', 'hive_carrier', 'starfish']; const pick = pool[Math.floor(Math.random() * pool.length)]; if (pick === 'colossus') { if (!this.spawnGroundUnit('colossus', 420)) this.spawnKind('crab'); } else this.spawnKind(pick); }
    }
    const sCtx = this.skillCtx(); const mods = getSkillModifiers(this.skills);
    updateSkillSystems(dt, sCtx); updateUltimateSystems(dt, sCtx);
    const frM = mods.fireRateMult * relBuff.fireRateMult; const dmM = mods.dmgMult * relBuff.dmgMult;
    const fireStats = (frM !== 1 || dmM !== 1) ? { ...this.stats, fireRateMult: this.stats.fireRateMult * frM, dmgMult: this.stats.dmgMult * dmM } : this.stats;
    firePlayerWeapons(dt, p, this.build, fireStats, this.enemyPool, this.projPool, this.cb, findNearestHostilePilot(this.encounters, p.x, p.y, 780), this.inventory);
    updateEncounters(dt * mods.enemyTimeScale, this.encounters, this.heroId, p, this.worldTier, this.enemyPool, this.projPool, this.cb, this.onKill, this.relationships);
    updateBossHazards(dt * mods.enemyTimeScale, this.bossHazards, p, this.stats.hitboxRadius, this.cb);
    updateEnemies(dt * mods.enemyTimeScale, p, this.enemyPool, this.projPool, this.bossHazards, this.cb, this.onKill, this.stats.hitboxRadius, (k, x, y, pid) => this.spawnEnemyAt(k, x, y, pid), this.world);
    updateAirshipSystems(dt * mods.enemyTimeScale, this, this.cb, this.onKill);
    updateProjectiles(dt * mods.enemyTimeScale, p, this.stats.hitboxRadius, this.enemyPool, this.projPool, this.cb, this.onKill, this.skills.radarTargetId);

    for (let i = this.ruins.length - 1; i >= 0; i--) {
      const r = this.ruins[i]; r.life += dt; r.smokeTimer -= dt;
      if (r.smokeTimer <= 0 && r.life < 9) { r.smokeTimer = 0.28 + Math.random() * 0.22; this.cb.spawnParticle('smoke', r.x + (Math.random() - 0.5) * 20, r.y + (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 14, -14 - Math.random() * 12, 7 + Math.random() * 5, '#383838', 0.95); }
      if (r.life >= r.maxLife) this.ruins.splice(i, 1);
    }
    for (const pt of this.particlePool.items) { if (!pt.active) continue; pt.life += dt; if (pt.life >= pt.maxLife) { this.particlePool.release(pt); continue; } pt.x += pt.vx * dt; pt.y += pt.vy * dt; if (pt.kind === 'smoke') pt.size += dt * 11; }
    for (let i = this.floats.length - 1; i >= 0; i--) { const f = this.floats[i]; f.life += dt; f.y += f.vy * dt; f.vy *= 0.92; if (f.life >= f.maxLife) this.floats.splice(i, 1); }
  }
}
