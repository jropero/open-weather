import { useEffect, useState } from 'react';
import { PREDEFINED_LOCATIONS } from '../constants/locations';
import type { Location } from '../types/weather';
import { isAbortError } from '../utils/fetchUtils';

// One request per predefined city (current felt temperature + light, today's sunshine), cached as a whole.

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

function readCache(): CityComparisonData[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { timestamp, data } = JSON.parse(raw);
    return Date.now() - timestamp < CACHE_TTL ? (data as CityComparisonData[]) : null;
  } catch {
    return null; // corrupt cache — fetch instead
  }
}

function writeCache(data: CityComparisonData[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), data }));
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

/** Data for all predefined cities; aborted when unmounted, only complete results are cached. */
export function useCityComparison() {
  const [data, setData] = useState<CityComparisonData[]>(() => readCache() ?? []);
  const [loading, setLoading] = useState(data.length === 0);

  useEffect(() => {
    if (data.length > 0) return;
    const controller = new AbortController();
    void Promise.all(COMPARE_LOCATIONS.map((l) => fetchCity(l, controller.signal))).then(
      (all) => {
        if (controller.signal.aborted) return;
        if (all.every((d) => d.weather)) writeCache(all);
        setData(all);
        setLoading(false);
      },
    );
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  return { data, loading };
}
