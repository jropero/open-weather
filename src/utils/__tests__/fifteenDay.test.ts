import { describe, it, expect } from 'vite-plus/test';
import {
  DAILY_VARS,
  buildFifteenDaySummary,
  daylightHours,
  headlineLevels,
  parseEnsembleDaily,
  rankPoints,
  runsOf,
  weeklyNormals,
  type DailyVar,
  type KeyPoint,
  sunMembersByDay,
  type RawEnsembleDaily,
  type SunByDay,
} from '../fifteenDay';
import type { SeasonalPeriod } from '../../types/weather';

const N = 15;
const MEMBERS = 20;
const START = '2026-12-04'; // Friday
const times = Array.from({ length: N }, (_, i) =>
  new Date(Date.parse(`${START}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10),
);

type Gen = (day: number, member: number) => number | null;
type Over = Partial<Record<DailyVar | 'sunshine_duration', Gen>>;
type Fixture = RawEnsembleDaily & { sun: SunByDay };

/** Raw ensemble with neutral defaults (6 °C / 2 °C, dry, 3 h sun, calm), overridable per variable. */
function raw(over: Over = {}): Fixture {
  const def: Record<DailyVar, Gen> = {
    temperature_2m_max: () => 6,
    temperature_2m_min: () => 2,
    precipitation_sum: () => 0,
    snowfall_sum: () => 0,
    wind_gusts_10m_max: () => 20,
  };
  const vars = {} as RawEnsembleDaily['vars'];
  for (const v of DAILY_VARS) {
    const g = over[v] ?? def[v];
    vars[v] = Array.from({ length: MEMBERS }, (_, m) => times.map((_, d) => g(d, m)));
  }
  // Sun (seconds in the generators) comes from the hourly ensemble: member day totals in hours
  const sunGen = over.sunshine_duration ?? (() => 3 * 3600);
  const sun: SunByDay = new Map(
    times.map((date, d) => [
      date,
      Array.from({ length: MEMBERS }, (_, m) => {
        const v = sunGen(d, m);
        return v === null ? null : v / 3600;
      }),
    ]),
  );
  return { times, timezone: 'Europe/Zurich', vars, sun };
}

const build = (r: Fixture, weeks: SeasonalPeriod[] = []) =>
  buildFifteenDaySummary({ raw: r, latitude: 47.5, weeks, sun: r.sun });
const kinds = (r: Fixture, weeks: SeasonalPeriod[] = []) =>
  build(r, weeks).points.map((p) => p.kind);

function week(start: string, over: { temp?: [number, number]; sun?: [number, number] } = {}) {
  const val = (x?: [number, number]) => ({
    mean: x ? x[0] : null,
    anomaly: x ? x[1] : null,
    probAbove: null,
  });
  return {
    start,
    end: start,
    days: 7,
    inProgress: false,
    confidence: 'medium',
    agreement: null,
    values: {
      temperature: val(over.temp),
      sunshine: val(over.sun),
      precipitation: val(),
      pressure: val(),
      snowfall: val(),
    },
  } as unknown as SeasonalPeriod;
}

describe('runsOf', () => {
  it('finds runs of at least minLen', () => {
    expect(runsOf([true, true, false, true, false, true, true, true], 2)).toEqual([
      [0, 1],
      [5, 7],
    ]);
  });
});

describe('daylightHours', () => {
  it('is short in Basel in December and long in June', () => {
    expect(daylightHours('2026-12-21', 47.5)).toBeGreaterThan(8);
    expect(daylightHours('2026-12-21', 47.5)).toBeLessThan(8.6);
    expect(daylightHours('2026-06-21', 47.5)).toBeGreaterThan(15.5);
  });
  it('handles polar night / midnight sun', () => {
    expect(daylightHours('2026-12-21', 80)).toBe(0);
    expect(daylightHours('2026-06-21', 80)).toBe(24);
  });
});

describe('parseEnsembleDaily', () => {
  it('collects control + member columns per variable', () => {
    const daily: Record<string, unknown> = { time: ['2026-12-04'] };
    for (const v of DAILY_VARS) {
      daily[v] = [1];
      daily[`${v}_member01`] = [2];
      daily[`${v}_member02`] = [null];
    }
    const r = parseEnsembleDaily({ daily, timezone: 'Europe/Zurich' });
    expect(r?.vars.precipitation_sum).toEqual([[1], [2], [null]]);
    expect(r?.timezone).toBe('Europe/Zurich');
  });
  it('returns null without data', () => {
    expect(parseEnsembleDaily({})).toBeNull();
    expect(parseEnsembleDaily({ daily: { time: [] } })).toBeNull();
  });
});

describe('light points', () => {
  it('finds the best sunny run with hours and %', () => {
    // ~8.3 h daylight → sunny ≥ 4.1 h. Days 8–10 have 6 h for every member, day 9 for 3/4 of members
    const r = raw({
      sunshine_duration: (d, m) => {
        if (d < 8 || d > 10) return 3 * 3600;
        return d === 9 && m % 4 === 0 ? 0 : 6 * 3600;
      },
    });
    const p = build(r).points.find((x) => x.kind === 'sun')!;
    expect([p.start, p.end]).toEqual([8, 10]);
    expect(Math.round(p.value2!)).toBe(6);
    expect(p.pct).toBe(Math.round(((1 + 0.75 + 1) / 3) * 100));
  });
  it('finds a grey run of at least 2 days', () => {
    const r = raw({ sunshine_duration: (d) => (d >= 5 && d <= 7 ? 1800 : 3 * 3600) });
    const p = build(r).points.find((x) => x.kind === 'grey')!;
    expect([p.start, p.end]).toEqual([5, 7]);
    expect(p.pct).toBe(100);
  });
  it('ignores a single grey day', () => {
    const r = raw({ sunshine_duration: (d) => (d === 5 ? 0 : 3 * 3600) });
    expect(kinds(r)).not.toContain('grey');
  });
  it('missing members are never read as 0 (no grey from nulls)', () => {
    const r = raw({ sunshine_duration: (d) => (d >= 5 && d <= 7 ? null : 3 * 3600) });
    expect(kinds(r)).not.toContain('grey');
    expect(build(r).days[6].sunHours).toBeNull();
  });
});

describe('cold points', () => {
  it('counts frost nights and finds the coldest', () => {
    const r = raw({
      temperature_2m_min: (d) => ({ 3: -2, 10: -7, 11: -1 })[d] ?? 2,
    });
    const p = build(r).points.find((x) => x.kind === 'frost')!;
    expect(p.value).toBe(3);
    expect(p.peak).toBe(10);
    expect(p.value2).toBe(-7);
    expect(p.pct).toBe(100);
  });
  it('has no frost point above 0 °C', () => {
    expect(kinds(raw())).not.toContain('frost');
  });
  it('detects a cold spell against the weekly normal', () => {
    // normal 6 °C, daily mean 4 → none; days 1–4 at mean −1 → 7 below
    const r = raw({
      temperature_2m_max: (d) => (d >= 1 && d <= 4 ? 1 : 6),
      temperature_2m_min: (d) => (d >= 1 && d <= 4 ? -3 : 6),
    });
    const weeks = [week('2026-11-30', { temp: [6, 0] }), week('2026-12-07', { temp: [6, 0] })];
    const p = build(r, weeks).points.find((x) => x.kind === 'cold')!;
    expect([p.start, p.end]).toEqual([1, 4]);
    expect(Math.round(p.value)).toBe(7);
  });
  it('needs 3 days for a spell', () => {
    const r = raw({
      temperature_2m_max: (d) => (d <= 1 ? -10 : 6),
      temperature_2m_min: (d) => (d <= 1 ? -12 : 6),
    });
    expect(kinds(r, [week('2026-11-30', { temp: [6, 0] })])).not.toContain('cold');
  });
  it('detects snow days with peak amount', () => {
    const r = raw({ snowfall_sum: (d) => ({ 6: 1, 7: 3 })[d] ?? 0 });
    const p = build(r).points.find((x) => x.kind === 'snow')!;
    expect([p.start, p.end, p.peak]).toEqual([6, 7, 7]);
    expect(p.value).toBe(3);
  });
  it('snow also counts when ≥ 30 % of members have ≥ 1 cm', () => {
    const r = raw({ snowfall_sum: (d, m) => (d === 4 && m < 8 ? 1.2 : 0) });
    expect(kinds(r)).toContain('snow');
  });
});

describe('wet / dry / wind points', () => {
  it('finds the wettest day with its probability', () => {
    const r = raw({
      precipitation_sum: (d, m) => {
        if (d !== 9) return 0;
        return m % 2 ? 10 : 6;
      },
    });
    const p = build(r).points.find((x) => x.kind === 'rain')!;
    expect(p.peak).toBe(9);
    expect(Math.round(p.value)).toBe(8);
    expect(p.pct).toBe(100);
  });
  it('heavy rain outranks a plain wet day', () => {
    const heavy = build(raw({ precipitation_sum: (d) => (d === 3 ? 20 : 0) })).points.find(
      (x) => x.kind === 'rain',
    )!;
    const plain = build(raw({ precipitation_sum: (d) => (d === 3 ? 6 : 0) })).points.find(
      (x) => x.kind === 'rain',
    )!;
    expect(heavy.score).toBeGreaterThan(plain.score);
  });
  it('detects a wet spell and a dry spell from today', () => {
    const r = raw({ precipitation_sum: (d) => (d >= 8 && d <= 10 ? 2 : 0) });
    const pts = build(r).points;
    expect(pts.find((x) => x.kind === 'wet')).toMatchObject({ start: 8, end: 10 });
    const dry = pts.find((x) => x.kind === 'dry');
    expect(dry).toMatchObject({ start: 0, end: 7, fromToday: true, pct: 100 });
  });
  it('flags strong gusts only from the strong threshold', () => {
    expect(kinds(raw({ wind_gusts_10m_max: () => 35 }))).not.toContain('wind');
    const p = build(raw({ wind_gusts_10m_max: (d) => (d === 5 ? 65 : 20) })).points.find(
      (x) => x.kind === 'wind',
    )!;
    expect(p.level).toBe('gale');
    expect(p.peak).toBe(5);
  });
});

describe('ranking', () => {
  const pt = (kind: KeyPoint['kind'], score: number): KeyPoint => ({
    kind,
    start: 0,
    end: 0,
    value: 0,
    value2: null,
    peak: 0,
    pct: null,
    level: null,
    fromToday: false,
    score,
  });
  it('orders by score and caps at 5', () => {
    const r = rankPoints(
      ['snow', 'rain', 'frost', 'cold', 'wet', 'dry'].map((k, i) => pt(k as never, 90 - i)),
    );
    expect(r).toHaveLength(5);
    expect(r[0].kind).toBe('snow');
  });
  it('always keeps a light item when one exists', () => {
    const r = rankPoints([
      ...['snow', 'rain', 'frost', 'cold', 'wet', 'dry'].map((k, i) => pt(k as never, 90 - i)),
      pt('sun', 10),
    ]);
    expect(r.map((p) => p.kind)).toContain('sun');
    expect(r).toHaveLength(5);
  });
  it('sooner events score slightly higher', () => {
    const a = build(raw({ snowfall_sum: (d) => (d === 2 ? 3 : 0) })).points.find(
      (x) => x.kind === 'snow',
    )!;
    const b = build(raw({ snowfall_sum: (d) => (d === 12 ? 3 : 0) })).points.find(
      (x) => x.kind === 'snow',
    )!;
    expect(a.score).toBeGreaterThan(b.score);
  });
});

describe('days and headline', () => {
  it('buckets by the given local dates and marks Mondays', () => {
    const s = build(raw());
    expect(s.days).toHaveLength(15);
    expect(s.days[0].date).toBe('2026-12-04');
    expect(s.days.filter((d) => d.weekStart).map((d) => d.date)).toEqual([
      '2026-12-07',
      '2026-12-14',
    ]);
  });
  it('picks sky icons from sun share, rain and snow', () => {
    const s = build(
      raw({
        sunshine_duration: (d) => (d === 1 ? 7 * 3600 : 3 * 3600),
        precipitation_sum: (d) => (d === 2 ? 3 : 0),
        snowfall_sum: (d) => (d === 3 ? 2 : 0),
      }),
    );
    expect(s.days[1].sky).toBe('sun');
    expect(s.days[2].sky).toBe('rain');
    expect(s.days[3].sky).toBe('snow');
    expect(s.days[0].sky).toBe('partly');
  });
  it('headline levels come from the day-weighted weekly anomalies', () => {
    const dates = times;
    const weeks = [
      week('2026-11-30', { temp: [4, -2], sun: [10 * 3600, 5 * 3600] }),
      week('2026-12-07', { temp: [4, -2], sun: [10 * 3600, 5 * 3600] }),
      week('2026-12-14', { temp: [4, -2], sun: [10 * 3600, 5 * 3600] }),
    ];
    const h = headlineLevels(weeks, dates);
    expect(h.temp).toBe(-2);
    expect(h.sun).toBe(2);
  });
  it('headline is null without anomalies', () => {
    expect(headlineLevels([], times)).toEqual({ temp: null, sun: null });
    expect(headlineLevels([week('2026-11-30')], times)).toEqual({ temp: null, sun: null });
  });
  it('weekly normals = mean − anomaly, null outside the weeks', () => {
    const n = weeklyNormals([week('2026-12-07', { temp: [4, -2] })], times, 'temperature');
    expect(n[0]).toBeNull();
    expect(n[3]).toBe(6);
  });
  it('totals sun and its normal', () => {
    const weeks = [
      week('2026-11-30', { sun: [7 * 3 * 3600, 0] }),
      week('2026-12-07', { sun: [7 * 3 * 3600, 0] }),
      week('2026-12-14', { sun: [7 * 3 * 3600, 0] }),
    ];
    const s = build(raw(), weeks);
    expect(s.sunTotalH).toBeCloseTo(45);
    expect(s.sunNormalH).toBeCloseTo(45);
    expect(build(raw()).sunNormalH).toBeNull();
  });
});

describe('sun source and fallback', () => {
  it('daily sun is not requested (hourly ensemble is used)', () => {
    expect(DAILY_VARS as readonly string[]).not.toContain('sunshine_duration');
  });
  it('without hourly sun there is no sun data', () => {
    const r = raw();
    const s = buildFifteenDaySummary({ raw: r, latitude: 47.5, weeks: [] });
    expect(s.days.every((d) => d.sunHours === null)).toBe(true);
    expect(s.sunTotalH).toBeNull();
    expect(s.points.some((p) => p.kind === 'sunavg')).toBe(false);
  });
  it('adds a mean-sun fallback when no sunny or grey run exists', () => {
    // 2.5 h every day: below 50 % of ~8 h daylight, above grey (1 h); day 6 is the best (4 h)
    const r = raw({ sunshine_duration: (d) => (d === 6 ? 4 * 3600 : 2.5 * 3600) });
    const s = build(r);
    const p = s.points.find((x) => x.kind === 'sunavg')!;
    expect(p).toBeDefined();
    expect(p.peak).toBe(6);
    expect(p.value).toBeCloseTo((14 * 2.5 + 4) / 15);
    expect(p.value2).toBeCloseTo(4);
  });
  it('fallback survives a crowded top 5', () => {
    const r = raw({
      sunshine_duration: () => 2.5 * 3600,
      snowfall_sum: (d) => (d === 2 ? 3 : 0),
      precipitation_sum: (d) => (d === 3 ? 20 : 0),
      temperature_2m_min: () => -3,
      wind_gusts_10m_max: (d) => (d === 4 ? 70 : 20),
    });
    expect(kinds(r)).toContain('sunavg');
  });
  it('no fallback when a sunny run exists', () => {
    const r = raw({ sunshine_duration: (d) => (d <= 2 ? 6 * 3600 : 2.5 * 3600) });
    expect(kinds(r)).not.toContain('sunavg');
    expect(kinds(r)).toContain('sun');
  });
  it('maps hourly day totals to one entry per local day', () => {
    const mk = (iso: string, v: number) => ({
      time: Date.parse(iso),
      stats: null,
      members: [v, null],
    });
    const m = sunMembersByDay(
      [
        mk('2026-12-04T10:00:00Z', 5),
        mk('2026-12-04T11:00:00Z', 5),
        mk('2026-12-05T10:00:00Z', 2),
      ],
      'Europe/Zurich',
    );
    expect(m.get('2026-12-04')).toEqual([5, null]);
    expect(m.get('2026-12-05')).toEqual([2, null]);
  });
  it('exposes day detail data (daylight, member shares)', () => {
    const d = build(raw({ precipitation_sum: (day, m) => (day === 1 && m < 10 ? 3 : 0) }))
      .days[1];
    expect(d.pRain).toBe(50);
    expect(d.daylightH).toBeGreaterThan(8);
    expect(d.pSunny).toBe(0);
  });
});
