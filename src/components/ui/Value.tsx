type ValueSize = 'lg' | 'md' | 'sm';

const VALUE_SIZE: Record<ValueSize, string> = {
  lg: 'text-3xl',
  md: 'text-2xl',
  sm: 'text-base',
};

interface ValueProps {
  value: string | number;
  unit?: string;
  size?: ValueSize;
  className?: string;
}

/** Bold tabular number with a small muted unit. */
export function Value({ value, unit, size = 'md', className = '' }: Readonly<ValueProps>) {
  return (
    <span className="flex items-baseline gap-1">
      <span
        className={`${VALUE_SIZE[size]} font-black leading-none tabular-nums ${className || 'text-slate-900'}`}
      >
        {value}
      </span>
      {unit && <span className="text-xs font-bold text-slate-400">{unit}</span>}
    </span>
  );
}
