import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

/** Default glass surface; alert tiles pass their own tinted colours through `colorClass`. */
export const GLASS_NEUTRAL = 'bg-white/10 border-white/10';

const BASE = 'rounded-2xl border px-3 py-2 text-white shadow-md backdrop-blur-md';
const INTERACTIVE =
  'text-left outline-none transition duration-150 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-white/70';

interface Common {
  colorClass?: string;
  className?: string;
  children: ReactNode;
}

type ButtonTile = Common & { as: 'button' } & Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'className' | 'children' | 'type'
  >;
type SectionTile = Common & { as?: 'section' } & Omit<
    HTMLAttributes<HTMLElement>,
    'className' | 'children'
  >;

/** Hero glass tile (SunDaysCard look): `section` by default, `button` when it opens something. */
export function GlassTile(props: Readonly<ButtonTile | SectionTile>) {
  const { colorClass = GLASS_NEUTRAL, className = '', children } = props;
  const surface = `${BASE} ${colorClass}`;
  if (props.as === 'button') {
    const { as: _as, colorClass: _c, className: _n, children: _ch, ...rest } = props;
    const hover = colorClass === GLASS_NEUTRAL ? 'hover:bg-white/15' : 'hover:brightness-110';
    return (
      <button
        {...rest}
        type="button"
        className={`${surface} ${INTERACTIVE} ${hover} ${className}`.trim()}
      >
        {children}
      </button>
    );
  }
  const { as: _as, colorClass: _c, className: _n, children: _ch, ...rest } = props;
  return (
    <section {...rest} className={`${surface} ${className}`.trim()}>
      {children}
    </section>
  );
}
