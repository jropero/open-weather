import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { HEADER_CHIP, type CardTint } from './tints';

interface CardHeaderProps {
  icon: LucideIcon;
  title: ReactNode;
  tint?: CardTint;
  subtitle?: ReactNode;
  action?: ReactNode;
}

/** Tinted icon chip + uppercase title + optional muted subtitle + optional right action. */
export function CardHeader({
  icon: Icon,
  title,
  tint = 'slate',
  subtitle,
  action,
}: Readonly<CardHeaderProps>) {
  return (
    <header className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${HEADER_CHIP[tint]}`}
          aria-hidden="true"
        >
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <h3 className="text-xs font-bold uppercase leading-tight tracking-widest text-slate-500">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] font-medium leading-tight text-slate-400">{subtitle}</p>
          )}
        </div>
      </div>
      {action}
    </header>
  );
}
