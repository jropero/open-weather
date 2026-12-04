// Static class maps per tint so Tailwind sees every class (never build class names from strings)

export type CardTint = 'sky' | 'indigo' | 'emerald' | 'amber' | 'slate';

export const CARD_GRADIENT: Record<CardTint, string> = {
  sky: 'from-white to-sky-50',
  indigo: 'from-white to-indigo-50',
  emerald: 'from-white to-emerald-50',
  amber: 'from-white to-amber-50',
  slate: 'from-white to-slate-100',
};

export const HEADER_CHIP: Record<CardTint, string> = {
  sky: 'bg-sky-100 text-sky-600',
  indigo: 'bg-indigo-100 text-indigo-600',
  emerald: 'bg-emerald-100 text-emerald-600',
  amber: 'bg-amber-100 text-amber-600',
  slate: 'bg-slate-200 text-slate-600',
};

export const SEGMENT_ACTIVE: Record<CardTint, string> = {
  sky: 'bg-sky-600 text-white shadow-sm',
  indigo: 'bg-indigo-600 text-white shadow-sm',
  emerald: 'bg-emerald-600 text-white shadow-sm',
  amber: 'bg-amber-600 text-white shadow-sm',
  slate: 'bg-slate-700 text-white shadow-sm',
};

export const LINK_TEXT: Record<CardTint, string> = {
  sky: 'text-sky-700 hover:text-sky-900',
  indigo: 'text-indigo-700 hover:text-indigo-900',
  emerald: 'text-emerald-700 hover:text-emerald-900',
  amber: 'text-amber-700 hover:text-amber-900',
  slate: 'text-slate-600 hover:text-slate-800',
};

export const PILL_BUTTON: Record<CardTint, string> = {
  sky: 'bg-sky-100 text-sky-700 hover:bg-sky-200',
  indigo: 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200',
  emerald: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200',
  amber: 'bg-amber-100 text-amber-700 hover:bg-amber-200',
  slate: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
};
