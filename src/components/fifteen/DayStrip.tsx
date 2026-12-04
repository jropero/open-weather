import { Cloud, CloudSnow, CloudRain, CloudSun, Sun, type LucideIcon } from 'lucide-react';
import { useLanguage } from '../../hooks/useLanguage';
import type { DayInfo, SkyClass } from '../../utils/fifteenDay';
import type { FormatLang } from '../../utils/format';
import { dayLabel, weekdayLetter } from './pointText';

const SKY: Record<SkyClass, { Icon: LucideIcon; cls: string }> = {
  sun: { Icon: Sun, cls: 'text-amber-500' },
  partly: { Icon: CloudSun, cls: 'text-amber-500' },
  cloud: { Icon: Cloud, cls: 'text-slate-400' },
  rain: { Icon: CloudRain, cls: 'text-sky-500' },
  snow: { Icon: CloudSnow, cls: 'text-blue-400' },
};

const round = (n: number | null) =>
  n === null ? '–' : String(Math.round(n)).replace('-', '−');
const unit = (n: number | null, u: string) => (n === null ? '–' : `${round(n)}${u}`);

/** Rain/snow dot: 3 px at ~1 mm up to 8 px at 10+ mm. */
function dotSize(mm: number | null): number {
  if (mm === null || mm < 0.5) return 0;
  return Math.round(3 + Math.min(mm, 10) / 2);
}

type T = (key: string) => string;

const isSnowy = (day: DayInfo) => day.snow !== null && day.snow >= 0.5;

function rainLabel(day: DayInfo, t: T): string {
  if (isSnowy(day)) return t('fifteen.day.snow').replace('{cm}', round(day.snow));
  if (day.precip !== null && day.precip >= 0.5) {
    return t('fifteen.day.rain').replace('{mm}', round(day.precip));
  }
  return t('fifteen.day.dry');
}

function dayLabelSr(day: DayInfo, t: T, lang: FormatLang): string {
  return t('fifteen.day.sr')
    .replace('{date}', dayLabel(day.date, lang))
    .replace('{sun}', round(day.sunHours))
    .replace('{tmax}', round(day.tMax))
    .replace('{tmin}', round(day.tMin))
    .replace('{rain}', rainLabel(day, t));
}

function WetDot({ day }: Readonly<{ day: DayInfo }>) {
  const size = dotSize(day.precip ?? day.snow);
  return (
    <span className="flex h-2 items-center">
      {size > 0 && (
        <span
          className={`rounded-full ${day.sky === 'snow' ? 'bg-blue-300' : 'bg-sky-400'}`}
          style={{ width: size, height: size }}
        />
      )}
    </span>
  );
}

function Visual({ day }: Readonly<{ day: DayInfo }>) {
  const { language } = useLanguage();
  const sky = day.sky ? SKY[day.sky] : null;
  return (
    <span aria-hidden="true" className="flex flex-col items-center gap-0.5">
      <span className="text-[8px] font-bold uppercase text-slate-400">
        {weekdayLetter(day.date, language)}
      </span>
      <span className="font-bold text-slate-700">{Number(day.date.slice(8))}</span>
      {sky ? (
        <sky.Icon size={14} strokeWidth={1.75} className={`my-0.5 ${sky.cls}`} />
      ) : (
        <span className="my-0.5 h-3.5" />
      )}
      <span className="font-bold text-amber-600">{unit(day.sunHours, 'h')}</span>
      <span className="font-bold text-slate-800">{unit(day.tMax, '°')}</span>
      <span className="text-slate-400">{unit(day.tMin, '°')}</span>
      <WetDot day={day} />
    </span>
  );
}

interface ColumnProps {
  day: DayInfo;
  index: number;
  selected: boolean;
  controlsId: string;
  onSelect: (index: number) => void;
}

function Column({ day, index, selected, controlsId, onSelect }: Readonly<ColumnProps>) {
  const { t, language } = useLanguage();
  return (
    <li
      className={`min-w-0 ${day.weekStart ? 'border-l border-slate-200' : ''} ${index >= 7 ? 'opacity-75' : ''}`}
    >
      <button
        type="button"
        onClick={() => onSelect(index)}
        aria-expanded={selected}
        aria-controls={controlsId}
        aria-label={dayLabelSr(day, t, language)}
        className={`flex w-full flex-col items-center rounded-md py-1 text-[9px] leading-none tabular-nums tracking-tight transition-colors hover:bg-slate-100 active:bg-slate-200 ${selected ? 'bg-sky-100 ring-1 ring-sky-300 hover:bg-sky-100' : ''}`}
      >
        <Visual day={day} />
      </button>
    </li>
  );
}

function Legend() {
  const { t } = useLanguage();
  return (
    <p
      aria-hidden="true"
      className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-500"
    >
      <span className="inline-flex items-center gap-0.5">
        <Sun size={11} className="text-amber-500" />
        {t('fifteen.legend.sun')}
      </span>
      <span className="font-bold text-slate-800">{t('fifteen.legend.max')}</span>
      <span className="font-bold text-slate-400">{t('fifteen.legend.min')}</span>
      <span className="inline-flex items-center gap-0.5">
        <span className="size-1.5 rounded-full bg-sky-400" />
        {t('fifteen.legend.rain')}
      </span>
    </p>
  );
}

export function DayStrip({
  days,
  selected,
  controlsId,
  onSelect,
}: Readonly<{
  days: DayInfo[];
  selected: number | null;
  controlsId: string;
  onSelect: (index: number) => void;
}>) {
  const { t } = useLanguage();
  return (
    <div className="border-t border-slate-100 pt-1.5">
      <ul
        aria-label={t('fifteen.strip.label')}
        className="grid gap-0"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d, i) => (
          <Column
            key={d.date}
            day={d}
            index={i}
            selected={selected === i}
            controlsId={controlsId}
            onSelect={onSelect}
          />
        ))}
      </ul>
      <Legend />
    </div>
  );
}
