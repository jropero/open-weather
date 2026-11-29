import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Droplets,
  ExternalLink,
  FlaskConical,
  Minus,
  RefreshCw,
  Thermometer,
  Waves,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useRhineData } from '../hooks/useRhineData';
import {
  buildSparkline,
  floodLevel,
  summarizeRhine,
  summarizeRhineTemperature,
  summarizeRhineTurbidity,
  type FloodLevel,
  type FloodThresholds,
  type RhineDischargeReading,
  type RhineForecast,
  type RhineSummary,
  type RhineTemperatureSummary,
  type RhineTurbiditySummary,
} from '../utils/rhine';

// Basel-only widget: Rhine level, temperature, discharge, turbidity, water quality and
// the canton's hydrological forecast. Tabs (1 / 2 / 4 / 7 days) slice the same 7-day
// series client-side; the forecast always looks 48 h ahead.

const DATASET_URL = 'https://data.bs.ch/explore/dataset/100243/';
const SPARK_WIDTH = 300;
const SPARK_HEIGHT = 48;
const FORECAST_WIDTH = 180;
const FORECAST_HEIGHT = 30;
const FORECAST_HOURS = 48;
const HOUR_MS = 60 * 60 * 1000;
const RANGES = [1, 2, 4, 7] as const;
type RangeDays = (typeof RANGES)[number];

type TFn = (key: string) => string;

const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), s);

const card =
  'bg-gradient-to-br from-white to-sky-50 rounded-2xl p-3.5 shadow-lg text-slate-800 flex flex-col gap-2';

const FLOOD_TONES: Record<FloodLevel, string> = {
  1: 'bg-emerald-100 text-emerald-700',
  2: 'bg-yellow-100 text-yellow-800',
  3: 'bg-orange-100 text-orange-700',
  4: 'bg-red-100 text-red-700',
  5: 'bg-purple-100 text-purple-700',
};

function formatTime(ms: number, timezone: string, language: 'es' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone,
    }).format(ms);
  } catch {
    return new Date(ms).toISOString().slice(11, 16);
  }
}

function trendText(delta: number | null, t: TFn): string {
  if (delta === null) return '–';
  if (delta === 0) return t('rhine.steady');
  return `${delta > 0 ? '+' : ''}${delta} cm`;
}

function signed(delta: number, digits: number, unit: string): string {
  return `${delta > 0 ? '+' : ''}${delta.toFixed(digits)} ${unit}`.trim();
}

function deltaTone(delta: number | null): string {
  if (delta === null || delta === 0) return 'text-slate-700';
  return delta > 0 ? 'text-orange-600' : 'text-sky-600';
}

function TrendChip({
  delta,
  hours,
  t,
}: Readonly<{ delta: number | null; hours: number; t: TFn }>) {
  if (delta === null) return null;

  let Icon = Minus;
  let tone = 'bg-slate-100 text-slate-600';
  if (delta > 0) {
    Icon = ArrowUpRight;
    tone = 'bg-sky-100 text-sky-700';
  } else if (delta < 0) {
    Icon = ArrowDownRight;
    tone = 'bg-amber-100 text-amber-700';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${tone}`}
      title={fill(t('rhine.change'), { h: hours })}
    >
      <Icon size={13} aria-hidden="true" />
      <span className="tabular-nums">{trendText(delta, t)}</span>
      <span className="font-semibold opacity-70">{fill(t('rhine.change'), { h: hours })}</span>
    </span>
  );
}

function RangeTabs({
  value,
  onChange,
  t,
}: Readonly<{ value: RangeDays; onChange: (days: RangeDays) => void; t: TFn }>) {
  return (
    <fieldset
      aria-label={t('rhine.range_aria')}
      className="flex gap-0.5 rounded-full bg-slate-100 p-0.5"
    >
      {RANGES.map((days) => (
        <button
          key={days}
          type="button"
          onClick={() => onChange(days)}
          aria-pressed={value === days}
          className={`flex-1 rounded-full py-1 text-[11px] font-bold transition-colors ${
            value === days
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-500 hover:bg-white/70'
          }`}
        >
          {days} d
        </button>
      ))}
    </fieldset>
  );
}

function Sparkline({ points }: Readonly<{ points: string }>) {
  if (!points) return null;
  const area = `0,${SPARK_HEIGHT} ${points} ${SPARK_WIDTH},${SPARK_HEIGHT}`;

  return (
    <svg
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      preserveAspectRatio="none"
      className="mt-1 h-14 w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="rhine-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#rhine-fill)" />
      <polyline
        points={points}
        fill="none"
        className="stroke-sky-500"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function ForecastSparkline({ points }: Readonly<{ points: string }>) {
  if (!points) return null;

  return (
    <svg
      viewBox={`0 0 ${FORECAST_WIDTH} ${FORECAST_HEIGHT}`}
      preserveAspectRatio="none"
      className="h-7 w-full"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        className="stroke-indigo-400"
        strokeWidth="1.8"
        strokeDasharray="4 3"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function HeroRow({
  summary,
  temperature,
  rangeDays,
  t,
}: Readonly<{
  summary: RhineSummary;
  temperature: RhineTemperatureSummary | null;
  rangeDays: RangeDays;
  t: TFn;
}>) {
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-black leading-none tabular-nums text-slate-900">
            {summary.current.level.toFixed(2)}
          </span>
          <span className="text-xs font-bold text-slate-400">{t('rhine.unit')}</span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            {t('rhine.level')}
          </span>
          <TrendChip delta={summary.change3h} hours={3} t={t} />
        </div>
      </div>

      {temperature && (
        <div className="shrink-0 border-l border-slate-100 pl-2.5 text-right">
          <div className="flex items-baseline justify-end gap-1">
            <span className="text-3xl font-black leading-none tabular-nums text-orange-600">
              {temperature.current.temperature.toFixed(1)}
            </span>
            <span className="text-xs font-bold text-slate-400">°C</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-end gap-x-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
            <Thermometer size={11} className="text-orange-500" aria-hidden="true" />
            <span>{t('rhine.water_temp')}</span>
            {temperature.changeRange !== null && (
              <span
                className={`normal-case tabular-nums tracking-normal ${deltaTone(temperature.changeRange)}`}
              >
                {rangeDays} d {signed(temperature.changeRange, 1, '°C')}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RangeSummary({
  summary,
  rangeDays,
  t,
}: Readonly<{ summary: RhineSummary; rangeDays: RangeDays; t: TFn }>) {
  return (
    <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
      <span>
        {fill(t('rhine.range'), { d: `${rangeDays} d` })}{' '}
        <span className="font-bold tabular-nums text-slate-700">
          {summary.min.toFixed(2)}–{summary.max.toFixed(2)} m
        </span>
      </span>
      <span>
        {rangeDays} d{' '}
        <span className="font-bold tabular-nums text-slate-700">
          {trendText(summary.changeRange, t)}
        </span>
      </span>
    </div>
  );
}

function FloodBadge({
  level,
  thresholds,
  t,
}: Readonly<{ level: FloodLevel; thresholds: FloodThresholds; t: TFn }>) {
  const next = level < 5 ? thresholds.bounds[level - 1] : null;

  return (
    <span
      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${FLOOD_TONES[level]}`}
      title={
        next === null
          ? undefined
          : fill(t('rhine.flood_next'), { level: level + 1, value: next.toLocaleString() })
      }
    >
      {t('rhine.flood')} {level}/5
    </span>
  );
}

function Stat({
  label,
  value,
  unit,
  children,
}: Readonly<{ label: string; value: string; unit: string; children?: ReactNode }>) {
  return (
    <div className="rounded-xl bg-white/70 px-2 py-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className="flex flex-wrap items-baseline gap-1">
        <span className="text-base font-black leading-tight tabular-nums text-slate-800">
          {value}
        </span>
        <span className="text-[10px] font-bold text-slate-400">{unit}</span>
        {children}
      </div>
    </div>
  );
}

function SecondaryStats({
  discharge,
  turbidity,
  thresholds,
  t,
}: Readonly<{
  discharge: RhineDischargeReading | null;
  turbidity: RhineTurbiditySummary | null;
  thresholds: FloodThresholds | null;
  t: TFn;
}>) {
  if (!discharge && !turbidity) return null;

  const flood = discharge && thresholds ? floodLevel(discharge.discharge, thresholds) : null;

  return (
    <div className="grid grid-cols-2 gap-1.5">
      {discharge && (
        <Stat
          label={t('rhine.discharge')}
          value={Math.round(discharge.discharge).toLocaleString()}
          unit="m³/s"
        >
          {flood !== null && thresholds && (
            <FloodBadge level={flood} thresholds={thresholds} t={t} />
          )}
        </Stat>
      )}
      {turbidity && (
        <Stat
          label={t('rhine.turbidity')}
          value={turbidity.current.turbidity.toFixed(1)}
          unit="FNU"
        >
          {turbidity.changeRange !== null && (
            <span
              className={`text-[10px] font-bold tabular-nums ${deltaTone(turbidity.changeRange)}`}
            >
              {signed(turbidity.changeRange, 1, 'FNU')}
            </span>
          )}
        </Stat>
      )}
    </div>
  );
}

function QualityChip({
  icon: Icon,
  label,
  value,
}: Readonly<{ icon: typeof Droplets; label: string; value: string }>) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
      <Icon size={10} className="text-slate-400" aria-hidden="true" />
      <span>{label}</span>
      <span className="font-bold tabular-nums text-slate-700">{value}</span>
    </span>
  );
}

function WaterQuality({
  temperature,
  t,
}: Readonly<{ temperature: RhineTemperatureSummary | null; t: TFn }>) {
  const current = temperature?.current;
  if (!current) return null;

  const { oxygen, ph, conductivity } = current;
  if (oxygen == null && ph == null && conductivity == null) return null;

  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
        {t('rhine.quality')}
      </span>
      {oxygen != null && (
        <QualityChip
          icon={Droplets}
          label={t('rhine.oxygen')}
          value={`${oxygen.toFixed(1)} mg/L`}
        />
      )}
      {ph != null && <QualityChip icon={FlaskConical} label="pH" value={ph.toFixed(1)} />}
      {conductivity != null && (
        <QualityChip
          icon={Zap}
          label={t('rhine.conductivity')}
          value={`${Math.round(conductivity)} µS/cm`}
        />
      )}
    </div>
  );
}

function ForecastRow({
  forecast,
  currentLevel,
  currentTime,
  t,
}: Readonly<{
  forecast: RhineForecast | null;
  currentLevel: number;
  currentTime: number;
  t: TFn;
}>) {
  const points = useMemo(() => {
    if (!forecast) return [];
    const end = currentTime + FORECAST_HOURS * HOUR_MS;
    return forecast.points.filter((p) => p.time >= currentTime - HOUR_MS && p.time <= end);
  }, [forecast, currentTime]);

  if (!forecast || points.length < 2) return null;

  const last = points[points.length - 1];
  const delta = Math.round((last.level - currentLevel) * 100);
  const line = buildSparkline(points, (p) => p.level, FORECAST_WIDTH, FORECAST_HEIGHT, 3, 40);

  return (
    <div className="flex items-center gap-2 rounded-xl bg-indigo-50/60 px-2 py-1.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-1 text-[10px] font-bold uppercase tracking-wide text-indigo-500">
          <span>{fill(t('rhine.forecast'), { h: FORECAST_HOURS })}</span>
          <span className="rounded-full bg-indigo-100 px-1 text-[9px] font-bold text-indigo-600">
            {forecast.method}
          </span>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-sm font-black leading-tight tabular-nums text-indigo-900">
            {last.level.toFixed(2)} m
          </span>
          <span className={`text-[10px] font-bold tabular-nums ${deltaTone(delta)}`}>
            {trendText(delta, t)}
          </span>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <ForecastSparkline points={line} />
      </div>
    </div>
  );
}

function SourceLink() {
  return (
    <a
      href={DATASET_URL}
      target="_blank"
      rel="noreferrer noopener"
      className="flex shrink-0 items-center gap-1 rounded-full bg-sky-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-700 transition-colors hover:bg-sky-200"
    >
      Open Data BS
      <ExternalLink size={11} aria-hidden="true" />
    </a>
  );
}

interface BodyProps {
  summary: RhineSummary;
  temperature: RhineTemperatureSummary | null;
  turbidity: RhineTurbiditySummary | null;
  discharge: RhineDischargeReading | null;
  thresholds: FloodThresholds | null;
  forecast: RhineForecast | null;
  rangeDays: RangeDays;
  onRangeChange: (days: RangeDays) => void;
  timezone: string;
}

function Body({
  summary,
  temperature,
  turbidity,
  discharge,
  thresholds,
  forecast,
  rangeDays,
  onRangeChange,
  timezone,
}: Readonly<BodyProps>) {
  const { t, language } = useLanguage();
  const points = buildSparkline(summary.readings, (r) => r.level, SPARK_WIDTH, SPARK_HEIGHT);

  return (
    <>
      <HeroRow summary={summary} temperature={temperature} rangeDays={rangeDays} t={t} />
      <RangeTabs value={rangeDays} onChange={onRangeChange} t={t} />
      <Sparkline points={points} />
      <RangeSummary summary={summary} rangeDays={rangeDays} t={t} />
      <SecondaryStats
        discharge={discharge}
        turbidity={turbidity}
        thresholds={thresholds}
        t={t}
      />
      <WaterQuality temperature={temperature} t={t} />
      <ForecastRow
        forecast={forecast}
        currentLevel={summary.current.level}
        currentTime={summary.current.time}
        t={t}
      />

      <p className="text-[10px] leading-tight text-slate-400">
        {fill(t('rhine.updated'), {
          time: formatTime(summary.current.time, timezone, language),
        })}{' '}
        · {t('rhine.cadence')} · {t('rhine.source')}
      </p>
    </>
  );
}

export function RhineWidget({ timezone }: Readonly<{ timezone?: string | null }>) {
  const { t } = useLanguage();
  const {
    level,
    temperature,
    discharge,
    turbidity,
    thresholds,
    forecast,
    loading,
    error,
    refresh,
  } = useRhineData();
  const [rangeDays, setRangeDays] = useState<RangeDays>(7);
  const tz = timezone || 'Europe/Zurich';

  const summary = useMemo(
    () => (level ? summarizeRhine(level, rangeDays * 24) : null),
    [level, rangeDays],
  );
  const temperatureSummary = useMemo(
    () => (temperature ? summarizeRhineTemperature(temperature, rangeDays * 24) : null),
    [temperature, rangeDays],
  );
  const turbiditySummary = useMemo(
    () => (turbidity ? summarizeRhineTurbidity(turbidity, rangeDays * 24) : null),
    [turbidity, rangeDays],
  );
  const dischargeCurrent =
    discharge && discharge.length > 0 ? discharge[discharge.length - 1] : null;
  const activeForecast = forecast && forecast.length > 0 ? forecast[0] : null;

  return (
    <section data-rhine-widget className={card}>
      <header className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-600"
            aria-hidden="true"
          >
            <Waves size={16} />
          </span>
          <div>
            <h3 className="text-xs font-bold uppercase leading-tight tracking-widest text-slate-500">
              {t('rhine.title')}
            </h3>
            <p className="text-[11px] font-medium leading-tight text-slate-400">
              {t('rhine.station')}
            </p>
          </div>
        </div>
        <SourceLink />
      </header>

      {loading && !level && (
        <div className="flex flex-col gap-2" aria-live="polite">
          <div className="h-8 w-32 animate-pulse rounded-lg bg-slate-200/70" />
          <div className="h-14 w-full animate-pulse rounded-lg bg-slate-200/60" />
          <span className="sr-only">{t('rhine.loading')}</span>
        </div>
      )}

      {error && !level && (
        <div className="flex flex-col items-start gap-2 py-1 text-xs text-slate-500">
          <p>{t('rhine.error')}</p>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 font-bold text-sky-700 transition-colors hover:bg-sky-200"
          >
            <RefreshCw size={12} aria-hidden="true" />
            {t('rhine.retry')}
          </button>
        </div>
      )}

      {summary && (
        <Body
          summary={summary}
          temperature={temperatureSummary}
          turbidity={turbiditySummary}
          discharge={dischargeCurrent}
          thresholds={thresholds}
          forecast={activeForecast}
          rangeDays={rangeDays}
          onRangeChange={setRangeDays}
          timezone={tz}
        />
      )}
    </section>
  );
}
