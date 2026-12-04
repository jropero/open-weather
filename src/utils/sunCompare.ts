import { currentLight, DARK_LUX, type LightLevel } from './daylight';

// Sunshine comparison for a fixed set of cities: current estimated light + today's sunshine hours.

export const SUN_COMPARE_IDS = ['basel', 'barcelona', 'madrid', 'corral', 'lagartera'] as const;

export interface SunCompareRow {
  id: string;
  direct?: number | null;
  diffuse?: number | null;
  isDay?: boolean | null;
  /** Today's sunshine in hours (null when missing). */
  sunHours?: number | null;
}

export type SunNow =
  | { kind: 'day'; lux: number; level: LightLevel }
  | { kind: 'night' }
  | { kind: 'none' };

export interface SunCompareEntry {
  id: string;
  now: SunNow;
  sunHours: number | null;
  isCurrent: boolean;
}

export interface SunComparison {
  entries: SunCompareEntry[];
  leaderId: string | null;
}

function toNow(r: SunCompareRow): SunNow {
  const light = currentLight(r.direct, r.diffuse, r.isDay);
  if (!light) return { kind: 'none' };
  if (light.kind === 'night') return { kind: 'night' };
  return { kind: 'day', lux: light.lux, level: light.level };
}

// day (by lux desc) < night < no data
const RANK = { day: 0, night: 1, none: 2 } as const;

function compare(a: SunCompareEntry, b: SunCompareEntry): number {
  if (a.now.kind !== b.now.kind) return RANK[a.now.kind] - RANK[b.now.kind];
  if (a.now.kind === 'day' && b.now.kind === 'day' && a.now.lux !== b.now.lux) {
    return b.now.lux - a.now.lux;
  }
  return (b.sunHours ?? -1) - (a.sunHours ?? -1);
}

/** Entries sorted by current lux (night / no data last, then by today's sun hours); null when no row has data. */
export function buildSunComparison(
  rows: SunCompareRow[],
  currentId?: string | null,
): SunComparison | null {
  const entries = rows
    .map((r) => ({
      id: r.id,
      now: toNow(r),
      sunHours: r.sunHours ?? null,
      isCurrent: r.id === currentId,
    }))
    .sort(compare);
  if (!entries.some((e) => e.now.kind !== 'none' || e.sunHours !== null)) return null;
  const first = entries[0];
  const leaderId = first.now.kind === 'day' && first.now.lux >= DARK_LUX ? first.id : null;
  return { entries, leaderId };
}
