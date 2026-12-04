import { useEffect, useState } from 'react';
import { PREDEFINED_LOCATIONS } from '../constants/locations';
import type { Location } from '../types/weather';
import { isAbortError } from '../utils/fetchUtils';

// One request per city (predefined + saved locations) (current felt temperature + light, today's sunshine), cached as a whole.

const CACHE_KEY = 'other_locations_cache_v4';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

export const COMPARE_LOCATIONS = PREDEFINED_LOCATIONS.filter((loc) => loc.id !== 'gps');

export interface CityComparisonData {
  location: Location;
  weather: {
    temperature: number;
    apparent: number | null;
    humidity: number;
    windSpeed: number;
    directRadiation: number | null;
    diffuseRadiation: number | null;
    isDay: boolean | null;
    sunHours: number | null;
  } | null;
}

interface CacheEntry {
  timestamp: number;
  data: CityComparisonData[];
}

function readCache(): CacheEntry | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    return Date.now() - entry.timestamp < CACHE_TTL ? entry : null;
  } catch {
    return null; // corrupt cache — fetch instead
  }
}

// Only successful cities are stored, so a failed one is retried next time; the timestamp of a
// still-valid cache is kept when cities are added (e.g. a newly saved location), so the TTL holds.
function writeCache(data: CityComparisonData[], timestamp: number) {
  try {
    const ok = data.filter((d) => d.weather);
    localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp, data: ok }));
  } catch {
    /* storage full */
  }
}

function parseWeather({ current, daily }: any): CityComparisonData['weather'] {
  const sunSeconds = daily?.sunshine_duration?.[0];
  return {
    temperature: current.temperature_2m,
    apparent: current.apparent_temperature ?? null,
    humidity: current.relative_humidity_2m,
    windSpeed: current.wind_speed_10m ?? 0,
    directRadiation: current.direct_radiation ?? null,
    diffuseRadiation: current.diffuse_radiation ?? null,
    isDay: current.is_day == null ? null : current.is_day === 1,
    sunHours: sunSeconds == null ? null : sunSeconds / 3600,
  };
}

async function fetchCity(loc: Location, signal: AbortSignal): Promise<CityComparisonData> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,direct_radiation,diffuse_radiation,is_day&daily=sunshine_duration&forecast_days=1&timezone=auto`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('Failed to fetch');
    return { location: loc, weather: parseWeather(await res.json()) };
  } catch (e) {
    if (!isAbortError(e)) console.warn('City comparison fetch failed', loc.id);
    return { location: loc, weather: null };
  }
}

/** Cached rows for these locations, in the given order (missing ones left out). */
function pick(rows: CityComparisonData[], locations: Location[]): CityComparisonData[] {
  return locations.flatMap((l) => rows.filter((d) => d.location.id === l.id).slice(0, 1));
}

/**
 * Data for the given locations (predefined cities + saved ones). Only locations not in the
 * cache are fetched; requests are aborted when the list changes or on unmount.
 */
export function useCityComparison(locations: Location[]) {
  const ids = locations.map((l) => l.id).join('|');
  const [data, setData] = useState<CityComparisonData[]>(() =>
    pick(readCache()?.data ?? [], locations),
  );
  const [loading, setLoading] = useState(data.length === 0);

  useEffect(() => {
    const cache = readCache();
    const cached = cache?.data ?? [];
    const missing = locations.filter((l) => !cached.some((d) => d.location.id === l.id));
    if (missing.length === 0) {
      setData(pick(cached, locations));
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void Promise.all(missing.map((l) => fetchCity(l, controller.signal))).then((fetched) => {
      if (controller.signal.aborted) return;
      const merged = [...cached, ...fetched];
      writeCache(merged, cache?.timestamp ?? Date.now());
      setData(pick(merged, locations));
      setLoading(false);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the location ids
  }, [ids]);

  return { data, loading };
}
