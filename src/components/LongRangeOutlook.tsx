import React, { lazy, Suspense, useState } from 'react';
import { useAllPeriodRanks } from '../hooks/useAllPeriodRanks';
import {
  CalendarRange,
  Thermometer,
  CloudRain,
  Gauge,
  Sun,
  Snowflake,
  AlertTriangle,
  ChevronDown,
  Maximize2,
  SatelliteDish,
  type LucideIcon,
} from 'lucide-react';
import type {
  Location,
  SeasonalPeriod,
  SeasonalVariable,
  ConfidenceLevel,
} from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import { useNow } from '../hooks/useNow';
import { useSeasonalForecast } from '../hooks/useSeasonalForecast';
import { ensembleDaysInWeek, MIN_ENSEMBLE_DAYS_IN_WEEK } from '../utils/ensembleStats';
import {
  SEASONAL_VARIABLES,
  classifyAnomaly,
  formatAbsolute,
  getAnomalyClass,
  getSeasonName,
  hasMeaningfulRow,
} from '../utils/seasonal';
import { localizeDecimal } from '../utils/format';
import { PILL_BUTTON } from './ui/tints';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';
import { Segmented } from './ui/Segmented';
import { SeasonalAttribution } from './SeasonalAttribution';
import { FifteenDaySummary } from './fifteen/FifteenDaySummary';

// Drill-down dialogs load on first tap (own chunks)
const EnsembleDetailView = lazy(() =>
  import('./EnsembleDetailView').then((m) => ({ default: m.EnsembleDetailView })),
);
const EnsembleRangeView = lazy(() =>
  import('./EnsembleRangeView').then((m) => ({ default: m.EnsembleRangeView })),
);
const ClimateDetailView = lazy(() =>
  import('./ClimateDetailView').then((m) => ({ default: m.ClimateDetailView })),
);

const NO_WEEKS: SeasonalPeriod[] = [];

type Tier = 'weeks' | 'months' | 'seasons';

const TIER_OPTIONS: Tier[] = ['weeks', 'months', 'seasons'];

const VAR_ICONS: Record<SeasonalVariable, LucideIcon> = {
  temperature: Thermometer,
  precipitation: CloudRain,
  pressure: Gauge,
  sunshine: Sun,
  snowfall: Snowflake,
};

const CONFIDENCE_DOTS: Record<ConfidenceLevel, string> = {
  high: '●●●',
  medium: '●●○',
  low: '●○○',
};

// Low-confidence cells get a neutral grey hatch (visible on light and dark cell colours)
const LOW_CONFIDENCE_HATCH: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(135deg, rgba(71,85,105,0.32) 0 2px, transparent 2px 6px)',
};

interface LongRangeOutlookProps {
  location: Location;
}

// eslint-disable-next-line sonarjs/cognitive-complexity
export function LongRangeOutlook({ location }: LongRangeOutlookProps) {
  const { language, t } = useLanguage();
  const now = useNow();
  const { outlook, loading, error, retry } = useSeasonalForecast(location);
  const [tier, setTier] = useState<Tier>('weeks');
  const [expanded, setExpanded] = useState(true);
  const [selected, setSelected] = useState<{ col: number; variable: SeasonalVariable } | null>(
    null,
  );

  const [drillTarget, setDrillTarget] = useState<{
    weekIndex: number;
    period: SeasonalPeriod;
    variable: SeasonalVariable;
  } | null>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  // Day (0 = today) the 15-day view scrolls to when opened from the summary strip
  const [rangeFocus, setRangeFocus] = useState<number | null>(null);
  const [climateTarget, setClimateTarget] = useState<{ period: SeasonalPeriod } | null>(null);

  const locale = language === 'en' ? 'en-GB' : 'es-ES';
  const num = (text: string) => localizeDecimal(text, language);
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { ...opts, timeZone: 'UTC' });
  const monthRange = (a: string, b: string) => {
    const from = fmt(a, { month: 'short' });
    const to = fmt(b, { month: 'short' });
    return from === to ? from : `${from}–${to}`;
  };

  const switchTier = (next: Tier) => {
    setTier(next);
    setSelected(null);
  };

  const periods: SeasonalPeriod[] = outlook ? outlook[tier] : [];
  const isSeasonal = tier === 'seasons';
  const periodRanks = useAllPeriodRanks(
    location.latitude,
    location.longitude,
    tier !== 'weeks' ? periods : [],
    isSeasonal,
  );
  const rows = SEASONAL_VARIABLES.filter((v) => hasMeaningfulRow(v, periods));
  const hasAnyData = !!outlook && (outlook.weeks.length > 0 || outlook.months.length > 0);

  // eslint-disable-next-line sonarjs/cognitive-complexity
  const periodLabel = (p: SeasonalPeriod): { main: string; sub: string } => {
    if (tier === 'weeks')
      return {
        main: fmt(p.start, { day: 'numeric', month: 'short' }),
        sub: `– ${fmt(p.end, { day: 'numeric', month: 'short' })}`,
      };
    if (tier === 'months')
      return { main: fmt(p.start, { month: 'short' }), sub: fmt(p.start, { year: 'numeric' }) };
    const season = p.season!;
    const name = getSeasonName(season.key, outlook!.zone);
    if (season.kind === 'rest') {
      const months = season.months;
      return {
        main: t(`seasonal.rest.${name ?? 'tropical'}`),
        sub: months.length ? monthRange(months[0], months[months.length - 1]) : '',
      };
    }
    return {
      main: name ? t(`seasonal.season.${name}`) : t('seasonal.next.tropical'),
      sub: monthRange(p.start, p.end),
    };
  };

  const wordFor = (variable: SeasonalVariable, level: number) => {
    if (level === 0) return t('seasonal.word.normal');
    const direction = level > 0 ? 'above' : 'below';
    return t(`seasonal.word.${variable}.${direction}`);
  };

  // "Warmer than in 9 of the last 10 years" (same wording as the climate drill-down)
  const rankText = ({ above, total }: { above: number; total: number }) => {
    const adj = (dir: 'above' | 'below') => t(`climate.adj.temperature.${dir}`);
    let s: string;
    if (above >= total) s = t('climate.cmp.all').replace('{adj}', adj('above'));
    else if (above === 0) s = t('climate.cmp.all').replace('{adj}', adj('below'));
    else s = t('climate.cmp.some').replace('{adj}', adj('above')).replace('{n}', String(above));
    s = s.replace('{m}', String(total));
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  const renderHeader = (p: SeasonalPeriod, col: number) => {
    const { main, sub } = periodLabel(p);
    const season = p.season;
    const partial = season?.kind === 'next' && season.months.length < season.monthsExpected;
    const ending = season?.kind === 'rest' && season.monthsExpected === 0;
    return (
      <th
        key={col}
        scope="col"
        className={`align-bottom text-center font-normal px-0.5 pb-1 ${tier === 'seasons' ? 'min-w-[112px]' : 'min-w-[64px]'}`}
      >
        <div className="text-[11px] font-bold text-slate-800 leading-tight capitalize">
          {main}
        </div>
        {sub && <div className="text-[10px] text-slate-500 leading-tight">{sub}</div>}
        {p.inProgress && tier !== 'seasons' && (
          <div className="mt-0.5 inline-block rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-bold uppercase leading-tight tracking-wider text-amber-700">
            {t('seasonal.in_progress')}
          </div>
        )}
        {season && !ending && (
          <div
            className={`text-[9px] font-bold leading-tight mt-0.5 ${partial ? 'text-amber-700' : 'text-slate-500'}`}
            title={partial ? t('seasonal.coverage_partial') : undefined}
          >
            {partial && <span aria-hidden="true">⚠ </span>}
            {t('seasonal.coverage')
              .replace('{n}', String(season.months.length))
              .replace('{m}', String(season.monthsExpected))}
            {partial && <span className="sr-only"> — {t('seasonal.coverage_partial')}</span>}
          </div>
        )}
        {ending && (
          <div className="text-[9px] font-bold text-amber-700 leading-tight mt-0.5">
            {t('seasonal.season_ending').replace('{n}', String(p.days))}
          </div>
        )}
        <div
          className="mt-1 flex flex-col items-center"
          title={`${t('seasonal.confidence')}: ${t('seasonal.confidence.' + p.confidence)}`}
        >
          <span
            aria-hidden="true"
            className="text-[10px] tracking-[0.15em] text-slate-500 leading-none"
          >
            {CONFIDENCE_DOTS[p.confidence]}
          </span>
          {/* The level word lives in the title / screen-reader text; cells carry the hatch */}
          <span className="sr-only">
            {t('seasonal.confidence')}: {t(`seasonal.confidence.${p.confidence}`)}
          </span>
          {p.agreement !== null && (
            <span className="text-[9px] text-slate-500 leading-tight">
              {t('seasonal.agreement').replace('{n}', String(p.agreement))}
            </span>
          )}
        </div>
      </th>
    );
  };

  // eslint-disable-next-line sonarjs/cognitive-complexity
  const renderCell = (p: SeasonalPeriod, col: number, variable: SeasonalVariable) => {
    const d = classifyAnomaly(variable, p.values[variable], p.days);
    if (!d) {
      return (
        <td key={col} className="p-0">
          <div
            className="rounded-lg py-2 text-center text-xs font-bold text-slate-400 bg-slate-50"
            aria-label={t('label.info_unavailable')}
          >
            —
          </div>
        </td>
      );
    }
    const word = wordFor(variable, d.level);
    const isSel = selected?.col === col && selected.variable === variable;
    const { mean, anomaly } = p.values[variable];
    const normal = mean !== null && anomaly !== null ? mean - anomaly : null;

    // Weekly cells open the hourly ensemble only where it actually has data (15-day window);
    // weeks beyond it toggle the inline EC46 detail instead of opening an empty chart.
    const isDrillableEnsemble =
      tier === 'weeks' && ensembleDaysInWeek(p.start, now) >= MIN_ENSEMBLE_DAYS_IN_WEEK;
    const isDrillableClimate = tier === 'months' || tier === 'seasons';
    const opensDialog = isDrillableEnsemble || isDrillableClimate;

    const periodKey = `${p.start}_${isSeasonal ? 'seas' : 'month'}`;
    const rank =
      isDrillableClimate && variable === 'temperature'
        ? periodRanks?.get(periodKey)
        : undefined;

    const handleClick = () => {
      if (isDrillableEnsemble) {
        setDrillTarget({ weekIndex: col, period: p, variable });
      } else if (isDrillableClimate) {
        setClimateTarget({ period: p });
      } else {
        setSelected(isSel ? null : { col, variable });
      }
    };

    const { main, sub } = periodLabel(p);
    const absolutes = num(
      `${t('seasonal.detail.forecast')}: ${formatAbsolute(variable, mean)} · ${t('seasonal.detail.normal')}: ${formatAbsolute(variable, normal)}`,
    );
    const ariaParts = [
      `${main} ${sub}, ${t('seasonal.var.' + variable)}: ${num(d.value)}${d.unit}, ${word}`,
      `${t('seasonal.confidence')}: ${t('seasonal.confidence.' + p.confidence)}`,
      rank ? rankText(rank) : null,
    ].filter(Boolean);

    return (
      <td key={col} className="p-0 relative">
        <button
          type="button"
          onClick={handleClick}
          {...(opensDialog
            ? { 'aria-haspopup': 'dialog' as const }
            : { 'aria-pressed': isSel })}
          aria-label={ariaParts.join('. ')}
          title={rank ? `${absolutes}\n${rankText(rank)}` : absolutes}
          style={p.confidence === 'low' ? LOW_CONFIDENCE_HATCH : undefined}
          className={`w-full rounded-lg px-1 py-1.5 flex flex-col items-center transition-transform active:scale-95 ${getAnomalyClass(variable, d.level, 'light')} ${d.level === 0 ? 'ring-1 ring-inset ring-slate-300' : ''} ${isSel ? 'outline-2 outline-indigo-500 outline-offset-1' : ''}`}
        >
          <span className="text-xs font-black leading-none whitespace-nowrap">
            {num(d.value)}
            <span className="text-[9px] font-bold ml-px">{d.unit}</span>
          </span>
          <span className="text-[9px] font-semibold leading-tight mt-0.5 whitespace-nowrap">
            {word}
          </span>
          {rank && (
            // One dot per historical year; filled = years the forecast is warmer than
            <span aria-hidden="true" className="flex gap-px mt-1">
              {Array.from({ length: rank.total }, (_, k) => (
                <span
                  key={k}
                  className={`w-[3px] h-[3px] rounded-full bg-current ${k < rank.above ? '' : 'opacity-25'}`}
                />
              ))}
            </span>
          )}
          {opensDialog && (
            <span aria-hidden="true" className="text-[9px] leading-none mt-1 opacity-80">
              {t(isDrillableEnsemble ? 'seasonal.drill.ensemble' : 'seasonal.drill.history')}
            </span>
          )}
        </button>
      </td>
    );
  };

  const renderDetail = () => {
    if (!selected || !periods[selected.col]) {
      return <p className="text-[11px] text-slate-500 mt-2 px-1">{t('seasonal.tap_hint')}</p>;
    }
    const p = periods[selected.col];
    const v = selected.variable;
    const d = classifyAnomaly(v, p.values[v], p.days);
    const { mean, anomaly, probAbove } = p.values[v];
    const normal = mean !== null && anomaly !== null ? mean - anomaly : null;
    const { main, sub } = periodLabel(p);
    return (
      <div
        className="mt-3 rounded-xl bg-white/70 border border-slate-100 p-3 text-xs text-slate-600 flex flex-col gap-1"
        aria-live="polite"
      >
        <span className="font-bold text-slate-800 capitalize">
          {t(`seasonal.var.${v}`)} · {main} {sub}
        </span>
        <span>
          {t('seasonal.detail.forecast')}:{' '}
          <b className="text-slate-900 tabular-nums">{num(formatAbsolute(v, mean))}</b>
          {' · '}
          {t('seasonal.detail.normal')}:{' '}
          <b className="text-slate-900 tabular-nums">{num(formatAbsolute(v, normal))}</b>
          {d && (
            <>
              {' '}
              {' · '}
              <b className="text-slate-900 tabular-nums">
                {num(d.value)}
                {d.unit}
              </b>{' '}
              {wordFor(v, d.level)}
            </>
          )}
        </span>
        {probAbove !== null && (
          <span className="text-slate-500">
            {t('seasonal.detail.prob_above').replace('{n}', String(Math.round(probAbove)))}
          </span>
        )}
        <span className="text-slate-400">{t('seasonal.beyond_ensemble')}</span>
      </div>
    );
  };

  let outlookBody: React.ReactNode;
  if (loading) {
    outlookBody = (
      <div className="flex flex-col items-center justify-center p-6 bg-white/70 rounded-xl border border-slate-100 text-center gap-2">
        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-sky-500"></div>
        <p className="text-sm font-semibold text-slate-600">{t('seasonal.loading')}</p>
      </div>
    );
  } else if (error) {
    outlookBody = (
      <div
        className="flex flex-col items-center justify-center p-6 bg-white/70 rounded-xl border border-slate-100 text-center gap-2"
        role="alert"
      >
        <AlertTriangle size={24} className="text-amber-500" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-600">{t('seasonal.error')}</p>
        <button
          type="button"
          onClick={retry}
          className={`mt-1 px-3 py-1 rounded-full text-xs font-bold transition-colors ${PILL_BUTTON.sky}`}
        >
          {t('seasonal.retry')}
        </button>
      </div>
    );
  } else if (!hasAnyData || periods.length === 0 || rows.length === 0) {
    outlookBody = (
      <div className="flex flex-col items-center justify-center p-6 bg-white/70 rounded-xl border border-slate-100 text-center gap-2">
        <SatelliteDish size={24} className="text-slate-400" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-600">{t('seasonal.no_data')}</p>
      </div>
    );
  } else {
    outlookBody = (
      <>
        {tier === 'weeks' && (
          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={() => {
                setRangeFocus(null);
                setRangeOpen(true);
              }}
              aria-haspopup="dialog"
              title={t('ensemble.range.open.title')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-colors ${PILL_BUTTON.sky}`}
            >
              <Maximize2 size={12} aria-hidden="true" />
              {t('ensemble.range.open')}
            </button>
          </div>
        )}
        <div className="relative overflow-x-auto -mx-1 px-1 pb-1">
          <table className="w-full border-separate border-spacing-1">
            <caption className="sr-only">{`${t('title.long_range')} — ${t('seasonal.tier.' + tier)}`}</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">{t('seasonal.confidence')}</span>
                </th>
                {periods.map(renderHeader)}
              </tr>
            </thead>
            <tbody>
              {rows.map((variable) => {
                const Icon = VAR_ICONS[variable];
                return (
                  <tr key={variable}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-slate-100 rounded-lg px-1.5 text-left font-normal"
                    >
                      <span className="flex items-center gap-1 text-[10px] font-bold text-slate-700 leading-tight max-w-[76px]">
                        <Icon
                          size={12}
                          className="shrink-0 text-slate-500"
                          aria-hidden="true"
                        />
                        {t(`seasonal.var.${variable}`)}
                      </span>
                    </th>
                    {periods.map((p, col) => renderCell(p, col, variable))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {renderDetail()}
        <div className="mt-3 px-1 flex flex-col gap-1 text-[10px] leading-snug text-slate-500">
          <p>{t('seasonal.legend')}</p>
          <p className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block w-4 h-3 rounded-sm bg-slate-100 shrink-0"
              style={LOW_CONFIDENCE_HATCH}
            />
            {t('seasonal.legend.confidence')}
          </p>
          <p>
            {t(
              tier === 'weeks'
                ? 'seasonal.confidence_note.weeks'
                : 'seasonal.confidence_note.months',
            )}
          </p>
          {tier === 'seasons' && outlook!.zone === 'tropical' && (
            <p className="text-amber-700">{t('seasonal.tropical_note')}</p>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <Suspense fallback={null}>
        {drillTarget && (
          <EnsembleDetailView
            location={location}
            period={drillTarget.period}
            weekIndex={drillTarget.weekIndex}
            initialVariable={drillTarget.variable}
            lowConfidence={drillTarget.weekIndex >= 2}
            onClose={() => setDrillTarget(null)}
          />
        )}
        {rangeOpen && outlook && (
          <EnsembleRangeView
            location={location}
            weeks={outlook.weeks}
            focusDay={rangeFocus}
            onClose={() => setRangeOpen(false)}
          />
        )}
        {climateTarget && (
          <ClimateDetailView
            location={location}
            period={climateTarget.period}
            onClose={() => setClimateTarget(null)}
          />
        )}
      </Suspense>
      <Card tint="sky">
        <CardHeader
          icon={CalendarRange}
          tint="sky"
          title={t('title.long_range')}
          subtitle={t('seasonal.subtitle')}
          action={
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              aria-label={t('title.long_range')}
              className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors shrink-0"
            >
              <ChevronDown
                size={16}
                className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          }
        />

        {expanded && (
          <>
            <FifteenDaySummary
              latitude={location.latitude}
              longitude={location.longitude}
              timeZone={location.timezone}
              weeks={outlook?.weeks ?? NO_WEEKS}
              onOpenDay={
                outlook
                  ? (i) => {
                      setRangeFocus(i);
                      setRangeOpen(true);
                    }
                  : undefined
              }
            />

            {/* Tier switcher */}
            <Segmented
              value={tier}
              options={TIER_OPTIONS.map((key) => ({
                value: key,
                label: t(`seasonal.tier.${key}`),
              }))}
              onChange={switchTier}
              ariaLabel={t('title.long_range')}
            />

            {outlookBody}

            <SeasonalAttribution seas5Issue={outlook?.seas5Issue} />
          </>
        )}
      </Card>
    </>
  );
}
