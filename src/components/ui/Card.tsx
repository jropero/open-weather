import type { HTMLAttributes } from 'react';
import { CARD_GRADIENT, type CardTint } from './tints';

interface CardProps extends HTMLAttributes<HTMLElement> {
  tint?: CardTint;
}

/** Light gradient card shared by every section below the hero (Rhine reference style). */
export function Card({
  tint = 'slate',
  className = '',
  children,
  ...rest
}: Readonly<CardProps>) {
  return (
    <section
      {...rest}
      className={`flex flex-col gap-2 rounded-2xl bg-gradient-to-br p-3.5 text-slate-800 shadow-lg ${CARD_GRADIENT[tint]} ${className}`.trim()}
    >
      {children}
    </section>
  );
}
