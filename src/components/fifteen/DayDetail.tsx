import {
  Maximize2,
  Snowflake,
  Sun,
  ThermometerSnowflake,
  ThermometerSun,
  Wind,
  CloudRain,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import type { DayInfo } from '../../utils/fifteenDay';
import { formatDecimal } from '../../utils/format';
import { GUST_THRESHOLDS, getGustLevel } from '../../utils/weatherCodes';
import { PILL_BUTTON } from '../ui/tints';
import { IconChip, type Tone } from '../summary/IconChip';
import { fullDayLabel } from './pointText';

interface Row {
  key: string;
  icon: LucideIcon;
  tone: Tone;
  label: string;
  value: string;
  note?: string | null;
}

const deg = (n: number | null) => (n === null ? '–' : `${Math.round(n)}°`.replace('-', '−'));
const pctNote = (t: (k: string) => string, key: string, n: number | null) =>
  n === null ? null : t(key).replace('{n}', String(n));

// eslint-disable-next-line sonarjs/cognitive-complexity
function rows(day: DayInfo, t: (k: string) => string, lang: 'es' | 'en'): Row[] {
  const dec = (n: number) => formatDecimal(n, lang, 1).replace(/[.,]0$/, '');
  const out: Row[] = [];
  if (day.sunHours !== null) {
    out.push({
      key: 'sun',
      icon: Sun,
      tone: 'amber',
      label: t('fifteen.detail.sun'),
      value: t('fifteen.detail.sun.value')
        .replace('{h}', dec(day.sunHours))
        .replace('{d}', dec(day.daylightH)),
      note: pctNote(t, 'fifteen.detail.sun.pct', day.pSunny),
    });
  }
  out.push(
    {
      key: 'max',
      icon: ThermometerSun,
      tone: 'orange',
      label: t('fifteen.detail.max'),
      value: deg(day.tMax),
    },
    {
      key: 'min',
      icon: ThermometerSnowflake,
      tone: 'cyan',
      label: t('fifteen.detail.min'),
      value: deg(day.tMin),
    },
  );
  const wet = day.precip !== null && day.precip >= 0.1;
  out.push({
    key: 'rain',
    icon: CloudRain,
    tone: 'sky',
    label: t('fifteen.detail.rain'),
    value: wet
      ? t('fifteen.detail.rain.value').replace('{mm}', dec(day.precip ?? 0))
      : t('fifteen.detail.rain.none'),
    note: wet ? pctNote(t, 'fifteen.detail.rain.pct', day.pRain) : null,
  });
  if (day.snow !== null && day.snow > 0.05) {
    out.push({
      key: 'snow',
      icon: Snowflake,
      tone: 'blue',
      label: t('fifteen.detail.snow'),
      value: t('fifteen.detail.snow.value').replace('{cm}', dec(day.snow)),
    });
  }
  const level =
    day.gust !== null && day.gust >= GUST_THRESHOLDS.breezy ? getGustLevel(day.gust) : null;
  if (day.gust !== null && level) {
    out.push({
      key: 'gust',
      icon: Wind,
      tone: 'teal',
      label: t('fifteen.detail.gust'),
      value: `${Math.round(day.gust)} km/h`,
      note: t(`fifteen.wind.${level}`),
    });
  }
  if (day.pFrost !== null && day.pFrost >= 20 && day.tMin !== null && day.tMin <= 2) {
    out.push({
      key: 'frost',
      icon: ThermometerSnowflake,
      tone: 'cyan',
      label: t('fifteen.detail.frost'),
      value: t('fifteen.detail.frost.value').replace('{n}', String(day.pFrost)),
    });
  }
  return out;
}

export function DayDetail({
  id,
  day,
  onOpenRange,
}: Readonly<{ id: string; day: DayInfo; onOpenRange?: () => void }>) {
  const { t, language } = useLanguage();
  return (
    <div
      id={id}
      className="summary-rise-inline mt-2 rounded-xl border border-slate-100 bg-white p-2.5"
    >
      <p className="mb-2 text-xs font-bold text-slate-800">
        {fullDayLabel(day.date, language)}
      </p>
      <ul className="flex flex-col gap-1.5">
        {rows(day, t, language).map((r) => (
          <li key={r.key} className="grid grid-cols-[2rem_1fr_auto] items-center gap-2">
            <IconChip icon={r.icon} tone={r.tone} />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">{r.label}</p>
              {r.note && <p className="text-[10px] leading-snug text-slate-400">{r.note}</p>}
            </div>
            <span className="text-right text-[13px] font-bold tabular-nums text-slate-800">
              {r.value}
            </span>
          </li>
        ))}
      </ul>
      {onOpenRange && (
        <button
          type="button"
          onClick={onOpenRange}
          aria-haspopup="dialog"
          className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-colors ${PILL_BUTTON.sky}`}
        >
          <Maximize2 size={12} aria-hidden="true" />
          {t('fifteen.detail.open')}
        </button>
      )}
    </div>
  );
}
