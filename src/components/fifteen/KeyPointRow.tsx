import {
  Cloud,
  CloudDrizzle,
  CloudOff,
  CloudRain,
  Snowflake,
  Sun,
  ThermometerSnowflake,
  ThermometerSun,
  TrendingDown,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import type { DayInfo, KeyPoint, PointKind } from '../../utils/fifteenDay';
import { IconChip, type Tone } from '../summary/IconChip';
import { pointText } from './pointText';

const VISUAL: Record<PointKind, { icon: LucideIcon; tone: Tone }> = {
  sun: { icon: Sun, tone: 'amber' },
  sunavg: { icon: Sun, tone: 'amber' },
  grey: { icon: Cloud, tone: 'slate' },
  frost: { icon: ThermometerSnowflake, tone: 'cyan' },
  cold: { icon: TrendingDown, tone: 'blue' },
  warm: { icon: ThermometerSun, tone: 'orange' },
  snow: { icon: Snowflake, tone: 'blue' },
  rain: { icon: CloudRain, tone: 'sky' },
  wet: { icon: CloudDrizzle, tone: 'sky' },
  dry: { icon: CloudOff, tone: 'emerald' },
  wind: { icon: Wind, tone: 'teal' },
};

export function KeyPointRow({ point, days }: Readonly<{ point: KeyPoint; days: DayInfo[] }>) {
  const { t, language } = useLanguage();
  const { icon, tone } = VISUAL[point.kind];
  return (
    <li className="grid grid-cols-[2rem_1fr_auto] items-center gap-2">
      <IconChip icon={icon} tone={tone} />
      <p className="text-[13px] font-semibold leading-snug text-slate-800">
        {pointText(point, days, t, language)}
      </p>
      {point.pct !== null && (
        <span
          title={t('fifteen.pct.title').replace('{n}', String(point.pct))}
          className="text-[11px] font-semibold tabular-nums text-slate-500"
        >
          <span aria-hidden="true">{point.pct} %</span>
          <span className="sr-only">
            {t('fifteen.pct.sr').replace('{n}', String(point.pct))}
          </span>
        </span>
      )}
    </li>
  );
}
