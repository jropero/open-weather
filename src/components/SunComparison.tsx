import { Moon, Star, Sun } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { BRIGHT_LUX, formatLux, type LightLevel } from '../utils/daylight';
import { formatDecimal } from '../utils/format';
import { luxBarPct } from '../utils/sunDays';
import type { SunCompareEntry, SunComparison as Comparison } from '../utils/sunCompare';
import { fill } from './summary/format';
import { CityName, ComparisonRow } from './ComparisonRow';

// "Sun now" block of the comparison panel: where is the light best right now, and how sunny is today.

interface Props {
  comparison: Comparison;
  names: Record<string, string>;
  saved: ReadonlySet<string>;
  onSelect: (id: string) => void;
}

type Lang = 'es' | 'en';

const BAR_COLOR: Record<LightLevel, string> = {
  dark: 'bg-slate-300',
  dim: 'bg-slate-400',
  bright: 'bg-amber-400',
  very_bright: 'bg-amber-500',
};
const GUIDE_LEFT = `${luxBarPct(BRIGHT_LUX)}%`;

function Bar({ entry }: Readonly<{ entry: SunCompareEntry }>) {
  const { now } = entry;
  if (now.kind === 'day') {
    return (
      <div className="relative h-2 flex-1 rounded-full bg-stone-200 overflow-hidden">
        <div
          className={`sun-bar-x h-full rounded-full ${BAR_COLOR[now.level]}`}
          style={{ width: `${luxBarPct(now.lux)}%` }}
        />
        <span
          className="absolute inset-y-0 border-l border-dashed border-slate-400"
          style={{ left: GUIDE_LEFT }}
        />
      </div>
    );
  }
  return <div className="flex-1" />;
}

function NowValue({ entry, lang }: Readonly<{ entry: SunCompareEntry; lang: Lang }>) {
  const { t } = useLanguage();
  const { now } = entry;
  if (now.kind === 'night') {
    return (
      <span className="flex items-center justify-end gap-1 text-indigo-600 font-semibold">
        <Moon size={12} aria-hidden="true" />
        {t('light.now.night')}
      </span>
    );
  }
  if (now.kind === 'none') return <span className="text-right text-slate-400">—</span>;
  return (
    <span className="text-right font-bold tabular-nums">{formatLux(now.lux, lang, false)}</span>
  );
}

function SunHours({ hours, lang }: Readonly<{ hours: number | null; lang: Lang }>) {
  const { t } = useLanguage();
  if (hours === null) return <span className="text-slate-400 text-right">—</span>;
  return (
    <span
      className="flex items-center justify-end gap-1 text-amber-700 tabular-nums"
      title={fill(t('suncmp.sun_today'), { h: formatDecimal(hours, lang) })}
    >
      <Sun size={11} aria-hidden="true" />
      {formatDecimal(hours, lang)} h
    </span>
  );
}

function srItem(e: SunCompareEntry, name: string, lang: Lang, t: (k: string) => string) {
  const h = e.sunHours === null ? '?' : formatDecimal(e.sunHours, lang);
  if (e.now.kind === 'none') return fill(t('suncmp.sr.none'), { n: name });
  if (e.now.kind === 'night') return fill(t('suncmp.sr.night'), { n: name, h });
  return fill(t('suncmp.sr.item'), { n: name, v: formatLux(e.now.lux, lang), h });
}

const GRID =
  'grid grid-cols-[5.5rem_minmax(0,1fr)_2.5rem_3.25rem] items-center gap-x-2 gap-y-0';

function Row({
  entry,
  name,
  saved,
  leader,
  lang,
  onSelect,
}: Readonly<{
  entry: SunCompareEntry;
  name: string;
  saved: boolean;
  leader: boolean;
  lang: Lang;
  onSelect: () => void;
}>) {
  const { t } = useLanguage();
  return (
    <ComparisonRow
      label={
        saved
          ? `${srItem(entry, name, lang, t)}, ${t('cmp.saved')}`
          : srItem(entry, name, lang, t)
      }
      isCurrent={entry.isCurrent}
      onSelect={onSelect}
      gridClass={GRID}
    >
      <CityName name={name} saved={saved} />
      <div className="flex min-w-0 items-center gap-1.5">
        <Bar entry={entry} />
      </div>
      <NowValue entry={entry} lang={lang} />
      <SunHours hours={entry.sunHours} lang={lang} />
      {leader && (
        <span className="col-span-4 justify-self-start pl-1 text-[9px] font-bold uppercase tracking-wide text-amber-700">
          <Star size={9} aria-hidden="true" className="mr-0.5 inline fill-current" />
          {t('suncmp.best')}
        </span>
      )}
    </ComparisonRow>
  );
}

export function SunComparison({ comparison, names, saved, onSelect }: Readonly<Props>) {
  const { language, t } = useLanguage();
  return (
    <section
      data-sun-compare
      className="rounded-xl bg-gradient-to-br from-amber-50 to-white border border-amber-100 p-2.5 text-slate-800"
    >
      <div>
        <div aria-hidden="true" className="mb-1.5 flex items-center justify-between gap-2">
          <h4 className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <Sun size={13} className="text-amber-500" />
            {t('suncmp.title')}
          </h4>
          <span className="text-[10px] font-medium text-slate-400">{t('suncmp.hint')}</span>
        </div>
        <ul className="flex flex-col">
          {comparison.entries.map((e) => (
            <Row
              key={e.id}
              entry={e}
              name={names[e.id] ?? e.id}
              saved={saved.has(e.id)}
              leader={e.id === comparison.leaderId}
              lang={language}
              onSelect={() => onSelect(e.id)}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
