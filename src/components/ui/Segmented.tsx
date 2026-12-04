import { SEGMENT_ACTIVE, type CardTint } from './tints';

interface Option<T> {
  value: T;
  label: string;
}

interface SegmentedProps<T> {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  tint?: CardTint;
}

/** Rhine-style pill tabs (`aria-pressed` buttons in a fieldset). */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  tint = 'sky',
}: Readonly<SegmentedProps<T>>) {
  return (
    <fieldset aria-label={ariaLabel} className="flex gap-0.5 rounded-full bg-slate-100 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`flex-1 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-bold transition-colors ${
            value === o.value ? SEGMENT_ACTIVE[tint] : 'text-slate-500 hover:bg-white/70'
          }`}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}
