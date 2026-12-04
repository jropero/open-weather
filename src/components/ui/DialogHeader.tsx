import type { ReactNode } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { HEADER_CHIP, type CardTint } from './tints';

interface TitleProps {
  icon: LucideIcon;
  title: ReactNode;
  tint?: CardTint;
  /** id of the `<h2>`, for `aria-labelledby` on the dialog */
  titleId?: string;
  subtitle?: ReactNode;
}

/** Tinted icon chip + title + muted subtitle (the left part of every light dialog header). */
export function DialogTitle({
  icon: Icon,
  title,
  tint = 'slate',
  titleId,
  subtitle,
}: Readonly<TitleProps>) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${HEADER_CHIP[tint]}`}
      >
        <Icon size={16} />
      </span>
      <div className="min-w-0">
        <h2 id={titleId} className="text-sm font-bold leading-tight text-slate-800">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[11px] font-medium leading-tight text-slate-500 tabular-nums">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

export function DialogClose({
  onClick,
  label,
  className = '',
}: Readonly<{ onClick: () => void; label: string; className?: string }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 outline-none transition-colors hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-slate-400 ${className}`.trim()}
    >
      <X size={16} aria-hidden="true" />
    </button>
  );
}

interface HeaderProps extends TitleProps {
  onClose: () => void;
  closeLabel: string;
}

/** Light dialog header: title block on the left, round close button on the right. */
export function DialogHeader({ onClose, closeLabel, ...title }: Readonly<HeaderProps>) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-3">
      <DialogTitle {...title} />
      <DialogClose onClick={onClose} label={closeLabel} />
    </header>
  );
}
