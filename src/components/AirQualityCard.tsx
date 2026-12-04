import { lazy, Suspense, useState } from 'react';
import {
  Flower,
  Flower2,
  Leaf,
  Sprout,
  TreeDeciduous,
  Wind,
  Wheat,
  type LucideIcon,
} from 'lucide-react';
import type { AirQualityData } from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';
import { Chip } from './ui/Chip';
import { Value } from './ui/Value';
import { getAqiInfo, getPollenLevel } from '../utils/weatherCodes';

// Loaded on first "View detail" tap — keeps the chart dialog out of the initial bundle
const AirQualityDetail = lazy(() =>
  import('./AirQualityDetail').then((m) => ({ default: m.AirQualityDetail })),
);

interface Props {
  aq: AirQualityData & { currentAqi: number };
  timezone: string | null;
}

const pm25dot = (v: number) => {
  if (v < 12) return 'bg-emerald-400';
  if (v < 35.5) return 'bg-yellow-400';
  if (v < 55.5) return 'bg-orange-400';
  return 'bg-red-500';
};

const pm10dot = (v: number) => {
  if (v < 54) return 'bg-emerald-400';
  if (v < 154) return 'bg-yellow-400';
  if (v < 254) return 'bg-orange-400';
  return 'bg-red-500';
};

function PmRow({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
      <span>
        {label}{' '}
        <span className="font-bold tabular-nums text-slate-700">{value.toFixed(1)}</span>{' '}
        <span className="text-[10px] font-bold text-slate-400">μg/m³</span>
      </span>
      <span className={`ml-2 h-2.5 w-2.5 rounded-full ${dot}`} />
    </div>
  );
}

function PmRows({ pm25, pm10 }: Readonly<{ pm25: number | null; pm10: number | null }>) {
  if (pm25 === null && pm10 === null) return null;
  return (
    <div className="flex flex-col gap-0.5">
      {pm25 !== null && <PmRow label="PM2.5" value={pm25} dot={pm25dot(pm25)} />}
      {pm10 !== null && <PmRow label="PM10" value={pm10} dot={pm10dot(pm10)} />}
    </div>
  );
}

function DominantChip({ name }: Readonly<{ name: string | null | undefined }>) {
  if (!name) return null;
  return (
    <Chip tone="slate" className="ml-auto">
      {name}
    </Chip>
  );
}

interface PollenDef {
  icon: LucideIcon;
  name: string;
  value: number | null;
}

const POLLEN_DEFS: {
  icon: LucideIcon;
  es: string;
  en: string;
  key: keyof AirQualityData;
}[] = [
  { icon: Sprout, es: 'Gramín.', en: 'Grass', key: 'grassPollen' },
  { icon: TreeDeciduous, es: 'Abedul', en: 'Birch', key: 'birchPollen' },
  { icon: Flower2, es: 'Aliso', en: 'Alder', key: 'alderPollen' },
  { icon: Wheat, es: 'Artemisa', en: 'Mugwort', key: 'mugwortPollen' },
  { icon: Leaf, es: 'Olivo', en: 'Olive', key: 'olivePollen' },
  { icon: Flower, es: 'Ambrosía', en: 'Ragweed', key: 'ragweedPollen' },
];

function buildPollens(aq: AirQualityData, isEn: boolean): PollenDef[] {
  return POLLEN_DEFS.map((d) => ({
    icon: d.icon,
    name: isEn ? d.en : d.es,
    value: aq[d.key] as number | null,
  }));
}

function PollenChips({
  pollens,
  language,
}: Readonly<{ pollens: PollenDef[]; language: 'es' | 'en' }>) {
  const shown = pollens.filter((p) => p.value !== null && p.value > 0);
  if (shown.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-1.5">
      {shown.map((p) => {
        const level = getPollenLevel(p.value ?? 0, language);
        if (!level) return null;
        return (
          <Chip key={p.name} colorClass={level.bgClass}>
            <p.icon size={10} aria-hidden="true" />
            {p.name}
          </Chip>
        );
      })}
    </div>
  );
}

function AqiScale({ aqi, isEn }: Readonly<{ aqi: number; isEn: boolean }>) {
  return (
    <div className="flex flex-col gap-1">
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-400 via-yellow-400 via-orange-400 to-purple-600 opacity-80" />
        <div
          className="absolute top-0 h-full w-1 rounded-full border border-white bg-slate-900 shadow-sm transition-all duration-1000 ease-out"
          style={{ left: `calc(${Math.max(0, Math.min(100, aqi))}% - 2px)` }}
        />
      </div>
      <div className="flex justify-between text-xs font-bold text-slate-400">
        <span>{isEn ? 'Good' : 'Bueno'}</span>
        <span>Ext.</span>
      </div>
    </div>
  );
}

/** "Calidad del Aire" card (AQI, dominant pollutant, PM, pollen) + its detail dialog. */
export function AirQualityCard({ aq, timezone }: Props) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [detailOpen, setDetailOpen] = useState(false);
  const aqiInfo = getAqiInfo(aq.currentAqi, language);

  const pollens = buildPollens(aq, isEn);

  return (
    <>
      <Card tint="emerald">
        <CardHeader
          icon={Wind}
          tint="emerald"
          title={isEn ? 'Air Quality' : 'Calidad del Aire'}
        />

        {/* Wraps: in the half-width card the dominant-pollutant chip doesn't fit next to the badge */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Value value={Math.round(aq.currentAqi)} unit="AQI" />
          <Chip colorClass={aqiInfo.bgClass}>{aqiInfo.label}</Chip>
          <DominantChip name={aq.dominantPollutant} />
        </div>

        <AqiScale aqi={aq.currentAqi} isEn={isEn} />

        <PmRows pm25={aq.currentPm25} pm10={aq.currentPm10} />

        <PollenChips pollens={pollens} language={language} />

        <button
          type="button"
          onClick={() => setDetailOpen(true)}
          className="mt-auto text-right text-xs font-bold text-emerald-700 transition-colors hover:text-emerald-900"
        >
          {isEn ? 'View detail →' : 'Ver detalle →'}
        </button>
      </Card>

      {detailOpen && (
        <Suspense fallback={null}>
          <AirQualityDetail aq={aq} timezone={timezone} onClose={() => setDetailOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
