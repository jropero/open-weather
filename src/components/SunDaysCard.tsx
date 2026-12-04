import { ArrowDown, ArrowUp, CloudRain, CloudSnow, Sun, Sunrise, Sunset } from 'lucide-react';
import type { DailyWeather, SummaryHour } from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import {
  BRIGHT_LUX,
  EDGE_TRIM_LUX,
  formatLux,
  luxLevel,
  type LightLevel,
} from '../utils/daylight';
import { formatClock } from '../utils/heroAlerts';
import {
  buildSunDays,
  luxBarPct,
  type SunDay,
  type SunHour,
  type SunLight,
} from '../utils/sunDays';
import { SKY_ICON } from './skyIcons';

// Hero sun card: Today & Tomorrow, one column per daylight hour (hour, sky icon, sunshine minutes bar,
// temperature) with the sunshine total, min/max and sunrise/sunset in each day header. Tap opens the
// Today & Tomorrow dialog.

interface Props {
  hours: SummaryHour[];
  daily: DailyWeather[];
  now: number;
  timezone?: string | null;
  onOpenDetails?: () => void;
}

type Lang = 'es' | 'en';
type TFn = (k: string) => string;

const WRAP =
  'urgent-in block w-full max-w-sm mx-auto mb-3 rounded-2xl bg-white/10 border border-white/10 px-3 py-2 text-left text-white shadow-md backdrop-blur-md hover:bg-white/15 outline-none focus-visible:ring-2 focus-visible:ring-white/70';
const BAR_REGION_PX = 36;
const MAX_LABELLED_COLUMNS = 12;

const pad = (h: number) => String(h).padStart(2, '0');
const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), s);
const decimal = (n: number, lang: Lang) => n.toFixed(1).replace('.', lang === 'es' ? ',' : '.');

function rangesText(l: SunLight, t: TFn): string {
  return l.ranges
    .map((r, i) => {
      const from = i === 0 && l.startsNow ? t('rain.strip.now') : pad(r.from);
      return `${from}–${pad(r.to % 24)}h`;
    })
    .join(', ');
}

function lightText(l: SunLight, lang: Lang, t: TFn): string {
  const peak = fill(t('light.peak'), { v: formatLux(l.peakLux, lang, false) });
  if (l.verdict === 'bright')
    return `${fill(t('light.best'), { r: rangesText(l, t) })} · ${peak}`;
  return `${t(l.verdict === 'dim' ? 'light.grey' : 'light.dark')} · ${peak}`;
}

function Temps({ day }: Readonly<{ day: SunDay }>) {
  if (day.min === null || day.max === null) return null;
  return (
    <span className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
      <span className="flex items-center">
        <ArrowDown size={11} aria-hidden="true" className="text-sky-300" />
        {Math.round(day.min)}°
      </span>
      <span className="flex items-center">
        <ArrowUp size={11} aria-hidden="true" className="text-amber-300" />
        {Math.round(day.max)}°
      </span>
    </span>
  );
}

function SunEvents({ day, tz }: Readonly<{ day: SunDay; tz?: string | null }>) {
  const zone = tz ?? undefined;
  return (
    <span className="ml-auto flex shrink-0 items-center gap-2 text-[11px] tabular-nums opacity-70">
      {day.sunrise !== null && (
        <span className="flex items-center gap-0.5">
          <Sunrise size={12} aria-hidden="true" />
          {formatClock(day.sunrise, zone)}
        </span>
      )}
      {day.sunset !== null && (
        <span className="flex items-center gap-0.5">
          <Sunset size={12} aria-hidden="true" />
          {formatClock(day.sunset, zone)}
        </span>
      )}
    </span>
  );
}

function Header({ day, lang, t }: Readonly<{ day: SunDay; lang: Lang; t: TFn }>) {
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
      <span className="text-xs font-black uppercase tracking-wider">
        {t(`summary.${day.key}`)}
      </span>
      {day.sunHours !== null && (
        <span className="flex items-center gap-1 text-sm font-bold tabular-nums">
          <Sun size={14} aria-hidden="true" className="text-amber-300" />
          {fill(t('sundays.sun'), { n: decimal(day.sunHours, lang) })}
        </span>
      )}
      <Temps day={day} />
    </span>
  );
}

const BAR_COLOR: Record<LightLevel, string> = {
  dark: 'bg-white/20',
  dim: 'bg-white/45',
  bright: 'bg-amber-300',
  very_bright: 'bg-yellow-200',
};
const GUIDE_PX = Math.round((luxBarPct(BRIGHT_LUX) / 100) * BAR_REGION_PX);

function LuxBar({ h, i }: Readonly<{ h: SunHour; i: number }>) {
  if (h.lux === null)
    return <span className="block w-full h-[2px] border-t border-dashed border-white/40" />;
  const px = Math.max(2, Math.round((luxBarPct(h.lux) / 100) * BAR_REGION_PX));
  return (
    <span
      className={`sun-bar block w-full rounded-t-sm ${BAR_COLOR[luxLevel(h.lux)]}`}
      style={{ height: `${px}px`, animationDelay: `${i * 20}ms` }}
    />
  );
}

function LuxLabel({ text }: Readonly<{ text: string | null }>) {
  return (
    <span className="h-3 text-[9px] font-bold leading-3 tabular-nums whitespace-nowrap opacity-90">
      {text}
    </span>
  );
}

function PrecipIcon({ kind }: Readonly<{ kind: NonNullable<SunHour['kind']> }>) {
  const Icon = kind === 'snow' ? CloudSnow : CloudRain;
  return <Icon size={14} className="text-sky-300" aria-hidden="true" />;
}

function SkyCell({ h }: Readonly<{ h: SunHour }>) {
  if (h.kind !== null) return <PrecipIcon kind={h.kind} />;
  const entry = h.sky && SKY_ICON[h.sky];
  if (entry) return <entry.Icon size={14} className={entry.cls} aria-hidden="true" />;
  return h.hasSunset ? (
    <Sunset size={14} className="text-orange-300" aria-hidden="true" />
  ) : null;
}

function colClass(h: SunHour): string {
  let cls = 'flex min-w-0 flex-col items-center gap-1 rounded-md py-0.5';
  if (h.current) cls += ' bg-white/10';
  if (h.past) cls += ' opacity-40';
  return cls;
}

interface ColProps {
  h: SunHour;
  i: number;
  showHour: boolean;
  label: string | null;
}

function Column({ h, i, showHour, label }: Readonly<ColProps>) {
  return (
    <span className={colClass(h)}>
      <span className="h-3 text-[10px] font-semibold leading-3 tabular-nums opacity-70">
        {showHour && h.hour}
      </span>
      <span className="flex h-[14px] items-center">
        <SkyCell h={h} />
      </span>
      <LuxLabel text={label} />
      <span
        className="relative flex w-full items-end justify-center border-b border-white/20 px-[3px]"
        style={{ height: BAR_REGION_PX }}
      >
        <span
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/20"
          style={{ bottom: GUIDE_PX }}
        />
        <LuxBar h={h} i={i} />
      </span>
      <span className="h-3 text-[11px] font-semibold leading-3 tabular-nums text-white/85">
        {showHour && h.temp !== null && `${Math.round(h.temp)}°`}
      </span>
    </span>
  );
}

/** Index of the brightest hour (null when no hour has a lux value). */
function peakIndex(hours: SunHour[]): number | null {
  let best: number | null = null;
  hours.forEach((h, i) => {
    if (
      h.lux !== null &&
      h.lux >= EDGE_TRIM_LUX &&
      (best === null || h.lux > (hours[best].lux ?? 0))
    )
      best = i;
  });
  return best;
}

// Hours < 50 lux have no label; in dense (summer) grids only every other bar and the peak do
function luxLabel(h: SunHour, i: number, dense: boolean, peak: number | null, lang: Lang) {
  if (h.lux === null || h.lux < EDGE_TRIM_LUX) return null;
  if (dense && i % 2 !== 0 && i !== peak) return null;
  return formatLux(h.lux, lang, false);
}

function Grid({ day, lang }: Readonly<{ day: SunDay; lang: Lang }>) {
  const n = day.hours.length;
  const dense = n > MAX_LABELLED_COLUMNS;
  const peak = peakIndex(day.hours);
  return (
    <span
      className="mt-1.5 grid gap-px"
      style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {day.hours.map((h, i) => (
        <Column
          key={h.ms}
          h={h}
          i={i}
          showHour={!dense || h.hour % 2 === 0}
          label={luxLabel(h, i, dense, peak, lang)}
        />
      ))}
    </span>
  );
}

function srText(day: SunDay, lang: Lang, tz: string | null | undefined, t: TFn): string {
  const zone = tz ?? undefined;
  const clock = (ms: number | null) => (ms === null ? '–' : formatClock(ms, zone));
  const sun =
    day.sunHours === null
      ? t('sundays.sr.nosun')
      : fill(t('sundays.sr.sun'), { n: decimal(day.sunHours, lang) });
  const num = (n: number | null) => (n === null ? '–' : Math.round(n));
  return fill(t('sundays.sr'), {
    d: t(`summary.${day.key}`),
    sun,
    min: num(day.min),
    max: num(day.max),
    rise: clock(day.sunrise),
    set: clock(day.sunset),
    light: day.light ? `${lightText(day.light, lang, t)}.` : '',
  }).trim();
}

function DaySection({
  day,
  lang,
  tz,
  t,
}: Readonly<{ day: SunDay; lang: Lang; tz?: string | null; t: TFn }>) {
  return (
    <span className="block">
      <Header day={day} lang={lang} t={t} />
      <span className="mt-0.5 flex items-center gap-2">
        {day.light && (
          <span className="min-w-0 text-[11px] font-semibold opacity-70">
            {lightText(day.light, lang, t)}
          </span>
        )}
        <SunEvents day={day} tz={tz} />
      </span>
      <Grid day={day} lang={lang} />
    </span>
  );
}

export function SunDaysCard({ hours, daily, now, timezone, onOpenDetails }: Readonly<Props>) {
  const { t, language } = useLanguage();
  const days = buildSunDays(hours, daily, now, timezone);
  if (!days.length) return null;

  return (
    <button
      type="button"
      onClick={onOpenDetails}
      aria-haspopup="dialog"
      data-sun-days
      title={t('sundays.title')}
      className={WRAP}
    >
      <span className="sr-only">
        {days.map((d) => srText(d, language, timezone, t)).join(' ')}
      </span>
      {days.map((d, i) => (
        <span
          key={d.key}
          className={i > 0 ? 'mt-2 block border-t border-white/10 pt-2' : 'block'}
        >
          <span aria-hidden="true" className="block">
            <DaySection day={d} lang={language} tz={timezone} t={t} />
          </span>
        </span>
      ))}
    </button>
  );
}
