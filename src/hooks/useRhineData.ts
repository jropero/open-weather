import { useCallback, useEffect, useState } from 'react';
import { isAbortError } from '../utils/fetchUtils';
import {
  parseFloodThresholds,
  parseRhineDischarge,
  parseRhineForecast,
  parseRhineReadings,
  parseRhineTemperatures,
  parseRhineTurbidity,
  type FloodThresholds,
  type RhineDischargeReading,
  type RhineForecast,
  type RhineReading,
  type RhineTemperatureReading,
  type RhineTurbidityReading,
} from '../utils/rhine';

// Open Data Basel-Stadt, all pulled for the last 7 days and sliced client-side:
// - 100243 water level (5 min), 100046 temperature + water quality (15 min)
// - 100089 discharge (5 min), 100323 turbidity (hourly), 100244 flood thresholds
// - 100271 hydrological forecast (whole table, it is small)
const LEVEL_ENDPOINT =
  'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100243/exports/json';
const TEMP_ENDPOINT =
  'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100046/exports/json';
const DISCHARGE_ENDPOINT =
  'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100089/exports/json';
const TURBIDITY_ENDPOINT =
  'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100323/exports/json';
const THRESHOLDS_ENDPOINT =
  'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100244/records';
const FORECAST_ENDPOINT =
  'https://data.bs.ch/api/explore/v2.1/catalog/datasets/100271/exports/json';
const RANGE_DAYS = 7;
const REFRESH_MS = 5 * 60 * 1000;

function exportUrl(endpoint: string, field: string, select: string, since: string): string {
  const params = new URLSearchParams({
    where: `${field} >= '${since}'`,
    select,
    order_by: field,
    limit: '5000',
  });
  return `${endpoint}?${params.toString()}`;
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

interface RhineData {
  level: RhineReading[];
  temperature: RhineTemperatureReading[];
  discharge: RhineDischargeReading[];
  turbidity: RhineTurbidityReading[];
  thresholds: FloodThresholds | null;
  forecast: RhineForecast[];
}

/** Optional datasets: a failure must not hide the level and temperature. */
async function optional<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch {
    return fallback;
  }
}

async function fetchRhineData(signal: AbortSignal): Promise<RhineData> {
  const since = new Date(Date.now() - RANGE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const [
    levelPayload,
    temperaturePayload,
    dischargePayload,
    turbidityPayload,
    thresholdsPayload,
    forecastPayload,
  ] = await Promise.all([
    fetchJson(exportUrl(LEVEL_ENDPOINT, 'timestamp', 'timestamp,pegel', since), signal),
    fetchJson(
      exportUrl(
        TEMP_ENDPOINT,
        'startzeitpunkt',
        'startzeitpunkt,rus_w_o_s3_te,rus_w_o_s3_lf,rus_w_o_s3_o2,rus_w_o_s3_ph',
        since,
      ),
      signal,
    ),
    optional(
      fetchJson(
        exportUrl(DISCHARGE_ENDPOINT, 'timestamp', 'timestamp,abfluss,pegel', since),
        signal,
      ),
      [],
    ),
    optional(
      fetchJson(
        exportUrl(TURBIDITY_ENDPOINT, 'startzeitpunkt', 'startzeitpunkt,rus_w_o_ms_tr', since),
        signal,
      ),
      [],
    ),
    optional(fetchJson(`${THRESHOLDS_ENDPOINT}?limit=100`, signal), []),
    optional(
      fetchJson(
        `${FORECAST_ENDPOINT}?select=timestamp,wasserstand,methode,ausgegeben_an&limit=5000`,
        signal,
      ),
      [],
    ),
  ]);

  const level = parseRhineReadings(levelPayload);
  if (level.length === 0) throw new Error('No Rhine readings');

  return {
    level,
    temperature: parseRhineTemperatures(temperaturePayload),
    discharge: parseRhineDischarge(dischargePayload),
    turbidity: parseRhineTurbidity(turbidityPayload),
    thresholds: parseFloodThresholds(thresholdsPayload),
    forecast: parseRhineForecast(forecastPayload),
  };
}

type Setter<T> = (value: T) => void;

function applyData(
  data: RhineData,
  setData: Setter<RhineData>,
  setError: Setter<string | null>,
) {
  setData(data);
  setError(null);
}

function applyError(err: unknown, setError: Setter<string | null>) {
  if (!isAbortError(err)) setError(err instanceof Error ? err.message : String(err));
}

/**
 * Rhine data at Basel for the last 7 days, plus discharge, turbidity, flood thresholds
 * and the hydrological forecast. Refetches every 5 minutes while the tab is visible.
 */
export function useRhineData() {
  const [data, setData] = useState<RhineData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const refresh = useCallback(() => setReloadToken((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let mounted = true;

    async function load() {
      try {
        const next = await fetchRhineData(signal);
        if (mounted) applyData(next, setData, setError);
      } catch (err) {
        if (mounted) applyError(err, setError);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void load();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);

    return () => {
      mounted = false;
      controller.abort();
      clearInterval(id);
    };
  }, [reloadToken]);

  return {
    level: data?.level ?? null,
    temperature: data?.temperature ?? null,
    discharge: data?.discharge ?? null,
    turbidity: data?.turbidity ?? null,
    thresholds: data?.thresholds ?? null,
    forecast: data?.forecast ?? null,
    loading,
    error,
    refresh,
  };
}
