import { Thermometer } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import {
  CRITTER_MAX,
  feltBarPct,
  type Critter,
  type FeltBand,
  type TempCompareEntry,
  type TempComparison as Comparison,
} from '../utils/tempCompare';
import { CityName, ComparisonRow } from './ComparisonRow';
import { fill } from './summary/format';

// "Feels like now" block of the comparison panel: felt temperature per city + penguin / shrimp index.

interface Props {
  comparison: Comparison;
  names: Record<string, string>;
  saved: ReadonlySet<string>;
  onSelect: (id: string) => void;
}

const BAR_COLOR: Record<FeltBand, string> = {
  freezing: 'bg-indigo-400',
  cold: 'bg-sky-400',
  mild: 'bg-emerald-400',
  warm: 'bg-amber-400',
  hot: 'bg-orange-500',
};
const EMOJI = { penguin: '🐧', shrimp: '🦐' } as const;
const GRID = 'grid grid-cols-[5.75rem_minmax(0,1fr)_2rem_4.5rem] items-center gap-x-2';

function Bar({ entry, lo, hi }: Readonly<{ entry: TempCompareEntry; lo: number; hi: number }>) {
  const zero = lo < 0 && hi > 0 ? feltBarPct(0, lo, hi) : null;
  return (
    <div className="relative h-2 flex-1 rounded-full bg-stone-200 overflow-hidden">
      <div
        className={`sun-bar-x h-full rounded-full ${BAR_COLOR[entry.band]}`}
        style={{ width: `${feltBarPct(entry.felt, lo, hi)}%` }}
      />
      {zero !== null && (
        <span
          className="absolute inset-y-0 border-l border-dashed border-slate-400"
          style={{ left: `${zero}%` }}
        />
      )}
    </div>
  );
}

function Critters({ critter }: Readonly<{ critter: Critter | null }>) {
  const { t } = useLanguage();
  if (!critter) return <span />;
  const title = t(
    critter.kind === 'penguin' ? 'tempcmp.index.penguin' : 'tempcmp.index.shrimp',
  );
  return (
    <span className="flex justify-end text-xs leading-none" title={title}>
      {Array.from({ length: CRITTER_MAX }, (_, i) => (
        <span key={i} className={i < critter.count ? 'opacity-100' : 'opacity-20'}>
          {EMOJI[critter.kind]}
        </span>
      ))}
    </span>
  );
}

function srLabel(e: TempCompareEntry, name: string, t: (k: string) => string): string {
  const v = String(Math.round(e.felt));
  if (!e.critter) return fill(t('tempcmp.sr.item'), { n: name, v });
  const idx = fill(t(`tempcmp.sr.${e.critter.kind}`), {
    a: String(e.critter.count),
    m: String(CRITTER_MAX),
  });
  return fill(t('tempcmp.sr.item.index'), { n: name, v, i: idx });
}

function Row({
  entry,
  name,
  saved,
  lo,
  hi,
  onSelect,
}: Readonly<{
  entry: TempCompareEntry;
  name: string;
  saved: boolean;
  lo: number;
  hi: number;
  onSelect: () => void;
}>) {
  const { t } = useLanguage();
  return (
    <ComparisonRow
      label={saved ? `${srLabel(entry, name, t)}, ${t('cmp.saved')}` : srLabel(entry, name, t)}
      isCurrent={entry.isCurrent}
      onSelect={onSelect}
      gridClass={GRID}
    >
      <CityName name={name} saved={saved} />
      <div className="flex min-w-0 items-center">
        <Bar entry={entry} lo={lo} hi={hi} />
      </div>
      <span className="text-right font-bold tabular-nums">{Math.round(entry.felt)}°</span>
      <Critters critter={entry.critter} />
    </ComparisonRow>
  );
}

export function TempComparison({ comparison, names, saved, onSelect }: Readonly<Props>) {
  const { t } = useLanguage();
  return (
    <section
      data-temp-compare
      className="rounded-xl bg-gradient-to-br from-amber-50 to-white border border-amber-100 p-2.5 text-slate-800"
    >
      <div aria-hidden="true" className="mb-1.5 flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-600">
          <Thermometer size={13} className="text-orange-500" />
          {t('tempcmp.title')}
        </h4>
        <span className="text-[10px] font-medium text-slate-400">{t('tempcmp.hint')}</span>
      </div>
      <ul className="flex flex-col">
        {comparison.entries.map((e) => (
          <Row
            key={e.id}
            entry={e}
            name={names[e.id] ?? e.id}
            saved={saved.has(e.id)}
            lo={comparison.lo}
            hi={comparison.hi}
            onSelect={() => onSelect(e.id)}
          />
        ))}
      </ul>
    </section>
  );
}
