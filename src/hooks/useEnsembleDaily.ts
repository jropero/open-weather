import { useState, useEffect } from 'react';
import { DAILY_VARS, parseEnsembleDaily, type RawEnsembleDaily } from '../utils/fifteenDay';
import { ENSEMBLE_DAYS } from '../utils/ensembleStats';
import { isAbortError } from '../utils/fetchUtils';

const ENSEMBLE_URL = 'https://ensemble-api.open-meteo.com/v1/ensemble';
const CACHE_TTL = 6 * 60 * 60 * 1000;

const sessionCache = new Map<string, { timestamp: number; data: RawEnsembleDaily }>();

const storageKey = (lat: number, lon: number) => `ensemble_daily_v1_${lat}_${lon}`;

function readStorage(key: string): RawEnsembleDaily | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const c = JSON.parse(raw) as { timestamp: number; data: RawEnsembleDaily };
    if (Date.now() - c.timestamp >= CACHE_TTL || !Array.isArray(c.data?.times)) return null;
    return c.data;
  } catch {
    return null;
  }
}

/**
 * Per-member daily aggregates (51 members, local calendar days) for the next 15 days: one light
 * request instead of the hourly matrices. Errors/no data surface as `data: null` (the summary hides).
 */
export function useEnsembleDaily(lat: number, lon: number) {
  const [data, setData] = useState<RawEnsembleDaily | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const key = storageKey(lat, lon);
    // oxlint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);

    // eslint-disable-next-line sonarjs/cognitive-complexity
    async function load() {
      const mem = sessionCache.get(key);
      const cached =
        mem && Date.now() - mem.timestamp < CACHE_TTL ? mem.data : readStorage(key);
      if (cached) {
        sessionCache.set(key, { timestamp: Date.now(), data: cached });
        setData(cached);
        setLoading(false);
        return;
      }
      try {
        const url = `${ENSEMBLE_URL}?latitude=${lat}&longitude=${lon}&daily=${DAILY_VARS.join(',')}&models=ecmwf_ifs025&forecast_days=${ENSEMBLE_DAYS}&timezone=auto`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`Ensemble API ${res.status}`);
        const parsed = parseEnsembleDaily(await res.json());
        if (controller.signal.aborted) return;
        if (parsed) {
          sessionCache.set(key, { timestamp: Date.now(), data: parsed });
          try {
            localStorage.setItem(key, JSON.stringify({ timestamp: Date.now(), data: parsed }));
          } catch {
            /* storage full */
          }
        }
        setData(parsed);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setData(null);
      }
      setLoading(false);
    }

    void load();
    return () => controller.abort();
  }, [lat, lon]);

  return { data, loading };
}
