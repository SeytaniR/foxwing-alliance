import { PERIOD_DURATION_SEC, pickNextWeather, TIME_ORDER, TimeOfDay, WEATHER_ORDER, WeatherKind } from '../data/weather';
import type { PlayerState } from './simTypes';
import type { SimCallbacks } from './enemyHelpers';
import { t } from '../i18n';

export type RadSpriteKey = 'rad_barrel' | 'rad_crystal' | 'rad_mine';
const RAD_KEYS: readonly RadSpriteKey[] = ['rad_barrel', 'rad_crystal', 'rad_mine'];

export interface RadDebris {
  active: boolean;
  spriteKey: RadSpriteKey;
  x: number; y: number;
  vx: number; vy: number;
  rot: number; vrot: number;
  radius: number;
  life: number; maxLife: number;
}

export interface LightningStrike {
  active: boolean;
  x: number; y: number;
  radius: number;
  timer: number;
  warnDur: number; strikeDur: number;
  struck: boolean;
  seed: number;
}

export interface SolarBeam {
  active: boolean;
  x: number; y: number;
  angle: number;
  halfWidth: number; length: number;
  timer: number;
  warnDur: number; fireDur: number;
  fired: boolean;
  hitPlayer: boolean;
}

export interface WeatherState {
  dayProgress: number;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  prevWeather: WeatherKind;
  transition: number;
  weatherTimer: number;
  lockedByGm: boolean;
  screenFlash: number;
  screenFlashColor: number;
  radDebris: RadDebris[];
  lightningStrikes: LightningStrike[];
  solarBeams: SolarBeam[];
  radSpawnCd: number;
  boltSpawnCd: number;
  solarSpawnCd: number;
  geigerCd: number;
}

function nextWeatherDuration(w: WeatherKind): number {
  if (w === 'clear') return 125 + Math.random() * 45;
  if (w === 'rain') return 95 + Math.random() * 35;
  if (w === 'fog') return 65 + Math.random() * 25;
  return 48 + Math.random() * 18;
}

export function createWeatherState(dayProgress = 0.35, weather: WeatherKind = 'clear'): WeatherState {
  const dp = ((dayProgress % 4) + 4) % 4;
  return {
    dayProgress: dp,
    timeOfDay: TIME_ORDER[Math.floor(dp) % 4],
    weather,
    prevWeather: weather,
    transition: 1,
    weatherTimer: nextWeatherDuration(weather),
    lockedByGm: false,
    screenFlash: 0,
    screenFlashColor: 0xffffff,
    radDebris: Array.from({ length: 14 }, () => ({
      active: false, spriteKey: 'rad_barrel', x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0, radius: 24, life: 0, maxLife: 6.5
    })),
    lightningStrikes: Array.from({ length: 6 }, () => ({
      active: false, x: 0, y: 0, radius: 78, timer: 0, warnDur: 1.35, strikeDur: 0.3, struck: false, seed: 0
    })),
    solarBeams: Array.from({ length: 5 }, () => ({
      active: false, x: 0, y: 0, angle: 0, halfWidth: 30, length: 1800, timer: 0, warnDur: 1.15, fireDur: 0.42, fired: false, hitPlayer: false
    })),
    radSpawnCd: 1.4,
    boltSpawnCd: 1.6,
    solarSpawnCd: 1.6,
    geigerCd: 1.8
  };
}

export function clearWeatherHazards(ws: WeatherState): void {
  for (const d of ws.radDebris) d.active = false;
  for (const s of ws.lightningStrikes) s.active = false;
  for (const b of ws.solarBeams) b.active = false;
  ws.screenFlash = 0;
}

export function setWeather(ws: WeatherState, next: WeatherKind, lockByGm = false): void {
  if (ws.weather !== next) {
    ws.prevWeather = ws.weather;
    ws.weather = next;
    ws.transition = 0;
  }
  ws.lockedByGm = lockByGm;
  ws.weatherTimer = lockByGm ? 120 : nextWeatherDuration(next);
  // Ramp in gently; existing hazards finish & fade naturally instead of vanishing mid-screen
  ws.radSpawnCd = 1.4;
  ws.boltSpawnCd = 1.6;
  ws.solarSpawnCd = 1.6;
  ws.geigerCd = 1.8;
}

export function cycleWeather(ws: WeatherState): WeatherKind {
  const idx = WEATHER_ORDER.indexOf(ws.weather);
  const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
  setWeather(ws, next, true);
  return next;
}

export function cycleTimeOfDay(ws: WeatherState): TimeOfDay {
  const idx = TIME_ORDER.indexOf(ws.timeOfDay);
  const nextIdx = (idx + 1) % TIME_ORDER.length;
  ws.dayProgress = nextIdx + 0.2;
  ws.timeOfDay = TIME_ORDER[nextIdx];
  return ws.timeOfDay;
}

function spawnRadDebris(ws: WeatherState, player: PlayerState): void {
  const slot = ws.radDebris.find((d) => !d.active);
  if (!slot) return;
  const sideAngle = player.angle + (Math.random() - 0.5) * 1.9;
  const dist = 560 + Math.random() * 160;
  const sx = player.x + Math.cos(sideAngle) * dist;
  const sy = player.y + Math.sin(sideAngle) * dist;
  const aimX = player.x + Math.cos(player.angle) * (60 + Math.random() * 120) + (Math.random() - 0.5) * 200;
  const aimY = player.y + Math.sin(player.angle) * (60 + Math.random() * 120) + (Math.random() - 0.5) * 200;
  const a = Math.atan2(aimY - sy, aimX - sx);
  const spd = 230 + Math.random() * 110;
  slot.active = true;
  slot.spriteKey = RAD_KEYS[Math.floor(Math.random() * RAD_KEYS.length)];
  slot.x = sx; slot.y = sy;
  slot.vx = Math.cos(a) * spd; slot.vy = Math.sin(a) * spd;
  slot.rot = Math.random() * Math.PI * 2;
  slot.vrot = (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 1.8);
  slot.radius = 24; slot.life = 0; slot.maxLife = 6.5;
}

function spawnLightning(ws: WeatherState, player: PlayerState): void {
  const slot = ws.lightningStrikes.find((s) => !s.active);
  if (!slot) return;
  const lead = 110 + Math.random() * 150;
  const perp = (Math.random() - 0.5) * 280;
  const ca = Math.cos(player.angle); const sa = Math.sin(player.angle);
  slot.active = true;
  slot.x = player.x + ca * lead - sa * perp;
  slot.y = player.y + sa * lead + ca * perp;
  slot.radius = 78; slot.timer = 0; slot.warnDur = 1.35; slot.strikeDur = 0.3;
  slot.struck = false; slot.seed = Math.random() * 1000;
}

function spawnSolarBeam(ws: WeatherState, player: PlayerState): void {
  const slot = ws.solarBeams.find((b) => !b.active);
  if (!slot) return;
  const sign = Math.random() < 0.5 ? -1 : 1;
  const angleOffset = sign * ((35 + Math.random() * 50) * Math.PI / 180);
  const lead = 70 + Math.random() * 150;
  const perp = (Math.random() - 0.5) * 130;
  const ca = Math.cos(player.angle); const sa = Math.sin(player.angle);
  slot.active = true;
  slot.x = player.x + ca * lead - sa * perp;
  slot.y = player.y + sa * lead + ca * perp;
  slot.angle = player.angle + angleOffset;
  slot.halfWidth = 30; slot.length = 1800;
  slot.timer = 0; slot.warnDur = 1.15; slot.fireDur = 0.42;
  slot.fired = false; slot.hitPlayer = false;
}

export function updateWeatherSystem(
  dt: number, ws: WeatherState, player: PlayerState, hitboxR: number,
  ring: number, isSafe: boolean, worldTier: number, cb: SimCallbacks
): void {
  ws.dayProgress = (ws.dayProgress + dt / PERIOD_DURATION_SEC) % 4;
  ws.timeOfDay = TIME_ORDER[Math.floor(ws.dayProgress) % 4];
  ws.transition = Math.min(1, ws.transition + dt * 0.20);
  ws.screenFlash = Math.max(0, ws.screenFlash - dt * 2.6);

  if (!ws.lockedByGm) {
    ws.weatherTimer -= dt;
    if (ws.weatherTimer <= 0) setWeather(ws, pickNextWeather(ws.weather, ring), false);
  }

  const allowHazards = player.hp > 0 && (!isSafe || ws.lockedByGm);
  const stormReady = allowHazards && ws.transition >= 0.45;
  const dmgMult = 1 + ring * 0.14 + (worldTier - 1) * 0.32;

  if (stormReady && ws.weather === 'radioactive') {
    ws.radSpawnCd -= dt;
    if (ws.radSpawnCd <= 0) { ws.radSpawnCd = Math.max(0.55, 1.05 - ring * 0.08); spawnRadDebris(ws, player); }
    ws.geigerCd -= dt;
    if (ws.geigerCd <= 0) { ws.geigerCd = 2.4 + Math.random() * 1.1; cb.emitEvent({ type: 'weather_geiger' }); }
  }
  if (stormReady && ws.weather === 'lightning') {
    ws.boltSpawnCd -= dt;
    if (ws.boltSpawnCd <= 0) { ws.boltSpawnCd = Math.max(1.25, 2.05 - ring * 0.12); spawnLightning(ws, player); cb.emitEvent({ type: 'weather_lightning_warn' }); }
  }
  if (stormReady && ws.weather === 'solar') {
    ws.solarSpawnCd -= dt;
    if (ws.solarSpawnCd <= 0) { ws.solarSpawnCd = Math.max(1.3, 2.05 - ring * 0.11); spawnSolarBeam(ws, player); cb.emitEvent({ type: 'weather_solar_warn' }); }
  }

  for (const d of ws.radDebris) {
    if (!d.active) continue;
    d.life += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vrot * dt;
    if (Math.random() < 0.09) cb.spawnParticle('spark', d.x + (Math.random() - 0.5) * 18, d.y + (Math.random() - 0.5) * 18, -d.vx * 0.15, -d.vy * 0.15, 2.6, '#7dff52', 0.32);
    if (d.life >= d.maxLife || (ws.weather !== 'radioactive' && Math.hypot(d.x - player.x, d.y - player.y) > 1350)) { d.active = false; continue; }
    if (player.hp > 0 && Math.hypot(d.x - player.x, d.y - player.y) < d.radius + hitboxR) {
      if (cb.damagePlayer(Math.round(14 * dmgMult), Math.round(4 * dmgMult))) {
        cb.emitEvent({ type: 'weather_rad_hit' });
        cb.spawnFloat(player.x, player.y - 36, t('weather.rad_hit'), '#7eff54');
      }
      cb.spawnParticle('ring', d.x, d.y, 0, 0, 14, '#7dff52', 0.35, 68);
      cb.spawnExplosion(d.x, d.y, 0.9);
      d.active = false;
    }
  }

  for (const s of ws.lightningStrikes) {
    if (!s.active) continue;
    s.timer += dt;
    if (s.timer >= s.warnDur && !s.struck) {
      s.struck = true; ws.screenFlash = 0.72; ws.screenFlashColor = 0xdcf4ff;
      cb.emitEvent({ type: 'weather_thunder' });
      cb.emitEvent({ type: 'shake', mag: 7.5, dur: 0.24 });
      cb.spawnParticle('ring', s.x, s.y, 0, 0, 12, '#86eeff', 0.36, s.radius * 1.15);
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        cb.spawnParticle('spark', s.x, s.y, Math.cos(a) * 140, Math.sin(a) * 140, 3.4, '#c4f8ff', 0.28);
      }
      if (player.hp > 0 && Math.hypot(s.x - player.x, s.y - player.y) <= s.radius + hitboxR * 0.7) {
        if (cb.damagePlayer(Math.round(22 * dmgMult))) {
          const ka = Math.atan2(player.y - s.y, player.x - s.x);
          cb.applyKnockback(Math.cos(ka) * 260, Math.sin(ka) * 260);
          cb.spawnFloat(player.x, player.y - 36, t('weather.lightning_hit'), '#8ef4ff');
        }
      }
    }
    if (s.timer >= s.warnDur + s.strikeDur) s.active = false;
  }

  for (const b of ws.solarBeams) {
    if (!b.active) continue;
    b.timer += dt;
    if (b.timer >= b.warnDur && !b.fired) {
      b.fired = true; ws.screenFlash = 0.56; ws.screenFlashColor = 0xffe48c;
      cb.emitEvent({ type: 'weather_solar_fire' });
      cb.emitEvent({ type: 'shake', mag: 6.5, dur: 0.22 });
      const ca = Math.cos(b.angle); const sa = Math.sin(b.angle);
      for (let i = -3; i <= 3; i++) {
        const ox = b.x + ca * i * 95; const oy = b.y + sa * i * 95;
        cb.spawnParticle('spark', ox, oy, -sa * (Math.random() - 0.5) * 150, ca * (Math.random() - 0.5) * 150, 3.8, '#ffe688', 0.34);
      }
    }
    if (b.fired && !b.hitPlayer && player.hp > 0 && b.timer < b.warnDur + b.fireDur) {
      const dx = player.x - b.x; const dy = player.y - b.y;
      const ca = Math.cos(b.angle); const sa = Math.sin(b.angle);
      const perp = Math.abs(dx * -sa + dy * ca);
      const proj = Math.abs(dx * ca + dy * sa);
      if (perp <= b.halfWidth + hitboxR * 0.6 && proj <= b.length * 0.5) {
        b.hitPlayer = true;
        if (cb.damagePlayer(Math.round(25 * dmgMult))) {
          cb.spawnFloat(player.x, player.y - 36, t('weather.solar_hit'), '#ffd452');
        }
        cb.spawnExplosion(player.x, player.y, 1.0);
      }
    }
    if (b.timer >= b.warnDur + b.fireDur) b.active = false;
  }
}
