import type { DailyWeather, SummaryHour } from '../types/weather';
import { BRIGHT_LUX, DARK_LUX, luxOf, type LightVerdict } from './daylight';
import {
  HOUR_MS,
  makeLocalizer,
  spells,
  stripKind,
  stripSky,
  type HourRange,
  type RainStripHour,
} from './daySummary';

// Hero sun card: Today & Tomorrow, one column per daylight hour (sunrise hour → sunset hour).

export type SunDayKey = 'today' | 'tomorrow';

export interface SunHour {
  ms: number;
  hour: number; // local hour
  lux: number | null; // estimated outdoor light for the hour; null = no radiation data (never 0)
  sunMin: number | null; // minutes of sunshine in the hour (0–60); null = missing (never 0)
  temp: number | null;
  sky: RainStripHour['sky'];
  kind: RainStripHour['kind']; // wet hour: rain / snow / freezing
  past: boolean;
  current: boolean;
  hasSunset: boolean; // the sunset falls inside this hour
}

export interface SunLight {
  verdict: LightVerdict;
  peakLux: number;
  ranges: HourRange[]; // bright (≥ 10k lux) spells
  startsNow: boolean;
}

export interface SunDay {
  key: SunDayKey;
  date: string; // local YYYY-MM-DD
  hours: SunHour[];
  sunHours: number | null; // one decimal; null = no data at all
  min: number | null;
  max: number | null;
  sunrise: number | null; // ms
  sunset: number | null; // ms
  light: SunLight | null;
}

const toMs = (s: string | undefined) => {
  if (!s) return null;
  const ms = Date.parse(`${s}Z`);
  return Number.isFinite(ms) ? ms : null;
};
const round1 = (n: number) => Math.round(n * 10) / 10;
const finite = (n: number | undefined | null) =>
  typeof n === 'number' && Number.isFinite(n) ? n : null;

const nextDate = (d: string) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + 24 * HOUR_MS).toISOString().slice(0, 10);

type Hr = SummaryHour & { ms: number; hour: number; date: string };

/** Hours of one local date from the hour containing sunrise through the hour containing sunset. */
export function daylightWindow(hs: Hr[], sunrise: number | null, sunset: number | null): Hr[] {
  if (sunrise === null || sunset === null) return hs.filter((h) => h.isDay === true);
  return hs.filter((h) => h.ms + HOUR_MS > sunrise && h.ms <= sunset);
}

/** Total sunshine in hours (1 decimal) from the hourly values; null when none is known. */
export function sumSunHours(seconds: (number | null)[]): number | null {
  const known = seconds.filter((v): v is number => v !== null);
  if (!known.length) return null;
  return round1(known.reduce((a, b) => a + b, 0) / 3600);
}

function lightOf(win: Hr[], now: number, isToday: boolean): SunLight | null {
  const lux = win.map((h) => luxOf(h));
  const known = lux.filter((v): v is number => v !== null);
  if (!known.length) return null;
  const peakLux = Math.max(...known);
  const bright = spells(
    win.map((h, i) => ({ hour: h.hour, lux: lux[i] ?? 0 })),
    (h) => h.lux >= BRIGHT_LUX,
  );
  let verdict: LightVerdict = 'dark';
  if (peakLux >= BRIGHT_LUX) verdict = 'bright';
  else if (peakLux >= DARK_LUX) verdict = 'dim';
  const first = bright.ranges[0];
  const nowHour = win.find((h) => h.ms <= now && now < h.ms + HOUR_MS)?.hour;
  const startsNow =
    isToday && !!first && nowHour !== undefined && first.from <= nowHour && nowHour < first.to;
  return { verdict, peakLux, ranges: bright.ranges, startsNow };
}

function toSunHour(h: Hr, now: number, sunset: number | null): SunHour {
  const kind = stripKind(h);
  return {
    ms: h.ms,
    hour: h.hour,
    sunMin: h.sunshine === null ? null : Math.round(h.sunshine / 60),
    lux: luxOf(h),
    temp: h.temperature,
    sky: stripSky(h, kind),
    kind,
    past: h.ms + HOUR_MS <= now,
    current: h.ms <= now && now < h.ms + HOUR_MS,
    hasSunset: sunset !== null && h.ms <= sunset && sunset < h.ms + HOUR_MS,
  };
}

interface DayCtx {
  all: Hr[];
  daily: DailyWeather[];
  now: number;
}

function buildDay(key: SunDayKey, date: string, c: DayCtx): SunDay | null {
  const d = c.daily.find((x) => x.date === date);
  const sunrise = toMs(d?.sunrise);
  const sunset = toMs(d?.sunset);
  if (key === 'today' && sunset !== null && c.now >= sunset) return null;
  const win = daylightWindow(
    c.all.filter((h) => h.date === date),
    sunrise,
    sunset,
  );
  if (!win.length) return null;
  const hourly = sumSunHours(win.map((h) => h.sunshine));
  const dailySun = finite(d?.sunshineDuration);
  return {
    key,
    date,
    hours: win.map((h) => toSunHour(h, c.now, sunset)),
    sunHours: hourly ?? (dailySun === null ? null : round1(dailySun / 3600)),
    min: finite(d?.minTemp),
    max: finite(d?.maxTemp),
    sunrise,
    sunset,
    light: lightOf(win, c.now, key === 'today'),
  };
}

/** Today (unless daylight is over) and tomorrow, grouped by local date at the location. */
export function buildSunDays(
  hours: SummaryHour[],
  daily: DailyWeather[],
  now: number,
  timezone?: string | null,
): SunDay[] {
  const local = makeLocalizer(timezone);
  const all = hours.map((h) => {
    const ms = Date.parse(`${h.time}Z`);
    return { ...h, ms, ...local(ms) };
  });
  const ctx: DayCtx = { all, daily, now };
  const today = local(now).date;
  const tomorrow = nextDate(today);
  const keys: [SunDayKey, string][] = [
    ['today', today],
    ['tomorrow', tomorrow],
  ];
  return keys.flatMap(([key, date]) => {
    const d = buildDay(key, date, ctx);
    return d ? [d] : [];
  });
}

// Bar height for the lux bars: log scale, 500 lux → 8 %, 100 000 lux → 100 %
export const LUX_BAR_MIN = 500;
export const LUX_BAR_MAX = 100000;
export function luxBarPct(lux: number): number {
  const f =
    Math.log(Math.max(lux, LUX_BAR_MIN) / LUX_BAR_MIN) / Math.log(LUX_BAR_MAX / LUX_BAR_MIN);
  return Math.min(100, Math.max(8, 8 + f * 92));
}
