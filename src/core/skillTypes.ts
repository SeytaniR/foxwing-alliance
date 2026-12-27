export type SkillZoneKind =
  | 'smoke' | 'flare' | 'beacon' | 'napalm' | 'cluster' | 'shrapnel' | 'medkit';

export interface SkillZone {
  kind: SkillZoneKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  tick: number;
  damage: number;
  triggered: boolean;
}

export interface SkillRuntimeState {
  skill1MaxCd: number;
  skill2MaxCd: number;
  rollTimer: number;
  afterburnerTimer: number;
  afterburnerTick: number;
  sweepTimer: number;
  diveTimer: number;
  bulwarkTimer: number;
  domeTimer: number;
  domeHp: number;
  domeMaxHp: number;
  ramTimer: number;
  ramHitTick: number;
  overdriveTimer: number;
  cloakTimer: number;
  focusTimer: number;
  commandTimer: number;
  retuneTimer: number;
  turretTimer: number;
  turretFireCd: number;
  turretAngle: number;
  wingmanTimer: number;
  wingmanFireCd: number;
  radarTargetId: number;
  radarTimer: number;
  ultKind: string;
  ultTimer: number;
  ultMaxTimer: number;
  ultTick: number;
  ultX: number;
  ultY: number;
  zones: SkillZone[];
}

export interface SkillModifiers {
  speedMult: number;
  turnMult: number;
  fireRateMult: number;
  dmgMult: number;
  enemyTimeScale: number;
  cdRate: number;
}

export function createSkillRuntimeState(): SkillRuntimeState {
  return {
    skill1MaxCd: 1,
    skill2MaxCd: 1,
    rollTimer: 0,
    afterburnerTimer: 0,
    afterburnerTick: 0,
    sweepTimer: 0,
    diveTimer: 0,
    bulwarkTimer: 0,
    domeTimer: 0,
    domeHp: 0,
    domeMaxHp: 0,
    ramTimer: 0,
    ramHitTick: 0,
    overdriveTimer: 0,
    cloakTimer: 0,
    focusTimer: 0,
    commandTimer: 0,
    retuneTimer: 0,
    turretTimer: 0,
    turretFireCd: 0,
    turretAngle: 0,
    wingmanTimer: 0,
    wingmanFireCd: 0,
    radarTargetId: 0,
    radarTimer: 0,
    ultKind: '',
    ultTimer: 0,
    ultMaxTimer: 1,
    ultTick: 0,
    ultX: 0,
    ultY: 0,
    zones: []
  };
}

export function resetSkillRuntimeState(s: SkillRuntimeState): void {
  const fresh = createSkillRuntimeState();
  Object.assign(s, fresh);
}

export function getSkillModifiers(s: SkillRuntimeState): SkillModifiers {
  const uk = s.ultTimer > 0 ? s.ultKind : '';
  return {
    speedMult:
      (s.rollTimer > 0 ? 1.48 : 1) *
      (s.afterburnerTimer > 0 ? 1.38 : 1) *
      (s.sweepTimer > 0 ? 1.32 : 1) *
      (s.diveTimer > 0 ? 1.95 : 1) *
      (s.ramTimer > 0 ? 1.78 : 1) *
      (s.overdriveTimer > 0 ? 1.24 : 1) *
      (uk === 'meteor_comet' ? 1.85 : uk === 'phoenix_ascension' || uk === 'alliance_banner' ? 1.25 : 1),
    turnMult: (s.sweepTimer > 0 ? 1.75 : 1) * (s.rollTimer > 0 ? 1.25 : 1),
    fireRateMult:
      (s.overdriveTimer > 0 ? 1.45 : 1) *
      (s.retuneTimer > 0 ? 1.95 : 1) *
      (s.commandTimer > 0 ? 1.22 : 1) *
      (uk === 'chrono_hourglass' ? 1.35 : uk === 'alliance_banner' ? 1.55 : 1),
    dmgMult:
      (s.focusTimer > 0 ? 1.3 : 1) *
      (s.commandTimer > 0 ? 1.28 : 1) *
      (uk === 'alliance_banner' ? 1.55 : 1),
    enemyTimeScale: uk === 'chrono_hourglass' ? 0.24 : (s.focusTimer > 0 ? 0.56 : 1),
    cdRate: (s.commandTimer > 0 ? 1.4 : 1) * (uk === 'alliance_banner' ? 1.5 : 1)
  };
}
