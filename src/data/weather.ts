export type TimeOfDay = 'morning' | 'afternoon' | 'night' | 'dawn';
export type WeatherKind = 'clear' | 'rain' | 'fog' | 'radioactive' | 'lightning' | 'solar';

export const TIME_ORDER: readonly TimeOfDay[] = ['morning', 'afternoon', 'night', 'dawn'];
export const WEATHER_ORDER: readonly WeatherKind[] = ['clear', 'rain', 'fog', 'radioactive', 'lightning', 'solar'];
export const PERIOD_DURATION_SEC = 85;

export const TIME_ICONS: Record<TimeOfDay, string> = {
  morning: '🌅',
  afternoon: '☀️',
  night: '🌙',
  dawn: '🌌'
};

export const WEATHER_ICONS: Record<WeatherKind, string> = {
  clear: '☀️',
  rain: '🌧️',
  fog: '🌫️',
  radioactive: '☢️',
  lightning: '⚡',
  solar: '🔆'
};

export const WEATHER_COLORS: Record<WeatherKind, string> = {
  clear: '#ffd866',
  rain: '#64b5f6',
  fog: '#b8d0dc',
  radioactive: '#64ff58',
  lightning: '#72e2ff',
  solar: '#ffaa32'
};

export const HAZARD_WEATHERS: ReadonlySet<WeatherKind> = new Set(['radioactive', 'lightning', 'solar']);

export interface AtmosphereProfile {
  tintColor: number;
  tintAlpha: number;
  cloudTint: number;
  cloudAlphaMul: number;
  nightFactor: number;
  clearIntensity: number;
  rainIntensity: number;
  fogIntensity: number;
  radIntensity: number;
  solarIntensity: number;
}

interface ColorStop { color: number; alpha: number; night: number; cloudTint: number; }
interface WeatherOverlay { color: number; alpha: number; cloudTint: number; cloudMul: number; }

const TIME_STOPS: readonly ColorStop[] = [
  { color: 0xffb466, alpha: 0.14, night: 0.2, cloudTint: 0xffe4c4 }, // morning
  { color: 0xfff4dc, alpha: 0.03, night: 0.0, cloudTint: 0xffffff }, // afternoon
  { color: 0x091636, alpha: 0.44, night: 1.0, cloudTint: 0x62789a }, // night
  { color: 0x1c204a, alpha: 0.33, night: 0.75, cloudTint: 0x8e8eb4 } // dawn
];

const WEATHER_OVERLAYS: Record<WeatherKind, WeatherOverlay> = {
  clear:       { color: 0xfff4dc, alpha: 0.0,  cloudTint: 0xffffff, cloudMul: 1.0 },
  rain:        { color: 0x1e364c, alpha: 0.09, cloudTint: 0x8aa0b4, cloudMul: 1.2 },
  fog:         { color: 0xbcd0dc, alpha: 0.12, cloudTint: 0xd8e4ec, cloudMul: 1.3 },
  radioactive: { color: 0x163e12, alpha: 0.28, cloudTint: 0x8cd66a, cloudMul: 1.4 },
  lightning:   { color: 0x0e1a30, alpha: 0.28, cloudTint: 0x6a7c9c, cloudMul: 1.55 },
  solar:       { color: 0x7c3406, alpha: 0.20, cloudTint: 0xffbe6b, cloudMul: 1.15 }
};

function lerpRgb(c1: number, c2: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(((c1 >> 16) & 255) + (((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * k);
  const g = Math.round(((c1 >> 8) & 255) + (((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * k);
  const b = Math.round((c1 & 255) + ((c2 & 255) - (c1 & 255)) * k);
  return (r << 16) | (g << 8) | b;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function weatherFlag(w: WeatherKind, target: WeatherKind): number {
  return w === target ? 1 : 0;
}

export function computeAtmosphere(
  dayProgress: number,
  weather: WeatherKind,
  prevWeather: WeatherKind,
  transition: number
): AtmosphereProfile {
  const dp = ((dayProgress % 4) + 4) % 4;
  const idx = Math.floor(dp) % 4;
  const nextIdx = (idx + 1) % 4;
  const frac = dp - Math.floor(dp);
  // Smooth ease near period boundary
  const ease = frac < 0.72 ? 0 : (frac - 0.72) / 0.28;
  const s0 = TIME_STOPS[idx];
  const s1 = TIME_STOPS[nextIdx];

  const baseColor = lerpRgb(s0.color, s1.color, ease);
  const baseAlpha = lerp(s0.alpha, s1.alpha, ease);
  const nightFactor = lerp(s0.night, s1.night, ease);
  const baseCloudTint = lerpRgb(s0.cloudTint, s1.cloudTint, ease);

  const w0 = WEATHER_OVERLAYS[prevWeather];
  const w1 = WEATHER_OVERLAYS[weather];
  const wt = Math.max(0, Math.min(1, transition));
  const ovColor = lerpRgb(w0.color, w1.color, wt);
  const ovAlpha = lerp(w0.alpha, w1.alpha, wt);
  const ovCloudTint = lerpRgb(w0.cloudTint, w1.cloudTint, wt);
  const cloudAlphaMul = lerp(w0.cloudMul, w1.cloudMul, wt);

  const totalAlpha = Math.min(0.62, baseAlpha + ovAlpha);
  const blend = totalAlpha > 0.001 ? ovAlpha / (baseAlpha + ovAlpha) : 0;

  return {
    tintColor: lerpRgb(baseColor, ovColor, blend),
    tintAlpha: totalAlpha,
    cloudTint: lerpRgb(baseCloudTint, ovCloudTint, Math.min(1, ovAlpha * 2.4)),
    cloudAlphaMul,
    nightFactor,
    clearIntensity: lerp(weatherFlag(prevWeather, 'clear'), weatherFlag(weather, 'clear'), wt),
    rainIntensity: lerp(weatherFlag(prevWeather, 'rain'), weatherFlag(weather, 'rain'), wt),
    fogIntensity: lerp(weatherFlag(prevWeather, 'fog'), weatherFlag(weather, 'fog'), wt),
    radIntensity: lerp(weatherFlag(prevWeather, 'radioactive'), weatherFlag(weather, 'radioactive'), wt),
    solarIntensity: lerp(weatherFlag(prevWeather, 'solar'), weatherFlag(weather, 'solar'), wt)
  };
}

export function pickNextWeather(current: WeatherKind, ring: number): WeatherKind {
  // Never chain hazardous storms or fog back-to-back: return cleanly to sun or rain
  if (HAZARD_WEATHERS.has(current) || current === 'fog') {
    return Math.random() < 0.65 ? 'clear' : 'rain';
  }
  const r = Math.max(0, Math.min(5, ring));
  const weights: Record<WeatherKind, number> = {
    clear:       Math.max(42, 58 - r * 3),
    rain:        32,
    fog:         5,
    radioactive: 3 + r * 1.4,
    lightning:   3 + r * 1.4,
    solar:       2 + r * 1.2
  };
  weights[current] = 0;
  let total = 0;
  for (const w of WEATHER_ORDER) total += weights[w];
  let pick = Math.random() * total;
  for (const w of WEATHER_ORDER) {
    pick -= weights[w];
    if (pick <= 0) return w;
  }
  return current === 'clear' ? 'rain' : 'clear';
}
