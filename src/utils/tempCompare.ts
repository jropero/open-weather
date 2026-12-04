import { getThomsDiscomfortIndex, getWindChillIndex } from './weatherCodes';

// Felt-temperature comparison across cities, with the penguin (wind chill) / shrimp (Thom) index.

export const CRITTER_MAX = 4;
/** Below this air temperature the penguin index (wind chill) applies, above it the shrimp one. */
export const PENGUIN_BELOW_C = 10;

export interface TempCompareRow {
  id: string;
  temperature: number;
  humidity: number;
  windSpeed: number;
  /** `apparent_temperature` from the API (null/undefined when missing). */
  apparent?: number | null;
}

export type FeltBand = 'freezing' | 'cold' | 'mild' | 'warm' | 'hot';

export interface Critter {
  kind: 'penguin' | 'shrimp';
  count: number;
}

export interface TempCompareEntry {
  id: string;
  felt: number;
  band: FeltBand;
  critter: Critter | null;
  isCurrent: boolean;
}

export interface TempComparison {
  entries: TempCompareEntry[];
  lo: number;
  hi: number;
}

export function penguinCount(wci: number): number {
  if (wci > 0) return 1;
  if (wci > -10) return 2;
  return wci > -25 ? 3 : 4;
}

export function shrimpCount(thom: number): number {
  return Math.min(CRITTER_MAX, Math.floor(Math.max(0, thom - 15) / 3));
}

/** The single felt temperature: API apparent temperature, else wind chill (< 10 °C), else the air temperature. */
export function feltTemperature(
  apparent: number | null | undefined,
  windChill: number | undefined,
  temperature = 0,
): number {
  if (typeof apparent === 'number' && Number.isFinite(apparent)) return apparent;
  return windChill ?? temperature;
}

/** Hero caption value: felt temperature rounded (wind-chill fallback). */
export function getPenguinFelt(
  apparent: number | null | undefined,
  windChill: number | undefined,
): number {
  return Math.round(feltTemperature(apparent, windChill));
}

export function feltBand(felt: number): FeltBand {
  if (felt <= 0) return 'freezing';
  if (felt <= 10) return 'cold';
  if (felt <= 20) return 'mild';
  if (felt <= 26) return 'warm';
  return 'hot';
}

/** Penguins below 10 °C, shrimp from Thom's DI otherwise; null when neither index shows anything. */
export function critterFor(r: TempCompareRow): Critter | null {
  if (r.temperature < PENGUIN_BELOW_C) {
    const wci = getWindChillIndex(r.temperature, r.windSpeed).value;
    return { kind: 'penguin', count: penguinCount(wci) };
  }
  const count = shrimpCount(getThomsDiscomfortIndex(r.temperature, r.humidity).value);
  return count > 0 ? { kind: 'shrimp', count } : null;
}

function toEntry(r: TempCompareRow, currentId?: string | null): TempCompareEntry {
  const wci =
    r.temperature < PENGUIN_BELOW_C
      ? getWindChillIndex(r.temperature, r.windSpeed).value
      : undefined;
  const felt = feltTemperature(r.apparent, wci, r.temperature);
  return {
    id: r.id,
    felt,
    band: feltBand(felt),
    critter: critterFor(r),
    isCurrent: r.id === currentId,
  };
}

/** Entries sorted warmest first on a shared padded scale; null without rows. */
export function buildTempComparison(
  rows: TempCompareRow[],
  currentId?: string | null,
): TempComparison | null {
  const entries = rows
    .filter((r) => Number.isFinite(r.temperature))
    .map((r) => toEntry(r, currentId))
    .sort((a, b) => b.felt - a.felt);
  if (entries.length === 0) return null;
  const lo = Math.floor(entries[entries.length - 1].felt) - 2;
  const hi = Math.ceil(entries[0].felt) + 2;
  return { entries, lo, hi };
}

/** Bar fill 0–100 % on the shared scale. */
export function feltBarPct(felt: number, lo: number, hi: number): number {
  if (hi <= lo) return 0;
  return Math.max(0, Math.min(100, ((felt - lo) / (hi - lo)) * 100));
}
