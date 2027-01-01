import type { Poolable } from './pool';
import type { EnemyKind } from '../data/enemies';

export interface PooledSegment {
  x: number;
  y: number;
  angle: number;
  radius: number;
  flash: number;
}

export interface GroundRuin {
  x: number;
  y: number;
  rot: number;
  life: number;
  maxLife: number;
  smokeTimer: number;
  seaPlatform: boolean;
}

export interface PooledEnemy extends Poolable {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  turretAngle: number;
  speed: number;
  hp: number;
  maxHp: number;
  pips: number;
  maxPips: number;
  radius: number;
  flash: number;
  defeated: boolean;
  deathTimer: number;
  deathStep: number;
  deathIdx: number;
  timer: number;
  aimTimer: number;
  bombCooldown: number;
  recoil: number;
  state: number;
  lockX: number;
  lockY: number;
  seaPlatform: boolean;
  hoverPhase: number;
  smokeTimer: number;
  dripTimer: number;
  // Crab boss fields
  abilityTimer: number;
  nextAbility: number; // 0 = HOOK, 1 = DASH
  turretCooldown: number;
  turretLockTimer: number;
  turretLockBeeped: boolean;
  dashDirX: number;
  dashDirY: number;
  dashHitPlayer: boolean;
  hookX: number;
  hookY: number;
  hookVx: number;
  hookVy: number;
  hookAngle: number;
  hookCaught: boolean;
  // Centipede & Kamikaze fields
  phase: number;
  swoopBaseAngle: number;
  zigDir: number;
  coilTurnDir: number;
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  segments: PooledSegment[];
  // Danger ring & POI scaling fields
  level: number;
  dmgMult: number;
  xpValue: number;
  rivetValue: number;
  poiId: string;
  isSupreme: boolean;
  phase2: boolean;
  beamTimer: number;
  beamAngle: number;
  parentId: number;
  shielded: boolean;
  cornerAngles: number[];
}

export type ProjectileKind =
  | 'tracer' | 'heavy' | 'missile' | 'mine' | 'lightning' | 'flamer' | 'bomb' | 'flame' | 'arc_pulse'
  | 'orb' | 'shell' | 'flak' | 'curved' | 'shrapnel';

export interface PooledProjectile extends Poolable {
  fromPlayer: boolean;
  allyShot: boolean;
  kind: ProjectileKind;
  x: number;
  y: number;
  x0: number;
  y0: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  damage: number;
  radius: number;
  life: number;
  maxLife: number;
  z: number;   // 0 = ground, 1 = air plane, >1 = cinema flyby toward camera
  vz: number;
  targetId: number;
  hitChecked: boolean;
  flybyDone: boolean;
}

export interface PooledParticle extends Poolable {
  kind: 'spark' | 'fire' | 'smoke' | 'ring' | 'arc';
  x: number;
  y: number;
  x2: number;
  y2: number;
  vx: number;
  vy: number;
  size: number;
  r1: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatTextItem {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export type SimEvent =
  | { type: 'shoot'; weapon: 'mg' | 'cannon' | 'gatling' | 'tesla' | 'missile' | 'flamer' | 'turret' | 'mine' }
  | { type: 'bomb_drop' }
  | { type: 'aa_fire' }
  | { type: 'aa_flyby' }
  | { type: 'boom'; scale: number; ground?: boolean }
  | { type: 'hit_player'; shield: boolean }
  | { type: 'dash' }
  | { type: 'special' }
  | { type: 'shake'; mag: number; dur: number }
  | { type: 'turret_lock' }
  | { type: 'cannon_boom' }
  | { type: 'dash_charge' }
  | { type: 'dash_launch' }
  | { type: 'hook_windup' }
  | { type: 'hook_launch' }
  | { type: 'hook_latch' }
  | { type: 'crunch_impact' }
  | { type: 'centipede_hiss' }
  | { type: 'venom_splash' }
  | { type: 'drone_arm' }
  | { type: 'drone_launch' }
  | { type: 'kamikaze_boom' }
  | { type: 'armor_hit' }
  | { type: 'skill_fx'; fx: 'mobility' | 'defense' | 'attack' | 'emp' | 'buff' | 'heal' | 'tactical' }
  | { type: 'weather_thunder' }
  | { type: 'weather_lightning_warn' }
  | { type: 'weather_solar_warn' }
  | { type: 'weather_solar_fire' }
  | { type: 'weather_geiger' }
  | { type: 'weather_rad_hit' }
  | { type: 'boss_roar' }
  | { type: 'boss_beam' }
  | { type: 'boss_mortar' }
  | { type: 'boss_shield' }
  | { type: 'hive_shield_up' }
  | { type: 'hive_shield_break' }
  | { type: 'bee_sting' }
  | { type: 'level_up' }
  | { type: 'weld' }
  | { type: 'ui'; kind: 'click' | 'forge' | 'buy' | 'equip' };

export interface PlayerState {
  id: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  bank: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldDelay: number;
  boostFuel: number;
  boosting: boolean;
  boostHeat: number;
  dashTimer: number;
  dashCooldown: number;
  special: number;
  specialActive: number;
  skill1Cd: number;
  skill2Cd: number;
  invuln: number;
  flash: number;
  poisonTimer: number;
  poisonTick: number;
  poisonDps: number;
  honeySlowTimer: number;
  levelUpTimer: number;
  hooked: boolean;
  kbVx: number;
  kbVy: number;
  fireCd: number;
  sideCd: number;
  flamerCd: number;
  rearCd: number;
  mineCd: number;
  trailCd: number;
  turretAngle: number;
  turretLocalAngle: number;
  godMode: boolean;
  borderWarn: boolean;
  pilotLevel: number;
  pilotXp: number;
  rivets: number;
  kills: number;
  playTimeSec: number;
  deathTimer: number;
  deathStarted: boolean;
  deathExploded: boolean;
  deathSpin: number;
  deathSmokeCd: number;
}
