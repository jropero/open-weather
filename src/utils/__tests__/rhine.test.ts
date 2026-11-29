import { describe, it, expect } from 'vite-plus/test';
import {
  buildSparkline,
  floodLevel,
  parseFloodThresholds,
  parseRhineDischarge,
  parseRhineForecast,
  parseRhineReadings,
  parseRhineTemperatures,
  parseRhineTurbidity,
  summarizeRhine,
  summarizeRhineTemperature,
  summarizeRhineTurbidity,
  type RhineReading,
  type RhineTemperatureReading,
} from '../rhine';

const HOUR = 60 * 60 * 1000;
const STEP = 5 * 60 * 1000;
const T = Date.UTC(2026, 10, 29, 17, 0); // 2026-11-29 17:00 UTC

function series(): RhineReading[] {
  // 25 h of 5-minute readings at 244.80 m, then four anchors
  const readings: RhineReading[] = [];
  for (let i = 0; i <= 288; i++) {
    readings.push({ time: T - 24 * HOUR + i * STEP, level: 244.8 });
  }
  const set = (hoursAgo: number, level: number) => {
    readings[288 - hoursAgo * 12].level = level;
  };
  set(24, 244.7);
  set(3, 244.9);
  set(1, 244.8);
  set(0, 244.86);
  return readings;
}

describe('parseRhineReadings', () => {
  it('accepts a plain array (exports endpoint), drops junk, dedupes and sorts', () => {
    const readings = parseRhineReadings([
      { timestamp: '2026-11-29T16:50:00+00:00', pegel: 244.86 },
      { timestamp: '2026-11-29T16:45:00+00:00', pegel: 244.85 },
      { timestamp: '2026-11-29T16:50:00+00:00', pegel: 244.87 },
      { timestamp: 'not a date', pegel: 1 },
      { timestamp: '2026-11-29T16:40:00+00:00', pegel: 'x' },
      null,
    ]);

    expect(readings).toHaveLength(2);
    expect(readings.map((r) => r.level)).toEqual([244.85, 244.87]);
    expect(readings[0].time).toBeLessThan(readings[1].time);
  });

  it('also accepts the records envelope and rejects unexpected payloads', () => {
    const readings = parseRhineReadings({
      results: [{ timestamp: '2026-11-29T16:50:00+00:00', pegel: 244.86 }],
    });
    expect(readings).toEqual([
      { time: Date.parse('2026-11-29T16:50:00+00:00'), level: 244.86 },
    ]);
    expect(parseRhineReadings(null)).toEqual([]);
    expect(parseRhineReadings({ results: 'nope' })).toEqual([]);
  });
});

describe('parseRhineTemperatures', () => {
  it('reads startzeitpunkt + rus_w_o_s3_te and ignores invalid rows', () => {
    const readings = parseRhineTemperatures([
      { startzeitpunkt: '2026-11-29T16:45:00+00:00', rus_w_o_s3_te: 8.51 },
      { startzeitpunkt: '2026-11-29T16:30:00+00:00', rus_w_o_s3_te: 8.5 },
      { startzeitpunkt: '2026-11-29T16:45:00+00:00', rus_w_o_s3_te: 8.52 },
      { startzeitpunkt: '2026-11-29T16:15:00+00:00', rus_w_o_s3_te: null },
      null,
    ]);

    expect(readings.map((r) => r.temperature)).toEqual([8.5, 8.52]);
    expect(readings[0].time).toBeLessThan(readings[1].time);
  });

  it('carries the water-quality fields from the same row', () => {
    const [reading] = parseRhineTemperatures([
      {
        startzeitpunkt: '2026-11-29T16:45:00+00:00',
        rus_w_o_s3_te: 8.51,
        rus_w_o_s3_lf: 390.8,
        rus_w_o_s3_o2: 10.59,
        rus_w_o_s3_ph: 7.92,
      },
    ]);
    expect(reading.conductivity).toBe(390.8);
    expect(reading.oxygen).toBe(10.59);
    expect(reading.ph).toBe(7.92);
  });
});

describe('parseRhineTurbidity', () => {
  it('reads hourly turbidity in FNU and ignores invalid rows', () => {
    const readings = parseRhineTurbidity([
      { startzeitpunkt: '2026-11-29T15:00:00+00:00', rus_w_o_ms_tr: 4.0 },
      { startzeitpunkt: '2026-11-29T14:00:00+00:00', rus_w_o_ms_tr: 3.8 },
      { startzeitpunkt: '2026-11-29T13:00:00+00:00', rus_w_o_ms_tr: 'x' },
      null,
    ]);

    expect(readings.map((r) => r.turbidity)).toEqual([3.8, 4]);
    expect(readings[0].time).toBeLessThan(readings[1].time);
  });
});

describe('parseRhineDischarge', () => {
  it('reads discharge and the matching level', () => {
    const [reading] = parseRhineDischarge([
      { timestamp: '2026-11-29T17:00:00+00:00', abfluss: 662.759, pegel: 245.229 },
    ]);
    expect(reading.discharge).toBeCloseTo(662.759);
    expect(reading.level).toBeCloseTo(245.229);
  });
});

describe('flood thresholds', () => {
  const table = [
    {
      station_id: '2106',
      station_name: 'Birs - Münchenstein',
      wl1: 140,
      wl2: 220,
      wl3: 280,
      wl4: 350,
    },
    {
      station_id: '2289',
      station_name: 'Rhein - Basel, Rheinhalle',
      wl1: 2550,
      wl2: 3050,
      wl3: 3700,
      wl4: 4700,
    },
  ];

  it('picks the Rhine row out of the multi-station table', () => {
    expect(parseFloodThresholds({ results: table })).toEqual({
      station: 'Rhein - Basel, Rheinhalle',
      bounds: [2550, 3050, 3700, 4700],
    });
    expect(parseFloodThresholds([])).toBeNull();
  });

  it('maps discharge to the official 1–5 danger scale', () => {
    const thresholds = parseFloodThresholds(table);
    if (!thresholds) throw new Error('missing thresholds');
    expect(floodLevel(663, thresholds)).toBe(1);
    expect(floodLevel(2550, thresholds)).toBe(2);
    expect(floodLevel(3049, thresholds)).toBe(2);
    expect(floodLevel(3700, thresholds)).toBe(4);
    expect(floodLevel(4700, thresholds)).toBe(5);
  });
});

describe('summarizeRhineTurbidity', () => {
  it('reports the current value and change across the window', () => {
    const summary = summarizeRhineTurbidity(
      [
        { time: T - 24 * HOUR, turbidity: 3.0 },
        { time: T - 3 * HOUR, turbidity: 3.6 },
        { time: T, turbidity: 4.0 },
      ],
      24,
    );
    expect(summary?.current.turbidity).toBe(4);
    expect(summary?.changeRange).toBe(1);
    expect(summary?.min).toBe(3);
    expect(summary?.max).toBe(4);
    expect(summarizeRhineTurbidity([])).toBeNull();
  });
});

describe('parseRhineForecast', () => {
  const rows = [
    {
      timestamp: '2026-11-30T00:00:00+00:00',
      wasserstand: 245.1,
      methode: 'IFS',
      ausgegeben_an: '2026-11-28T23:26:00+00:00',
    },
    {
      timestamp: '2026-11-30T01:00:00+00:00',
      wasserstand: 245.05,
      methode: 'IFS',
      ausgegeben_an: '2026-11-28T23:26:00+00:00',
    },
    {
      timestamp: '2026-11-30T00:00:00+00:00',
      wasserstand: 244.9,
      methode: 'IFS',
      ausgegeben_an: '2026-11-29T11:26:00+00:00',
    },
    {
      timestamp: '2026-11-30T00:00:00+00:00',
      wasserstand: 245.2,
      methode: 'ICON-CH2-EPS',
      ausgegeben_an: '2026-11-29T11:26:00+00:00',
    },
    {
      timestamp: '2026-11-30T01:00:00+00:00',
      wasserstand: 245.15,
      methode: 'ICON-CH2-EPS',
      ausgegeben_an: '2026-11-29T11:26:00+00:00',
    },
    {
      timestamp: '2026-11-29T16:00:00+00:00',
      wasserstand: 245.23,
      methode: 'gemessen',
      ausgegeben_an: '2026-11-29T16:25:00+00:00',
    },
  ];

  it('keeps only each model’s newest run and drops measured rows', () => {
    const forecasts = parseRhineForecast(rows);
    expect(forecasts.map((f) => f.method)).toEqual(['ICON-CH2-EPS', 'IFS']);
    expect(forecasts[1].issuedAt).toBe(Date.parse('2026-11-29T11:26:00+00:00'));
    expect(forecasts[1].points).toHaveLength(1);
    expect(forecasts[1].points[0].level).toBe(244.9);
  });
});

describe('summarizeRhine', () => {
  it('reports the current level, changes in cm and the 24 h range', () => {
    const summary = summarizeRhine(series(), 24);
    expect(summary).not.toBeNull();
    expect(summary?.current.level).toBe(244.86);
    expect(summary?.change1h).toBe(6);
    expect(summary?.change3h).toBe(-4);
    expect(summary?.change24h).toBe(16);
    expect(summary?.changeRange).toBe(16);
    expect(summary?.min).toBe(244.7);
    expect(summary?.max).toBe(244.9);
    expect(summary?.readings).toHaveLength(289);
    expect(summary?.readings[0].time).toBeLessThan(
      summary?.readings[summary.readings.length - 1].time ?? 0,
    );
  });

  it('slices the window for the shorter tabs', () => {
    const summary = summarizeRhine(series(), 1);
    expect(summary?.changeRange).toBe(6);
    expect(summary?.min).toBe(244.8);
    expect(summary?.max).toBe(244.86);
    expect(summary?.readings).toHaveLength(13);
  });

  it('sorts unordered input and works with a short history', () => {
    const short: RhineReading[] = [
      { time: T, level: 244.9 },
      { time: T - HOUR, level: 244.8 },
    ];
    const summary = summarizeRhine(short);
    expect(summary?.change1h).toBe(10);
    expect(summary?.change3h).toBeNull();
    expect(summary?.change24h).toBeNull();
    // Only 1 h of history: the range change falls back to the oldest reading in the window
    expect(summary?.changeRange).toBe(10);
    expect(summary?.readings.map((r) => r.level)).toEqual([244.8, 244.9]);
  });

  it('returns null without readings', () => {
    expect(summarizeRhine([])).toBeNull();
  });
});

describe('summarizeRhineTemperature', () => {
  const temps: RhineTemperatureReading[] = [
    { time: T - 48 * HOUR, temperature: 9.0 },
    { time: T - 24 * HOUR, temperature: 8.8 },
    { time: T - 3 * HOUR, temperature: 8.7 },
    { time: T, temperature: 8.5 },
  ];

  it('reports the current temperature and its change across the window', () => {
    const day = summarizeRhineTemperature(temps, 24);
    expect(day?.current.temperature).toBe(8.5);
    expect(day?.changeRange).toBe(-0.3);
    expect(day?.min).toBe(8.5);
    expect(day?.max).toBe(8.8);
    expect(day?.readings).toHaveLength(3);

    const week = summarizeRhineTemperature(temps, 168);
    expect(week?.changeRange).toBe(-0.5);
    expect(week?.min).toBe(8.5);
    expect(week?.max).toBe(9);
    expect(week?.readings).toHaveLength(4);
  });

  it('returns null without readings', () => {
    expect(summarizeRhineTemperature([])).toBeNull();
  });
});

describe('buildSparkline', () => {
  it('maps min/max levels across the width', () => {
    expect(
      buildSparkline(
        [
          { time: 0, level: 244 },
          { time: 1, level: 245 },
        ],
        (r) => r.level,
        300,
        48,
        4,
      ),
    ).toBe('0,44 300,4');
  });

  it('centres a flat series and handles one point', () => {
    expect(
      buildSparkline(
        [
          { time: 0, level: 245 },
          { time: 1, level: 245 },
        ],
        (r) => r.level,
        300,
        48,
      ),
    ).toBe('0,24 300,24');
    expect(buildSparkline([{ time: 0, level: 245 }], (r) => r.level, 300, 48)).toBe('150,24');
  });

  it('downsamples long series to the point budget', () => {
    const long: RhineReading[] = Array.from({ length: 120 }, (_, i) => ({
      time: i,
      level: i % 2 === 0 ? 244 : 245,
    }));
    const points = buildSparkline(long, (r) => r.level, 300, 48, 4, 60);
    expect(points.split(' ')).toHaveLength(60);
  });

  it('is empty without readings', () => {
    expect(buildSparkline<RhineReading>([], (r) => r.level)).toBe('');
  });
});
