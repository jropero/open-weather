import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import type { Location, SeasonalPeriod, SeasonalVariable } from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import { useNow } from '../hooks/useNow';
import { hasMeaningfulRow } from '../utils/seasonal';
import { ensembleDaysInWeek } from '../utils/ensembleStats';
import { DialogHeader } from './ui/DialogHeader';
import { Segmented } from './ui/Segmented';
import { CHART_HEIGHT, VARS, type Tab } from './ensemble/chartParts';
import { CombinedBody } from './ensemble/CombinedBody';
import { SingleBody } from './ensemble/SingleBody';

const SINGLE_CHART_HEIGHT = 220;

interface Props {
  location: Location;
  period: SeasonalPeriod;
  weekIndex: number; // 0-based (0 = "Semana 1")
  initialVariable: SeasonalVariable;
  lowConfidence: boolean;
  onClose: () => void;
}

const INITIAL_TAB: Partial<Record<SeasonalVariable, Tab>> = {
  pressure: 'pressure_msl',
  snowfall: 'snowfall',
};
const initialTab = (v: SeasonalVariable): Tab => INITIAL_TAB[v] ?? 'combined';

export function EnsembleDetailView({
  location,
  period,
  weekIndex,
  initialVariable,
  lowConfidence,
  onClose,
}: Props) {
  const { language, t } = useLanguage();
  const now = useNow();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>(initialTab(initialVariable));
  const weeks = useMemo(() => [period], [period]);

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Snowfall tab only where the outlook itself shows a snow signal (hidden in Santo Domingo…)
  const vars = useMemo(
    () =>
      VARS.filter(
        (v) =>
          v.key !== 'snowfall' ||
          initialVariable === 'snowfall' ||
          hasMeaningfulRow('snowfall', [period]),
      ),
    [initialVariable, period],
  );
  const locale = language === 'en' ? 'en-GB' : 'es-ES';
  const fmtDate = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { ...opts, timeZone: 'UTC' });
  const weekLabel = `${t('ensemble.week')} ${weekIndex + 1}: ${fmtDate(period.start, { day: 'numeric' })}–${fmtDate(period.end, { day: 'numeric', month: 'short' })}`;
  const coveredDays = ensembleDaysInWeek(period.start, now);
  const activeMeta = vars.find((v) => v.key === tab);

  const tabs: { value: Tab; label: string }[] = [
    { value: 'combined', label: t('ensemble.var.combined') },
    ...vars.map((v) => ({ value: v.key, label: t(v.labelKey) })),
  ];

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      aria-labelledby="ensemble-detail-title"
      className="open:flex flex-col w-full max-w-none sm:max-w-2xl max-h-[92dvh] m-0 mt-auto sm:m-auto p-0 rounded-t-3xl sm:rounded-3xl bg-white text-slate-800 shadow-2xl overflow-hidden backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <DialogHeader
        icon={CalendarRange}
        tint="indigo"
        titleId="ensemble-detail-title"
        title={weekLabel}
        subtitle={
          <>
            {location.name}
            {coveredDays > 0 && coveredDays < 7 && (
              <> · {t('ensemble.coverage').replace('{n}', String(coveredDays))}</>
            )}
          </>
        }
        onClose={() => dialogRef.current?.close()}
        closeLabel={t('summary.close')}
      />

      <div className="shrink-0 overflow-x-auto px-4 pb-1 pt-3 [&>fieldset]:min-w-max">
        <Segmented
          value={tab}
          onChange={setTab}
          options={tabs}
          ariaLabel={t('ensemble.var.combined')}
          tint="indigo"
        />
      </div>

      {lowConfidence && (
        <div className="px-4 pt-1 shrink-0">
          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-[11px] rounded-xl px-3 py-1.5">
            {t('ensemble.low_confidence').replace('{week}', String(weekIndex + 1))}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-5">
        {tab === 'combined' || !activeMeta ? (
          <CombinedBody
            location={location}
            weekStart={period.start}
            weeks={weeks}
            chartHeight={CHART_HEIGHT}
          />
        ) : (
          <SingleBody
            key={tab}
            location={location}
            weekStart={period.start}
            weeks={weeks}
            chartHeight={SINGLE_CHART_HEIGHT}
            meta={activeMeta}
          />
        )}
      </div>
    </dialog>
  );
}
