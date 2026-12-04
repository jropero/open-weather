import { describe, it, expect } from 'vite-plus/test';
import { buildSunDays, daylightWindow, luxBarPct, sumSunHours } from '../sunDays';
import type { DailyWeather, SummaryHour } from '../../types/weather';

const H = 3600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

function hour(ms: number, over: Partial<SummaryHour> = {}): SummaryHour {
  return {
    time: iso(ms),
    temperature: 5,
    apparentTemperature: 4,
    precipitation: 0,
    precipProbability: 0,
    snowfall: 0,
    weatherCode: 0,
    windGusts: 0,
    cloudCover: 0,
    isDay: true,
    sunshine: 1800,
    directRadiation: 200,
    diffuseRadiation: 50,
    ...over,
  };
}

function daily(
  date: string,
  sunrise: number,
  sunset: number,
  over: Partial<DailyWeather> = {},
) {
  return {
    date,
    weatherCode: 0,
    maxTemp: 8,
    minTemp: 1,
    meanPressure: 1013,
    humidity: 70,
    precipitation: 0,
    precipitationProbability: 0,
    windSpeed: 10,
    sunshineDuration: 7200,
    precipitationHours: 0,
    sunrise: iso(sunrise),
    sunset: iso(sunset),
    ...over,
  } as DailyWeather;
}

const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i * H);

// UTC timezone: 2024-12-04, sunrise 07:30, sunset 16:20
const D0 = Date.UTC(2024, 11, 4);
const hours = range(D0 - 24 * H, 96).map((ms) => hour(ms));
const dl = [
  daily('2024-12-04', D0 + 7.5 * H, D0 + 16.33 * H),
  daily('2024-12-05', D0 + 31.5 * H, D0 + 40.33 * H),
];

describe('buildSunDays', () => {
  it('covers sunrise hour through sunset hour', () => {
    const days = buildSunDays(hours, dl, D0 + 6 * H, 'UTC');
    expect(days.map((d) => d.key)).toEqual(['today', 'tomorrow']);
    expect(days[0].hours.map((h) => h.hour)).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(days[0].hours.at(-1)?.hasSunset).toBe(true);
    expect(days[0].min).toBe(1);
    expect(days[0].max).toBe(8);
  });

  it('flags past and current hours', () => {
    const [today] = buildSunDays(hours, dl, D0 + 10.5 * H, 'UTC');
    const by = (hr: number) => today.hours.find((h) => h.hour === hr);
    expect(by(9)?.past).toBe(true);
    expect(by(10)?.current).toBe(true);
    expect(by(10)?.past).toBe(false);
    expect(by(11)?.past).toBe(false);
  });

  it('hides today after sunset', () => {
    const days = buildSunDays(hours, dl, D0 + 17 * H, 'UTC');
    expect(days.map((d) => d.key)).toEqual(['tomorrow']);
  });

  it('carries the lux estimate per hour, null when radiation is missing', () => {
    const hs = hours.map((h, i) => (i === 56 ? { ...h, directRadiation: null } : h));
    const [today] = buildSunDays(hs, dl, D0 + 6 * H, 'UTC');
    expect(today.hours[0].lux).toBe(26000);
    const tomorrow = buildSunDays(hs, dl, D0 + 6 * H, 'UTC')[1];
    expect(tomorrow.hours[1].lux).toBeNull();
    expect(tomorrow.hours[2].lux).toBe(26000);
  });

  it('sums sunshine hours and falls back to the daily value', () => {
    const [today] = buildSunDays(hours, dl, D0 + 6 * H, 'UTC');
    expect(today.sunHours).toBe(5); // 10 hours x 30 min
    const noSun = hours.map((h) => ({ ...h, sunshine: null }));
    const [d] = buildSunDays(noSun, dl, D0 + 6 * H, 'UTC');
    expect(d.sunHours).toBe(2);
    expect(d.hours.every((h) => h.sunMin === null)).toBe(true);
  });

  it('groups by local date in a far timezone (Auckland, UTC+13 in December)', () => {
    // Local 2024-12-04 spans UTC 2024-12-03T11:00 .. 12-04T11:00; sunrise 05:45 local, sunset 20:30 local
    const L0 = Date.UTC(2024, 11, 3, 11);
    const dAuck = [
      daily('2024-12-04', L0 + 5.75 * H, L0 + 20.5 * H),
      daily('2024-12-05', L0 + 29.75 * H, L0 + 44.5 * H),
    ];
    const hs = range(L0 - 30 * H, 96).map((ms) => hour(ms));
    const days = buildSunDays(hs, dAuck, L0 + 2 * H, 'Pacific/Auckland');
    expect(days[0].date).toBe('2024-12-04');
    expect(days[0].hours[0].hour).toBe(5); // 05:45 local
    expect(days[0].hours.at(-1)?.hour).toBe(20);
    expect(days[0].hours.length).toBeGreaterThan(12);
  });
});

describe('light verdict', () => {
  it('bright day with ranges and "now" start', () => {
    const [today] = buildSunDays(hours, dl, D0 + 12.5 * H, 'UTC');
    expect(today.light?.verdict).toBe('bright'); // 200*100 + 50*120 = 26k lux
    expect(today.light?.ranges[0]).toEqual({ from: 7, to: 17 });
    expect(today.light?.startsNow).toBe(true);
  });

  it('grey and dark days', () => {
    const grey = hours.map((h) => ({ ...h, directRadiation: 10, diffuseRadiation: 30 }));
    expect(buildSunDays(grey, dl, D0 + 6 * H, 'UTC')[0].light?.verdict).toBe('dim');
    const dark = hours.map((h) => ({ ...h, directRadiation: 0, diffuseRadiation: 5 }));
    expect(buildSunDays(dark, dl, D0 + 6 * H, 'UTC')[0].light?.verdict).toBe('dark');
  });

  it('no radiation data → no verdict', () => {
    const none = hours.map((h) => ({ ...h, directRadiation: null, diffuseRadiation: null }));
    expect(buildSunDays(none, dl, D0 + 6 * H, 'UTC')[0].light).toBeNull();
  });
});

describe('helpers', () => {
  it('luxBarPct is a log scale 500 lux → 8 %, 100k → 100 %', () => {
    expect(luxBarPct(500)).toBeCloseTo(8);
    expect(luxBarPct(100000)).toBeCloseTo(100);
    expect(luxBarPct(10)).toBeCloseTo(8);
    expect(luxBarPct(10000)).toBeGreaterThan(luxBarPct(2000));
  });

  it('sumSunHours ignores nulls and returns null when all missing', () => {
    expect(sumSunHours([1800, null, 1800])).toBe(1);
    expect(sumSunHours([null, null])).toBeNull();
  });

  it('daylightWindow falls back to isDay without sun times', () => {
    const hs = [
      { ...hour(D0), ms: D0, hour: 0, date: 'd', isDay: false },
      { ...hour(D0 + 12 * H), ms: D0 + 12 * H, hour: 12, date: 'd', isDay: true },
    ];
    expect(daylightWindow(hs, null, null).map((h) => h.hour)).toEqual([12]);
  });
});
