import { useId, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import { useEnsembleData } from '../../hooks/useEnsembleData';
import { useEnsembleDaily } from '../../hooks/useEnsembleDaily';
import type { SeasonalPeriod } from '../../types/weather';
import {
  buildFifteenDaySummary,
  sunMembersByDay,
  type FifteenDaySummary as Summary,
} from '../../utils/fifteenDay';
import { formatDecimal, type FormatLang } from '../../utils/format';
import { DayDetail } from './DayDetail';
import { DayStrip } from './DayStrip';
import { KeyPointRow } from './KeyPointRow';

interface Props {
  latitude: number;
  longitude: number;
  /** IANA zone of the location (the daily response's own zone wins when present). */
  timeZone?: string;
  /** EC46 weeks: headline anomalies and the temperature / sunshine normals. */
  weeks: SeasonalPeriod[];
  /** Tap on a day of the strip (0 = today). Omitted while the 15-day view cannot open. */
  onOpenDay?: (index: number) => void;
}

function Skeleton() {
  const bar = 'rounded bg-slate-200/70 motion-safe:animate-pulse';
  return (
    <div className="flex flex-col gap-2.5" aria-hidden="true">
      <div className={`h-4 w-3/4 ${bar}`} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-2">
          <div className={`size-8 rounded-xl ${bar}`} />
          <div className={`h-3 flex-1 ${bar}`} />
        </div>
      ))}
      <div className={`h-20 w-full ${bar}`} />
    </div>
  );
}

const dir = (level: number | null) => (level === null ? null : Math.sign(level));

// eslint-disable-next-line sonarjs/cognitive-complexity
function headlineKey(temp: number | null, sun: number | null): string | null {
  if (temp && sun) return 'both';
  if (temp) return sun === 0 ? 'sun_normal' : 'one';
  if (sun) return temp === 0 ? 'temp_normal' : 'one';
  return temp === 0 || sun === 0 ? 'normal' : null;
}

function word(dirn: number | null, keys: [string, string], t: (k: string) => string): string {
  if (!dirn) return '';
  return t(`fifteen.head.${keys[dirn > 0 ? 1 : 0]}`);
}

function headlineText(h: Summary['headline'], t: (k: string) => string): string | null {
  const temp = dir(h.temp);
  const sun = dir(h.sun);
  const key = headlineKey(temp, sun);
  if (!key) return null;
  const a = word(temp, ['colder', 'warmer'], t);
  const b = word(sun, ['greyer', 'sunnier'], t);
  const s = t(`fifteen.head.${key}`).replace('{a}', a).replace('{b}', b);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function sunLineText(s: Summary, t: (k: string) => string, lang: FormatLang): string | null {
  if (s.sunTotalH === null) return null;
  return t(s.sunNormalH === null ? 'fifteen.sun_total' : 'fifteen.sun_total.normal')
    .replace('{h}', String(Math.round(s.sunTotalH)))
    .replace('{n}', formatDecimal(s.sunNormalH ?? 0, lang, 0));
}

function Body({
  summary,
  onOpenDay,
}: Readonly<{ summary: Summary; onOpenDay?: (index: number) => void }>) {
  const { t, language } = useLanguage();
  const [selected, setSelected] = useState<number | null>(null);
  const panelId = useId();
  const headline = headlineText(summary.headline, t);
  const sunLine = sunLineText(summary, t, language);
  return (
    <div className="summary-rise-inline flex flex-col gap-2.5">
      {headline && <p className="text-sm font-bold text-slate-800">{headline}</p>}
      {sunLine && <p className="-mt-1.5 text-[11px] text-slate-500">{sunLine}</p>}
      <ul className="flex flex-col gap-2">
        {summary.points.map((p) => (
          <KeyPointRow key={p.kind} point={p} days={summary.days} />
        ))}
        {summary.points.length === 0 && (
          <li className="text-xs text-slate-500">{t('fifteen.none')}</li>
        )}
      </ul>
      <DayStrip
        days={summary.days}
        selected={selected}
        controlsId={panelId}
        onSelect={(i) => setSelected((cur) => (cur === i ? null : i))}
      />
      {selected !== null && (
        <DayDetail
          key={selected}
          id={panelId}
          day={summary.days[selected]}
          onOpenRange={onOpenDay ? () => onOpenDay(selected) : undefined}
        />
      )}
    </div>
  );
}

export function FifteenDaySummary({
  latitude,
  longitude,
  timeZone,
  weeks,
  onOpenDay,
}: Readonly<Props>) {
  const { t } = useLanguage();
  const daily = useEnsembleDaily(latitude, longitude);
  const data = daily.data;
  const tz = data?.timezone ?? timeZone;
  // Sun comes from the HOURLY ensemble (daily sunshine_duration is capped); shares the drill-down cache
  const sunHourly = useEnsembleData(latitude, longitude, null, 'sunshine_duration', tz);
  const loading = daily.loading || sunHourly.loading;
  const sun = useMemo(
    () => (sunHourly.data ? sunMembersByDay(sunHourly.data, tz) : null),
    [sunHourly.data, tz],
  );
  const summary = useMemo(
    () => (data ? buildFifteenDaySummary({ raw: data, latitude, weeks, sun }) : null),
    [data, latitude, weeks, sun],
  );

  if (!loading && !summary) return null; // error / no data: the outlook still works

  return (
    <section
      aria-label={t('fifteen.title')}
      aria-busy={loading}
      className="rounded-xl border border-slate-100 bg-white/70 p-2.5"
    >
      <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
        <CalendarDays size={12} aria-hidden="true" />
        {t('fifteen.title')}
      </h3>
      {summary ? <Body summary={summary} onOpenDay={onOpenDay} /> : <Skeleton />}
    </section>
  );
}
