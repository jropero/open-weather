import { describe, expect, it } from 'vite-plus/test';
import {
  buildTempComparison,
  critterFor,
  feltBand,
  feltBarPct,
  feltTemperature,
  getPenguinFelt,
  penguinCount,
  shrimpCount,
} from '../tempCompare';

const row = (id: string, temperature: number, extra = {}) => ({
  id,
  temperature,
  humidity: 50,
  windSpeed: 0,
  ...extra,
});

describe('critter counts', () => {
  it('penguins by wind chill', () => {
    expect(penguinCount(5)).toBe(1);
    expect(penguinCount(-5)).toBe(2);
    expect(penguinCount(-20)).toBe(3);
    expect(penguinCount(-30)).toBe(4);
  });
  it('shrimp by Thom index, capped at 4', () => {
    expect(shrimpCount(15)).toBe(0);
    expect(shrimpCount(21)).toBe(2);
    expect(shrimpCount(40)).toBe(4);
  });
  it('picks penguin below 10 °C, shrimp when hot and humid, none when comfortable', () => {
    expect(critterFor(row('a', 3))?.kind).toBe('penguin');
    expect(critterFor(row('b', 32, { humidity: 80 }))?.kind).toBe('shrimp');
    expect(critterFor(row('c', 18))).toBeNull();
  });
});

describe('felt temperature', () => {
  it('prefers apparent, then wind chill, then air temp', () => {
    expect(feltTemperature(4, 1, 8)).toBe(4);
    expect(feltTemperature(null, 1, 8)).toBe(1);
    expect(feltTemperature(undefined, undefined, 8)).toBe(8);
    expect(getPenguinFelt(2.6, 0)).toBe(3);
  });
  it('bands', () => {
    expect(feltBand(-3)).toBe('freezing');
    expect(feltBand(7)).toBe('cold');
    expect(feltBand(15)).toBe('mild');
    expect(feltBand(24)).toBe('warm');
    expect(feltBand(30)).toBe('hot');
  });
});

describe('buildTempComparison', () => {
  it('returns null without rows', () => {
    expect(buildTempComparison([])).toBeNull();
  });
  it('sorts warmest first, pads the scale and flags the current city', () => {
    const c = buildTempComparison(
      [
        row('a', 5, { apparent: 2.4 }),
        row('b', 20, { apparent: 21.2 }),
        row('c', 12, { apparent: 11 }),
      ],
      'c',
    )!;
    expect(c.entries.map((e) => e.id)).toEqual(['b', 'c', 'a']);
    expect(c.lo).toBe(0);
    expect(c.hi).toBe(24);
    expect(c.entries[1].isCurrent).toBe(true);
  });
  it('bar percentage is clamped on the shared scale', () => {
    expect(feltBarPct(12, 0, 24)).toBe(50);
    expect(feltBarPct(-5, 0, 24)).toBe(0);
    expect(feltBarPct(30, 0, 24)).toBe(100);
  });
});
