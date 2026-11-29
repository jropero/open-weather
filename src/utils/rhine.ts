// Rhine data at Basel, published by the Canton of Basel-Stadt through Opendatasoft:
// - 100243: water level at the Klingentalfähre, one reading every 5 minutes
// - 100046: continuous Rhine measurements (RUES Weil am Rhein), 15-minute averages
// `pegel` is metres above sea level; `rus_w_o_s3_te` is water temperature in °C.

export interface RhineReading {
  /** Epoch milliseconds (UTC). */
  time: number;
  /** Water level in metres above sea level. */
  level: number;
}

export interface RhineSummary {
  /** Newest reading. */
  current: RhineReading;
  /** Change against the reading ~1 h / 3 h / 24 h earlier, in whole centimetres. */
  change1h: number | null;
  change3h: number | null;
  change24h: number | null;
  /** Change across the whole selected window (e.g. 7 days), in whole centimetres. */
  changeRange: number | null;
  /** Lowest and highest level inside the selected window (metres). */
  min: number;
  max: number;
  /** Readings inside the selected window, oldest first (sparkline data). */
  readings: RhineReading[];
}

export interface RhineTemperatureReading {
  /** Epoch milliseconds (UTC). */
  time: number;
  /** Water temperature in °C. */
  temperature: number;
  /** Electrical conductivity in µS/cm (same RUES row, when present). */
  conductivity?: number | null;
  /** Dissolved oxygen in mg/L (same RUES row, when present). */
  oxygen?: number | null;
  /** pH value (same RUES row, when present). */
  ph?: number | null;
}

export interface RhineTemperatureSummary {
  current: RhineTemperatureReading;
  /** Change across the selected window, in °C with one decimal. */
  changeRange: number | null;
  min: number;
  max: number;
  readings: RhineTemperatureReading[];
}

export interface RhineTurbidityReading {
  /** Epoch milliseconds (UTC). */
  time: number;
  /** Turbidity in FNU. */
  turbidity: number;
}

export interface RhineTurbiditySummary {
  current: RhineTurbidityReading;
  /** Change across the selected window, in FNU with one decimal. */
  changeRange: number | null;
  min: number;
  max: number;
  readings: RhineTurbidityReading[];
}

export interface RhineDischargeReading {
  /** Epoch milliseconds (UTC). */
  time: number;
  /** Discharge in m³/s. */
  discharge: number;
  /** Water level at the same station in metres above sea level, when present. */
  level?: number | null;
}

export interface FloodThresholds {
  station: string;
  /** Upper bounds of danger levels 1–4 in m³/s; above the last bound is level 5. */
  bounds: [number, number, number, number];
}

export type FloodLevel = 1 | 2 | 3 | 4 | 5;

export interface RhineForecastPoint {
  /** Epoch milliseconds (UTC). */
  time: number;
  /** Forecast water level in metres above sea level. */
  level: number;
}

export interface RhineForecast {
  /** Model name, e.g. "IFS". */
  method: string;
  /** Publication time of the run (epoch ms). */
  issuedAt: number;
  /** Points of that run, oldest first. */
  points: RhineForecastPoint[];
}

const HOUR_MS = 60 * 60 * 1000;

function toReading(row: unknown): RhineReading | null {
  if (!row || typeof row !== 'object') return null;
  const { timestamp, pegel } = row as { timestamp?: unknown; pegel?: unknown };
  if (typeof timestamp !== 'string' || typeof pegel !== 'number' || !Number.isFinite(pegel)) {
    return null;
  }
  const time = Date.parse(timestamp);
  return Number.isFinite(time) ? { time, level: pegel } : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toTemperatureReading(row: unknown): RhineTemperatureReading | null {
  if (!row || typeof row !== 'object') return null;
  const { startzeitpunkt, rus_w_o_s3_te, rus_w_o_s3_lf, rus_w_o_s3_o2, rus_w_o_s3_ph } =
    row as Record<string, unknown>;
  if (
    typeof startzeitpunkt !== 'string' ||
    typeof rus_w_o_s3_te !== 'number' ||
    !Number.isFinite(rus_w_o_s3_te)
  ) {
    return null;
  }
  const time = Date.parse(startzeitpunkt);
  if (!Number.isFinite(time)) return null;
  return {
    time,
    temperature: rus_w_o_s3_te,
    conductivity: numberOrNull(rus_w_o_s3_lf),
    oxygen: numberOrNull(rus_w_o_s3_o2),
    ph: numberOrNull(rus_w_o_s3_ph),
  };
}

function toTurbidityReading(row: unknown): RhineTurbidityReading | null {
  if (!row || typeof row !== 'object') return null;
  const { startzeitpunkt, rus_w_o_ms_tr } = row as Record<string, unknown>;
  if (
    typeof startzeitpunkt !== 'string' ||
    typeof rus_w_o_ms_tr !== 'number' ||
    !Number.isFinite(rus_w_o_ms_tr)
  ) {
    return null;
  }
  const time = Date.parse(startzeitpunkt);
  return Number.isFinite(time) ? { time, turbidity: rus_w_o_ms_tr } : null;
}

function toDischargeReading(row: unknown): RhineDischargeReading | null {
  if (!row || typeof row !== 'object') return null;
  const { timestamp, abfluss, pegel } = row as Record<string, unknown>;
  if (
    typeof timestamp !== 'string' ||
    typeof abfluss !== 'number' ||
    !Number.isFinite(abfluss)
  ) {
    return null;
  }
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time)) return null;
  return { time, discharge: abfluss, level: numberOrNull(pegel) };
}

function toFloodThresholds(row: unknown): FloodThresholds | null {
  if (!row || typeof row !== 'object') return null;
  const { station_name, wl1, wl2, wl3, wl4 } = row as Record<string, unknown>;
  const bounds = [wl1, wl2, wl3, wl4];
  if (!bounds.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  return {
    station: typeof station_name === 'string' ? station_name : '',
    bounds: bounds as [number, number, number, number],
  };
}

interface ForecastRow {
  time: number;
  level: number;
  method: string;
  issuedAt: number;
}

function toForecastRow(row: unknown): ForecastRow | null {
  if (!row || typeof row !== 'object') return null;
  const { timestamp, wasserstand, methode, ausgegeben_an } = row as Record<string, unknown>;
  if (
    typeof timestamp !== 'string' ||
    typeof wasserstand !== 'number' ||
    !Number.isFinite(wasserstand) ||
    typeof ausgegeben_an !== 'string'
  ) {
    return null;
  }
  const time = Date.parse(timestamp);
  const issuedAt = Date.parse(ausgegeben_an);
  if (!Number.isFinite(time) || !Number.isFinite(issuedAt)) return null;
  return {
    time,
    level: wasserstand,
    method: typeof methode === 'string' ? methode : '',
    issuedAt,
  };
}

/** Rows from either `{ results: [...] }` (records endpoint) or a plain array (exports endpoint). */
function rowsOf(payload: unknown): unknown[] {
  const rows = Array.isArray(payload)
    ? payload
    : (payload as { results?: unknown } | null)?.results;
  return Array.isArray(rows) ? rows : [];
}

function dedupeByTime<T extends { time: number }>(
  rows: unknown[],
  toItem: (row: unknown) => T | null,
): T[] {
  const byTime = new Map<number, T>();
  for (const row of rows) {
    const item = toItem(row);
    if (item) byTime.set(item.time, item);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

/** Parse a water-level response into readings, oldest first. */
export function parseRhineReadings(payload: unknown): RhineReading[] {
  return dedupeByTime(rowsOf(payload), toReading);
}

/** Parse a water-temperature response into readings, oldest first. */
export function parseRhineTemperatures(payload: unknown): RhineTemperatureReading[] {
  return dedupeByTime(rowsOf(payload), toTemperatureReading);
}

/** Parse a turbidity response (hourly means, FNU) into readings, oldest first. */
export function parseRhineTurbidity(payload: unknown): RhineTurbidityReading[] {
  return dedupeByTime(rowsOf(payload), toTurbidityReading);
}

/** Parse a discharge response (m³/s) into readings, oldest first. */
export function parseRhineDischarge(payload: unknown): RhineDischargeReading[] {
  return dedupeByTime(rowsOf(payload), toDischargeReading);
}

/**
 * Pick the Rhine flood thresholds (station 2289) out of the multi-station table.
 * Returns null when the station is missing.
 */
export function parseFloodThresholds(payload: unknown): FloodThresholds | null {
  for (const row of rowsOf(payload)) {
    const thresholds = toFloodThresholds(row);
    if (thresholds && thresholds.station.includes('Rhein')) return thresholds;
  }
  return null;
}

/** Danger level 1–5 for a discharge in m³/s, using the official station bounds. */
export function floodLevel(discharge: number, thresholds: FloodThresholds): FloodLevel {
  const [wl1, wl2, wl3, wl4] = thresholds.bounds;
  if (discharge < wl1) return 1;
  if (discharge < wl2) return 2;
  if (discharge < wl3) return 3;
  if (discharge < wl4) return 4;
  return 5;
}

/**
 * Parse the forecast table into one forecast per model, keeping each model's newest run.
 * Sorted by issue time (newest first), then by horizon length.
 */
interface ForecastRun {
  issuedAt: number;
  points: RhineForecastPoint[];
}

function addForecastRow(byMethod: Map<string, ForecastRun>, row: unknown): void {
  const item = toForecastRow(row);
  if (!item || !item.method || item.method === 'gemessen') return;

  const existing = byMethod.get(item.method);
  if (!existing || item.issuedAt > existing.issuedAt) {
    byMethod.set(item.method, { issuedAt: item.issuedAt, points: [] });
  }
  const run = byMethod.get(item.method);
  if (run && item.issuedAt === run.issuedAt) {
    run.points.push({ time: item.time, level: item.level });
  }
}

export function parseRhineForecast(payload: unknown): RhineForecast[] {
  const byMethod = new Map<string, ForecastRun>();
  for (const row of rowsOf(payload)) addForecastRow(byMethod, row);

  return [...byMethod.entries()]
    .map(([method, run]) => ({
      method,
      issuedAt: run.issuedAt,
      points: run.points.sort((a, b) => a.time - b.time),
    }))
    .filter((forecast) => forecast.points.length > 0)
    .sort((a, b) => b.issuedAt - a.issuedAt || b.points.length - a.points.length);
}

/** Last value at or before `target`, or null when the series does not reach that far back. */
function valueAtOrBefore<T extends { time: number }>(
  readings: T[],
  target: number,
  value: (reading: T) => number,
): number | null {
  let found: number | null = null;
  for (const reading of readings) {
    if (reading.time > target) break;
    found = value(reading);
  }
  return found;
}

/**
 * Current level, 1 h / 3 h / 24 h changes (cm), the change across `rangeHours` and the
 * min/max range of that window. Null when empty.
 */
export function summarizeRhine(readings: RhineReading[], rangeHours = 24): RhineSummary | null {
  if (readings.length === 0) return null;

  const sorted = [...readings].sort((a, b) => a.time - b.time);
  const current = sorted[sorted.length - 1];
  const cutoff = current.time - rangeHours * HOUR_MS;
  const inRange = sorted.filter((r) => r.time >= cutoff);
  const levels = inRange.map((r) => r.level);

  const change = (hours: number): number | null => {
    const past = valueAtOrBefore(sorted, current.time - hours * HOUR_MS, (r) => r.level);
    return past === null ? null : Math.round((current.level - past) * 100);
  };

  // Across the window: compare with the oldest reading actually available in it, so a
  // short history still gives a meaningful 7-day change instead of a dash.
  const changeRange =
    inRange.length > 1 ? Math.round((current.level - inRange[0].level) * 100) : null;

  return {
    current,
    change1h: change(1),
    change3h: change(3),
    change24h: change(24),
    changeRange,
    min: Math.min(...levels),
    max: Math.max(...levels),
    readings: inRange,
  };
}

/** Current water temperature, its change across `rangeHours` and the min/max of that window. */
export function summarizeRhineTemperature(
  readings: RhineTemperatureReading[],
  rangeHours = 24,
): RhineTemperatureSummary | null {
  if (readings.length === 0) return null;

  const sorted = [...readings].sort((a, b) => a.time - b.time);
  const current = sorted[sorted.length - 1];
  const cutoff = current.time - rangeHours * HOUR_MS;
  const inRange = sorted.filter((r) => r.time >= cutoff);
  const temperatures = inRange.map((r) => r.temperature);
  const changeRange =
    inRange.length > 1
      ? Math.round((current.temperature - inRange[0].temperature) * 10) / 10
      : null;

  return {
    current,
    changeRange,
    min: Math.min(...temperatures),
    max: Math.max(...temperatures),
    readings: inRange,
  };
}

/** Current turbidity, its change across `rangeHours` and the min/max of that window. */
export function summarizeRhineTurbidity(
  readings: RhineTurbidityReading[],
  rangeHours = 24,
): RhineTurbiditySummary | null {
  if (readings.length === 0) return null;

  const sorted = [...readings].sort((a, b) => a.time - b.time);
  const current = sorted[sorted.length - 1];
  const cutoff = current.time - rangeHours * HOUR_MS;
  const inRange = sorted.filter((r) => r.time >= cutoff);
  const values = inRange.map((r) => r.turbidity);
  const changeRange =
    inRange.length > 1
      ? Math.round((current.turbidity - inRange[0].turbidity) * 10) / 10
      : null;

  return {
    current,
    changeRange,
    min: Math.min(...values),
    max: Math.max(...values),
    readings: inRange,
  };
}

/** Average readings into at most `maxPoints` buckets, so 5-minute jitter doesn't fill the line. */
function downsample<T extends { time: number }>(
  readings: T[],
  maxPoints: number,
  value: (reading: T) => number,
): { time: number; value: number }[] {
  if (readings.length <= maxPoints) {
    return readings.map((r) => ({ time: r.time, value: value(r) }));
  }

  const bucket = readings.length / maxPoints;
  return Array.from({ length: maxPoints }, (_, i) => {
    const start = Math.floor(i * bucket);
    const end = Math.max(Math.floor((i + 1) * bucket), start + 1);
    const slice = readings.slice(start, end);
    const average = slice.reduce((sum, r) => sum + value(r), 0) / slice.length;
    return { time: slice[Math.floor(slice.length / 2)].time, value: average };
  });
}

/**
 * SVG polyline points for a sparkline of the given readings.
 * Empty string when there is nothing to draw; a flat series is centred.
 */
export function buildSparkline<T extends { time: number }>(
  readings: T[],
  value: (reading: T) => number,
  width = 300,
  height = 48,
  padding = 4,
  maxPoints = 60,
): string {
  if (readings.length === 0) return '';

  const points = downsample(readings, maxPoints, value);
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const innerHeight = Math.max(0, height - padding * 2);
  const round = (n: number) => Math.round(n * 100) / 100;

  const x = (index: number) =>
    points.length === 1 ? width / 2 : (index / (points.length - 1)) * width;
  const y = (v: number) =>
    span === 0 ? height / 2 : padding + (1 - (v - min) / span) * innerHeight;

  return points.map((p, i) => `${round(x(i))},${round(y(p.value))}`).join(' ');
}
