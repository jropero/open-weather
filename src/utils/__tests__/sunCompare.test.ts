import { describe, expect, it } from 'vite-plus/test';
import { buildSunComparison } from '../sunCompare';

const day = (id: string, d: number, f: number, sunHours: number | null = null) => ({
  id,
  direct: d,
  diffuse: f,
  isDay: true,
  sunHours,
});

describe('buildSunComparison', () => {
  it('sorts by lux desc, night then no data last, and flags leader/current', () => {
    const c = buildSunComparison(
      [
        { id: 'none', sunHours: 9 },
        { id: 'night', direct: 0, diffuse: 0, isDay: false, sunHours: 8 },
        day('dim', 10, 40),
        day('bright', 400, 100),
      ],
      'dim',
    )!;
    expect(c.entries.map((e) => e.id)).toEqual(['bright', 'dim', 'night', 'none']);
    expect(c.leaderId).toBe('bright');
    expect(c.entries[1].isCurrent).toBe(true);
    expect(c.entries[3].now.kind).toBe('none');
  });

  it('ties fall back to sun hours; missing hours stay null', () => {
    const c = buildSunComparison([day('a', 100, 50, null), day('b', 100, 50, 3)])!;
    expect(c.entries.map((e) => e.id)).toEqual(['b', 'a']);
    expect(c.entries[1].sunHours).toBeNull();
  });

  it('no leader when the best light is below 2000 lux', () => {
    expect(buildSunComparison([day('a', 5, 5)])!.leaderId).toBeNull();
  });

  it('returns null when nothing has data', () => {
    expect(buildSunComparison([{ id: 'a' }, { id: 'b', sunHours: null }])).toBeNull();
  });
});
