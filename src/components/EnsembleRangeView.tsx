import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarRange, Smartphone } from 'lucide-react';
import type { Location, SeasonalPeriod } from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import { useNow } from '../hooks/useNow';
import { useOrientationPrompt } from '../hooks/useOrientationPrompt';
import { hasMeaningfulRow } from '../utils/seasonal';
import { DialogClose, DialogTitle } from './ui/DialogHeader';
import { Segmented } from './ui/Segmented';
import { VARS, type SingleVarMeta, type Tab } from './ensemble/chartParts';
import { CombinedBody } from './ensemble/CombinedBody';
import { SingleBody } from './ensemble/SingleBody';
import { ENSEMBLE_DAYS, ensembleDaysInWeek } from '../utils/ensembleStats';

interface Props {
  location: Location;
  /** Every EC46 week of the outlook (the ones overlapping the ensemble window are used). */
  weeks: SeasonalPeriod[];
  /** Day of the window (0 = today) to bring into view in the sideways-scrolling portrait chart. */
  focusDay?: number | null;
  onClose: () => void;
}

// Fills the viewport under the one-row header (caption + x axis + legend margins included);
// never smaller than 240 px, the body scrolls instead.
const CHART_HEIGHT = 'max(240px, calc(100dvh - 8rem))';

function RotatePrompt({ onShowAnyway }: { onShowAnyway: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center justify-center gap-4 h-full min-h-64 text-center px-6">
      <Smartphone size={48} className="text-sky-500 range-rotate-hint" aria-hidden="true" />
      <p className="text-base font-bold text-slate-800">{t('ensemble.range.rotate')}</p>
      <button
        type="button"
        onClick={onShowAnyway}
        className="px-4 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors"
      >
        {t('ensemble.range.show_anyway')}
      </button>
    </div>
  );
}

function RangeBody({
  tab,
  meta,
  location,
  weeks,
  portrait,
  focusDay,
}: {
  tab: Tab;
  meta: SingleVarMeta | undefined;
  location: Location;
  weeks: SeasonalPeriod[];
  portrait: boolean;
  focusDay: number | null;
}) {
  const common = { location, weekStart: null, weeks, chartHeight: CHART_HEIGHT, range: true };
  const body =
    tab === 'combined' || !meta ? (
      <CombinedBody {...common} />
    ) : (
      <SingleBody key={tab} {...common} meta={meta} />
    );
  if (!portrait) return body;
  // Forced portrait scrolls sideways instead of squeezing 360 hourly points
  return <PortraitScroller focusDay={focusDay}>{body}</PortraitScroller>;
}

const SCROLLER_MIN_WIDTH = 720;

function PortraitScroller({
  focusDay,
  children,
}: {
  focusDay: number | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Centre the tapped day (the chart spans ENSEMBLE_DAYS evenly across the scroller)
  useEffect(() => {
    const el = ref.current;
    if (!el || focusDay === null) return;
    const x = ((focusDay + 0.5) / ENSEMBLE_DAYS) * SCROLLER_MIN_WIDTH - el.clientWidth / 2;
    el.scrollLeft = Math.max(0, x);
  }, [focusDay]);
  return (
    <div ref={ref} className="overflow-x-auto">
      <div style={{ minWidth: SCROLLER_MIN_WIDTH }}>{children}</div>
    </div>
  );
}

export function EnsembleRangeView({ location, weeks, focusDay = null, onClose }: Props) {
  const { t } = useLanguage();
  const now = useNow();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>('combined');
  const { prompt, portrait, dismiss } = useOrientationPrompt();
  // A forced portrait view scrolls sideways instead of squeezing 360 hourly points
  const [forcedPortrait, setForcedPortrait] = useState(false);
  // Back in landscape the chart fits again: no sideways scroller, full height
  const squeezed = forcedPortrait && portrait;

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Weeks overlapping the ensemble window (always a prefix of the outlook weeks)
  const rangeWeeks = useMemo(
    () => weeks.filter((w) => ensembleDaysInWeek(w.start, now) > 0),
    [weeks, now],
  );
  const vars = useMemo(
    () => VARS.filter((v) => v.key !== 'snowfall' || hasMeaningfulRow('snowfall', rangeWeeks)),
    [rangeWeeks],
  );
  const activeMeta = vars.find((v) => v.key === tab);
  const tabs: { value: Tab; label: string }[] = [
    { value: 'combined', label: t('ensemble.var.combined') },
    ...vars.map((v) => ({ value: v.key, label: t(v.labelKey) })),
  ];

  const showAnyway = () => {
    setForcedPortrait(true);
    dismiss();
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      aria-labelledby="ensemble-range-title"
      className="open:flex flex-col w-screen h-[100dvh] max-w-none max-h-none m-0 p-0 rounded-none bg-white text-slate-800 overflow-hidden backdrop:bg-black/60"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 bg-white px-4 py-2.5">
        <DialogTitle
          icon={CalendarRange}
          tint="indigo"
          titleId="ensemble-range-title"
          title={t('ensemble.range.title')}
          subtitle={location.name}
        />
        <div className="order-last w-full overflow-x-auto sm:order-none sm:w-auto sm:flex-1 [&>fieldset]:min-w-max">
          <Segmented
            value={tab}
            onChange={setTab}
            options={tabs}
            ariaLabel={t('ensemble.var.combined')}
            tint="indigo"
          />
        </div>
        <DialogClose
          onClick={() => dialogRef.current?.close()}
          label={t('summary.close')}
          className="ml-auto sm:ml-0"
        />
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-5">
        {prompt ? (
          <RotatePrompt onShowAnyway={showAnyway} />
        ) : (
          <RangeBody
            tab={tab}
            location={location}
            weeks={rangeWeeks}
            meta={activeMeta}
            portrait={squeezed}
            focusDay={focusDay}
          />
        )}
      </div>
    </dialog>
  );
}
