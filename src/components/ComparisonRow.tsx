import { Bookmark } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  /** Full accessible label of the row. */
  label: string;
  isCurrent: boolean;
  onSelect: () => void;
  /** Static Tailwind grid classes of the visual columns. */
  gridClass: string;
  children: ReactNode;
}

const BASE = 'w-full rounded-lg px-1.5 py-1.5 text-left text-[11px] text-slate-700';
const INTERACTIVE =
  'transition-colors hover:bg-amber-100/50 active:bg-amber-100 focus-visible:outline-2 focus-visible:outline-indigo-500';

/** Row of a comparison chart: a button that switches location, or the highlighted active row. */
export function ComparisonRow({
  label,
  isCurrent,
  onSelect,
  gridClass,
  children,
}: Readonly<Props>) {
  const visual = (
    <span aria-hidden="true" className="contents">
      {children}
    </span>
  );
  if (isCurrent) {
    return (
      <li>
        <div aria-current="true" className={`${BASE} ${gridClass} bg-amber-100/60 font-bold`}>
          <span className="sr-only">{label}</span>
          {visual}
        </div>
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        onClick={onSelect}
        className={`${BASE} ${gridClass} ${INTERACTIVE}`}
      >
        {visual}
      </button>
    </li>
  );
}

/** City name cell; saved (custom) locations get a small bookmark before the name. */
export function CityName({ name, saved }: Readonly<{ name: string; saved: boolean }>) {
  return (
    <span className="flex min-w-0 items-center gap-1" title={name}>
      {saved && (
        <Bookmark
          size={10}
          aria-hidden="true"
          className="shrink-0 fill-indigo-400 text-indigo-500"
        />
      )}
      <span className="truncate">{name}</span>
    </span>
  );
}
