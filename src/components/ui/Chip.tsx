import type { ReactNode } from 'react';

export type ChipTone =
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'purple'
  | 'indigo'
  | 'slate'
  | 'neutral';

const CHIP_TONE: Record<ChipTone, string> = {
  sky: 'bg-sky-100 text-sky-700',
  emerald: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-700',
  orange: 'bg-orange-100 text-orange-700',
  red: 'bg-red-100 text-red-700',
  yellow: 'bg-yellow-100 text-yellow-800',
  purple: 'bg-purple-100 text-purple-700',
  indigo: 'bg-indigo-100 text-indigo-700',
  slate: 'bg-slate-100 text-slate-600',
  neutral: 'bg-slate-50 font-medium text-slate-500',
};

interface ChipProps {
  tone?: ChipTone;
  /** Overrides the tone colours (e.g. level classes coming from the scientific utils). */
  colorClass?: string;
  title?: string;
  className?: string;
  children: ReactNode;
}

/** Small rounded chip: tinted (`bg-{c}-100 text-{c}-700`) or neutral metric chip. */
export function Chip({
  tone = 'slate',
  colorClass,
  title,
  className = '',
  children,
}: Readonly<ChipProps>) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${colorClass ?? CHIP_TONE[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
