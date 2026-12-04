import type { SeasonalPeriod, SeasonalValue } from '../types/weather';
import { GUST_THRESHOLDS, getGustLevel } from './weatherCodes';
import { localDayKeyFormatter, type EnsemblePoint } from './ensembleStats';
import { classifyAnomaly, type AnomalyLevel } from './seasonal';

// "Próximos 15 días" executive summary: per-day ECMWF IFS ensemble aggregates (51 members) →
// headline, ranked key points and a per-day strip. Pure and unit-tested; wording lives in the UI.

// sunshine_duration is deliberately NOT requested daily: the ensemble API's daily aggregate is
// capped/quantized (≈ 3 h for every member); per-day sums of the hourly ensemble are used instead.
export const DAILY_VARS = [
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'snowfall_sum',
  'wind_gusts_10m_max',
] as const;
export type DailyVar = (typeof DAILY_VARS)[number];

/** members[m][day]; null = missing (never read as 0). */
export interface RawEnsembleDaily {
  /** Local calendar days (YYYY-MM-DD) in `timezone`. */
  times: string[];
  timezone: string | null;
  vars: Record<DailyVar, (number | null)[][]>;
}

// Thresholds
export const SUNNY_SHARE = 0.5; // ensemble-mean sun ≥ 50 % of the possible daylight
export const GREY_SUN_HOURS = 1; // mean sun < 1 h = grey day
export const MIN_RUN_DAYS = 2; // sunny / grey runs
export const FROST_MAX_C = 0; // night min ≤ 0 °C (same "ice" limit as getFrostType)
export const SPELL_DELTA_C = 3; // cold / warm spell: ≥ 3 °C vs the EC46 normal …
export const SPELL_MIN_DAYS = 3; // … for ≥ 3 consecutive days
export const SNOW_MEAN_CM = 0.5;
export const SNOW_MEMBER_CM = 1;
export const SNOW_MEMBER_SHARE = 0.3;
export const RAIN_DAY_MM = 5; // wettest day worth a point
export const RAIN_HEAVY_MM = 15;
export const WET_DAY_MM = 1; // wet spell: ≥ 3 days ≥ 1 mm
export const WET_SPELL_DAYS = 3;
export const DRY_DAY_MM = 0.3;
export const DRY_SPELL_DAYS = 4;
export const MAX_POINTS = 5;
export const MIN_VALID_MEMBERS = 10;

export type PointKind =
  | 'sun'
  | 'sunavg'
  | 'grey'
  | 'frost'
  | 'cold'
  | 'warm'
  | 'snow'
  | 'rain'
  | 'wet'
  | 'dry'
  | 'wind';

/** Fixed importance weights (sooner events get up to −7 on top). */
export const POINT_WEIGHT: Record<PointKind, number> = {
  wind: 52, // raised to 80 (gale) / 90 (storm) by level
  snow: 80,
  rain: 55, // 70 when ≥ RAIN_HEAVY_MM
  frost: 60,
  grey: 55,
  cold: 50,
  warm: 40,
  sun: 45,
  sunavg: 40,
  wet: 45,
  dry: 30,
};

export interface KeyPoint {
  kind: PointKind;
  /** First / last day index (0 = today) of the event or run. */
  start: number;
  end: number;
  /** Kind-specific number: sun h/day (min), frost nights, snow cm, rain mm, wind km/h, spell Δ°C. */
  value: number;
  /** Second number: sun h/day (max), coldest-night min °C. */
  value2: number | null;
  /** Peak day for single-day facts (coldest night, wettest day, windiest day). */
  peak: number;
  /** Share of members agreeing, 0–100 (null when unknown). */
  pct: number | null;
  /** Wind level for wind points. */
  level: 'strong' | 'gale' | 'storm' | null;
  /** Dry spell that starts today. */
  fromToday: boolean;
  score: number;
}

export type SkyClass = 'sun' | 'partly' | 'cloud' | 'rain' | 'snow';

export interface DayInfo {
  date: string;
  /** Monday: the strip draws a separator before it. */
  weekStart: boolean;
  sunHours: number | null;
  sunShare: number | null;
  tMax: number | null;
  tMin: number | null;
  precip: number | null;
  snow: number | null;
  gust: number | null;
  sky: SkyClass | null;
  /** Possible daylight (h) and member shares 0–100 for the day detail. */
  daylightH: number;
  pSunny: number | null;
  pRain: number | null;
  pFrost: number | null;
  pGust: number | null;
}

export interface FifteenDaySummary {
  headline: { temp: AnomalyLevel | null; sun: AnomalyLevel | null };
  /** Total mean sun over the window and the EC46 normal for the same days (null when unknown). */
  sunTotalH: number | null;
  sunNormalH: number | null;
  points: KeyPoint[];
  days: DayInfo[];
}

export interface SummaryInput {
  raw: RawEnsembleDaily;
  latitude: number;
  /** EC46 weeks (temperature + sunshine anomalies and normals). */
  weeks: SeasonalPeriod[];
  /** Per member sun hours of each local day (from the hourly ensemble); null = not available. */
  sun?: SunByDay | null;
}

/** date → member daily sun totals in hours (null member = too many missing hours). */
export type SunByDay = Map<string, (number | null)[]>;

/** Hourly sunshine points (already per-local-day totals, see toDailyTotals) → one entry per day. */
export function sunMembersByDay(points: EnsemblePoint[], timeZone?: string): SunByDay {
  const fmt = localDayKeyFormatter(timeZone);
  const out: SunByDay = new Map();
  for (const p of points) {
    const key = fmt.format(p.time);
    if (!out.has(key)) out.set(key, p.members);
  }
  return out;
}

// --- parsing ---

function memberSeries(daily: Record<string, unknown>, variable: string): (number | null)[][] {
  const re = new RegExp(`^${variable}(_member\\d+)?$`);
  const out: (number | null)[][] = [];
  for (const key of Object.keys(daily)) {
    const col = daily[key];
    if (re.test(key) && Array.isArray(col)) {
      out.push(col.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)));
    }
  }
  return out;
}

/** Ensemble `daily=` response → member × day matrices per variable (null when absent). */
export function parseEnsembleDaily(json: unknown): RawEnsembleDaily | null {
  const j = json as { daily?: Record<string, unknown>; timezone?: string } | null;
  const daily = j?.daily;
  if (!daily || !Array.isArray(daily.time)) return null;
  const vars = {} as Record<DailyVar, (number | null)[][]>;
  for (const v of DAILY_VARS) vars[v] = memberSeries(daily, v);
  if (vars.temperature_2m_max.length === 0) return null;
  return { times: daily.time as string[], timezone: j?.timezone ?? null, vars };
}

// --- helpers ---

interface Stat {
  mean: number | null;
  /** Share of valid members (0–1) satisfying `pred`. */
  share: (pred: (v: number) => boolean) => number | null;
}

function dayStat(members: (number | null)[][], d: number): Stat {
  const vals: number[] = [];
  for (const m of members) {
    const v = m[d];
    if (v !== null && v !== undefined) vals.push(v);
  }
  const ok = vals.length >= MIN_VALID_MEMBERS;
  return {
    mean: ok ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
    share: (pred) => (ok ? vals.filter(pred).length / vals.length : null),
  };
}

const toPct = (x: number | null) => (x === null ? null : Math.round(x * 100));

const RAD = Math.PI / 180;

/** Possible daylight hours (astronomical, ~2 min accuracy) for a YYYY-MM-DD at a latitude. */
export function daylightHours(date: string, latitude: number): number {
  const d = new Date(`${date}T12:00:00Z`);
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const n = Math.floor((d.getTime() - start) / 86_400_000);
  const decl = 23.44 * RAD * Math.sin(((2 * Math.PI) / 365) * (284 + n));
  const x = -Math.tan(latitude * RAD) * Math.tan(decl);
  if (x >= 1) return 0; // polar night
  if (x <= -1) return 24; // midnight sun
  return (24 / Math.PI) * Math.acos(x);
}

function isMonday(date: string): boolean {
  return new Date(`${date}T12:00:00Z`).getUTCDay() === 1;
}

function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

function mean(xs: (number | null)[]): number | null {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Longest runs (start,end inclusive) of consecutive days satisfying `ok`, in order. */
// eslint-disable-next-line sonarjs/cognitive-complexity
export function runsOf(flags: boolean[], minLen: number): [number, number][] {
  const out: [number, number][] = [];
  let s = -1;
  for (let i = 0; i <= flags.length; i++) {
    if (flags[i]) {
      if (s < 0) s = i;
    } else if (s >= 0) {
      if (i - s >= minLen) out.push([s, i - 1]);
      s = -1;
    }
  }
  return out;
}

function longest(runs: [number, number][]): [number, number] | null {
  let best: [number, number] | null = null;
  for (const r of runs) if (!best || r[1] - r[0] > best[1] - best[0]) best = r;
  return best;
}

/** EC46 weekly normal (mean − anomaly) of `variable` for each local date; null outside the weeks. */
export function weeklyNormals(
  weeks: SeasonalPeriod[],
  dates: string[],
  variable: 'temperature' | 'sunshine',
): (number | null)[] {
  return dates.map((d) => {
    const w = weeks.find((p) => p.start <= d && d <= addDays(p.start, 6));
    const v = w?.values[variable];
    return v && v.mean !== null && v.anomaly !== null ? v.mean - v.anomaly : null;
  });
}

/**
 * Headline anomaly levels over the window: the EC46 weeks overlapping the dates, day-weighted
 * (temperature = mean, sunshine = total scaled to the overlap), classified like the heatmap.
 */
// eslint-disable-next-line sonarjs/cognitive-complexity
export function headlineLevels(
  weeks: SeasonalPeriod[],
  dates: string[],
): { temp: AnomalyLevel | null; sun: AnomalyLevel | null } {
  // eslint-disable-next-line sonarjs/cognitive-complexity
  const level = (variable: 'temperature' | 'sunshine'): AnomalyLevel | null => {
    let days = 0;
    let anomaly = 0;
    let total = 0;
    for (const w of weeks) {
      const v = w.values[variable];
      const overlap = dates.filter((d) => w.start <= d && d <= addDays(w.start, 6)).length;
      if (!overlap || v.anomaly === null || v.mean === null) continue;
      const f = variable === 'sunshine' ? overlap / w.days : overlap;
      anomaly += v.anomaly * f;
      total += v.mean * f;
      days += overlap;
    }
    if (!days) return null;
    const agg: SeasonalValue =
      variable === 'temperature'
        ? { mean: total / days, anomaly: anomaly / days, probAbove: null }
        : { mean: total, anomaly, probAbove: null };
    return classifyAnomaly(variable, agg, days)?.level ?? null;
  };
  return { temp: level('temperature'), sun: level('sunshine') };
}

// --- per-day model ---

interface DayModel {
  info: DayInfo;
  tMean: number | null;
  /** share of members ≥ 50 % of the possible daylight / < 1 h / frost / ≥ 1 mm / ≥ 1 cm / ≥ strong gust */
  pSunny: number | null;
  pGrey: number | null;
  pFrost: number | null;
  pRain: number | null;
  pSnow: number | null;
  pGust: number | null;
  /** share of members ≥ 3 °C colder / warmer than the weekly normal */
  pCold: number | null;
  pWarm: number | null;
}

// eslint-disable-next-line sonarjs/cognitive-complexity
function skyOf(
  sunShare: number | null,
  precip: number | null,
  snow: number | null,
): SkyClass | null {
  if (snow !== null && snow >= SNOW_MEAN_CM) return 'snow';
  if (precip !== null && precip >= WET_DAY_MM) return 'rain';
  if (sunShare === null) return null;
  if (sunShare >= SUNNY_SHARE) return 'sun';
  return sunShare >= 0.2 ? 'partly' : 'cloud';
}

// eslint-disable-next-line sonarjs/cognitive-complexity
function buildDay(
  input: SummaryInput,
  sunMembers: (number | null)[][],
  i: number,
  tNormal: number | null,
): DayModel {
  const { raw, latitude } = input;
  const date = raw.times[i];
  const possibleS = daylightHours(date, latitude) * 3600;
  const tmax = dayStat(raw.vars.temperature_2m_max, i);
  const tmin = dayStat(raw.vars.temperature_2m_min, i);
  const rain = dayStat(raw.vars.precipitation_sum, i);
  const snow = dayStat(raw.vars.snowfall_sum, i);
  const sun = dayStat(sunMembers, i);
  const gust = dayStat(raw.vars.wind_gusts_10m_max, i);
  const sunShare = sun.mean !== null && possibleS > 0 ? sun.mean / possibleS : null;

  // Per-member daily mean temperature vs the weekly normal
  const dev: number[] = [];
  if (tNormal !== null) {
    raw.vars.temperature_2m_max.forEach((m, k) => {
      const a = m[i];
      const b = raw.vars.temperature_2m_min[k]?.[i];
      if (a !== null && a !== undefined && b !== null && b !== undefined) {
        dev.push((a + b) / 2 - tNormal);
      }
    });
  }
  const devShare = (pred: (v: number) => boolean) =>
    dev.length >= MIN_VALID_MEMBERS ? dev.filter(pred).length / dev.length : null;

  return {
    info: {
      date,
      weekStart: i > 0 && isMonday(date),
      sunHours: sun.mean === null ? null : sun.mean / 3600,
      sunShare,
      tMax: tmax.mean,
      tMin: tmin.mean,
      precip: rain.mean,
      snow: snow.mean,
      gust: gust.mean,
      sky: skyOf(sunShare, rain.mean, snow.mean),
      daylightH: possibleS / 3600,
      pSunny: toPct(possibleS > 0 ? sun.share((v) => v >= possibleS * SUNNY_SHARE) : null),
      pRain: toPct(rain.share((v) => v >= WET_DAY_MM)),
      pFrost: toPct(tmin.share((v) => v <= FROST_MAX_C)),
      pGust: toPct(gust.share((v) => v >= GUST_THRESHOLDS.strong)),
    },
    tMean: tmax.mean !== null && tmin.mean !== null ? (tmax.mean + tmin.mean) / 2 : null,
    pSunny: possibleS > 0 ? sun.share((v) => v >= possibleS * SUNNY_SHARE) : null,
    pGrey: sun.share((v) => v < GREY_SUN_HOURS * 3600),
    pFrost: tmin.share((v) => v <= FROST_MAX_C),
    pRain: rain.share((v) => v >= WET_DAY_MM),
    pSnow: snow.share((v) => v >= SNOW_MEMBER_CM),
    pGust: gust.share((v) => v >= GUST_THRESHOLDS.strong),
    pCold: devShare((v) => v <= -SPELL_DELTA_C),
    pWarm: devShare((v) => v >= SPELL_DELTA_C),
  };
}

const pct = (xs: (number | null)[]): number | null => {
  const m = mean(xs);
  return m === null ? null : Math.round(m * 100);
};

function point(over: Partial<KeyPoint> & Pick<KeyPoint, 'kind' | 'start' | 'end'>): KeyPoint {
  const base = POINT_WEIGHT[over.kind];
  return {
    value: 0,
    value2: null,
    peak: over.start,
    pct: null,
    level: null,
    fromToday: false,
    ...over,
    score: (over.score ?? base) - Math.min(over.start, 14) * 0.5,
  };
}

// --- candidates ---

// eslint-disable-next-line sonarjs/cognitive-complexity
function lightPoints(days: DayModel[]): KeyPoint[] {
  const out: KeyPoint[] = [];
  const range = (s: number, e: number) => days.slice(s, e + 1);

  const sunny = runsOf(
    days.map((d) => d.info.sunShare !== null && d.info.sunShare >= SUNNY_SHARE),
    1,
  );
  const sunRuns = sunny.filter(([s, e]) => e - s + 1 >= MIN_RUN_DAYS);
  // Best = longest; ties → more sun per day
  const hoursOf = ([s, e]: [number, number]) =>
    mean(range(s, e).map((d) => d.info.sunHours)) ?? 0;
  const pool = sunRuns.length ? sunRuns : sunny;
  const best = [...pool].sort(
    (a, b) => b[1] - b[0] - (a[1] - a[0]) || hoursOf(b) - hoursOf(a) || a[0] - b[0],
  )[0];
  if (best) {
    const hs = range(best[0], best[1]).map((d) => d.info.sunHours ?? 0);
    out.push(
      point({
        kind: 'sun',
        start: best[0],
        end: best[1],
        value: Math.min(...hs),
        value2: Math.max(...hs),
        pct: pct(range(best[0], best[1]).map((d) => d.pSunny)),
      }),
    );
  }

  const grey = longest(
    runsOf(
      days.map((d) => d.info.sunHours !== null && d.info.sunHours < GREY_SUN_HOURS),
      MIN_RUN_DAYS,
    ),
  );
  if (grey) {
    out.push(
      point({
        kind: 'grey',
        start: grey[0],
        end: grey[1],
        pct: pct(range(grey[0], grey[1]).map((d) => d.pGrey)),
      }),
    );
  }
  if (!out.length) {
    // Neither a sunny nor a grey run: still say how much sun to expect (mean h/day, best day)
    const hs = days.map((d) => d.info.sunHours);
    const known = hs.filter((h): h is number => h !== null);
    if (known.length) {
      const best = hs.indexOf(Math.max(...known));
      out.push(
        point({
          kind: 'sunavg',
          start: 0,
          end: days.length - 1,
          value: mean(known) ?? 0,
          value2: known[known.indexOf(Math.max(...known))],
          peak: best,
        }),
      );
    }
  }
  return out;
}

// eslint-disable-next-line sonarjs/cognitive-complexity
function coldPoints(days: DayModel[], tNormals: (number | null)[]): KeyPoint[] {
  const out: KeyPoint[] = [];
  const nights = days.map((d) => d.info.tMin !== null && d.info.tMin <= FROST_MAX_C);
  const count = nights.filter(Boolean).length;
  if (count > 0) {
    let coldest = -1;
    days.forEach((d, i) => {
      if (
        d.info.tMin !== null &&
        (coldest < 0 || d.info.tMin < (days[coldest].info.tMin ?? 99))
      ) {
        coldest = i;
      }
    });
    out.push(
      point({
        kind: 'frost',
        start: nights.indexOf(true),
        end: nights.lastIndexOf(true),
        value: count,
        value2: days[coldest].info.tMin,
        peak: coldest,
        pct: pct([days[coldest].pFrost]),
      }),
    );
  }

  const spell = (sign: 1 | -1, kind: 'cold' | 'warm') => {
    const flags = days.map((d, i) => {
      const n = tNormals[i];
      return d.tMean !== null && n !== null && sign * (d.tMean - n) >= SPELL_DELTA_C;
    });
    const run = longest(runsOf(flags, SPELL_MIN_DAYS));
    if (!run) return null;
    const slice = days.slice(run[0], run[1] + 1);
    const delta = mean(
      slice.map((d, k) => (d.tMean !== null ? d.tMean - (tNormals[run[0] + k] ?? 0) : null)),
    );
    return point({
      kind,
      start: run[0],
      end: run[1],
      value: Math.abs(delta ?? SPELL_DELTA_C),
      pct: pct(slice.map((d) => (kind === 'cold' ? d.pCold : d.pWarm))),
    });
  };
  const cold = spell(-1, 'cold');
  const warm = spell(1, 'warm');
  if (cold) out.push(cold);
  if (warm) out.push(warm);

  // Snow: first group of consecutive snowy days, peak day = most snow
  const snowy = days.map(
    (d, i) => (d.info.snow ?? 0) >= SNOW_MEAN_CM || (days[i].pSnow ?? 0) >= SNOW_MEMBER_SHARE,
  );
  const group = runsOf(snowy, 1)[0];
  if (group) {
    const slice = days.slice(group[0], group[1] + 1);
    const peakK = slice.reduce(
      (b, d, k) => ((d.info.snow ?? 0) > (slice[b].info.snow ?? 0) ? k : b),
      0,
    );
    out.push(
      point({
        kind: 'snow',
        start: group[0],
        end: group[1],
        value: slice[peakK].info.snow ?? 0,
        peak: group[0] + peakK,
        pct: pct([Math.max(...slice.map((d) => d.pSnow ?? 0))]),
      }),
    );
  }
  return out;
}

// eslint-disable-next-line sonarjs/cognitive-complexity
function wetPoints(days: DayModel[]): KeyPoint[] {
  const out: KeyPoint[] = [];
  let wettest = -1;
  days.forEach((d, i) => {
    if ((d.info.precip ?? 0) > (wettest < 0 ? 0 : (days[wettest].info.precip ?? 0)))
      wettest = i;
  });
  if (wettest >= 0 && (days[wettest].info.precip ?? 0) >= RAIN_DAY_MM) {
    const mm = days[wettest].info.precip ?? 0;
    out.push(
      point({
        kind: 'rain',
        start: wettest,
        end: wettest,
        value: mm,
        pct: pct([days[wettest].pRain]),
        score: mm >= RAIN_HEAVY_MM ? 70 : POINT_WEIGHT.rain,
      }),
    );
  }
  const wet = longest(
    runsOf(
      days.map((d) => (d.info.precip ?? 0) >= WET_DAY_MM),
      WET_SPELL_DAYS,
    ),
  );
  if (wet) {
    out.push(
      point({
        kind: 'wet',
        start: wet[0],
        end: wet[1],
        pct: pct(days.slice(wet[0], wet[1] + 1).map((d) => d.pRain)),
      }),
    );
  }
  const dry = longest(
    runsOf(
      days.map((d) => d.info.precip !== null && d.info.precip < DRY_DAY_MM),
      DRY_SPELL_DAYS,
    ),
  );
  if (dry) {
    const slice = days.slice(dry[0], dry[1] + 1);
    out.push(
      point({
        kind: 'dry',
        start: dry[0],
        end: dry[1],
        fromToday: dry[0] === 0,
        pct: pct(slice.map((d) => (d.pRain === null ? null : 1 - d.pRain))),
      }),
    );
  }
  return out;
}

const WIND_SCORE = { strong: 52, gale: 80, storm: 90 } as const;

function windPoints(days: DayModel[]): KeyPoint[] {
  let peak = -1;
  days.forEach((d, i) => {
    if ((d.info.gust ?? 0) > (peak < 0 ? 0 : (days[peak].info.gust ?? 0))) peak = i;
  });
  if (peak < 0) return [];
  const gust = days[peak].info.gust ?? 0;
  const level = getGustLevel(gust);
  if (level !== 'strong' && level !== 'gale' && level !== 'storm') return [];
  return [
    point({
      kind: 'wind',
      start: peak,
      end: peak,
      value: gust,
      level,
      pct: pct([days[peak].pGust]),
      score: WIND_SCORE[level],
    }),
  ];
}

const isLight = (p: KeyPoint) => p.kind === 'sun' || p.kind === 'sunavg' || p.kind === 'grey';

/** Top MAX_POINTS by score; a light item (sun / grey) is always kept when one exists. */
export function rankPoints(all: KeyPoint[]): KeyPoint[] {
  const sorted = [...all].sort((a, b) => b.score - a.score);
  const top = sorted.slice(0, MAX_POINTS);
  if (!top.some(isLight)) {
    const light = sorted.find(isLight);
    if (light) top.splice(MAX_POINTS - 1, 1, light);
  }
  return top.sort((a, b) => b.score - a.score);
}

export function buildFifteenDaySummary(input: SummaryInput): FifteenDaySummary {
  const { raw, weeks } = input;
  const dates = raw.times;
  const tNormals = weeklyNormals(weeks, dates, 'temperature');
  const sunNormals = weeklyNormals(weeks, dates, 'sunshine');
  // Sun members in seconds, aligned with the daily dates (empty when the hourly data is missing)
  const first = input.sun ? [...input.sun.values()][0] : undefined;
  const sunMembers = (first ?? []).map((_, m) =>
    dates.map((d) => {
      const h = input.sun?.get(d)?.[m];
      return h === null || h === undefined ? null : h * 3600;
    }),
  );
  const days = dates.map((_, i) => buildDay(input, sunMembers, i, tNormals[i]));

  const sunHours = days.map((d) => d.info.sunHours);
  const sunTotalH = sunHours.some((h) => h !== null)
    ? sunHours.reduce<number>((a, h) => a + (h ?? 0), 0)
    : null;
  const sunNormalH = sunNormals.every((n) => n !== null)
    ? sunNormals.reduce<number>((a, n) => a + (n ?? 0) / 7 / 3600, 0)
    : null;

  const points = rankPoints([
    ...lightPoints(days),
    ...coldPoints(days, tNormals),
    ...wetPoints(days),
    ...windPoints(days),
  ]);

  return {
    headline: headlineLevels(weeks, dates),
    sunTotalH,
    sunNormalH,
    points,
    days: days.map((d) => d.info),
  };
}
