import { Gauge } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';
import { Value } from './ui/Value';

interface Props {
  pressure: number;
  humidity: number;
  description: string;
  /** Spans both grid columns when there is no air-quality card next to it. */
  fullWidth: boolean;
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

function Marker({ pct }: Readonly<{ pct: number }>) {
  return (
    <div
      className="absolute top-0 h-full w-1 rounded-full border border-white bg-slate-900 shadow-sm transition-all duration-1000 ease-out"
      style={{ left: `calc(${pct}% - 2px)` }}
    />
  );
}

/** "Presión y Humedad" card: pressure and humidity gauges + a one-line description. */
export function PressureHumidityCard({
  pressure,
  humidity,
  description,
  fullWidth,
}: Readonly<Props>) {
  const { language, t } = useLanguage();
  const isEn = language === 'en';
  const hPa = Math.round(pressure);

  return (
    <Card tint="indigo" className={fullWidth ? 'col-span-2' : ''}>
      <CardHeader icon={Gauge} tint="indigo" title={t('title.pressure_humidity')} />

      <div className="flex flex-col gap-1">
        <Value value={hPa} unit="hPa" />
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 via-emerald-400 to-orange-500 opacity-80" />
          <Marker pct={clamp(((hPa - 980) / 70) * 100)} />
        </div>
        <div className="flex justify-between text-xs font-bold text-slate-400">
          <span>980</span>
          <span>1050</span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Value value={`${Math.round(humidity)}%`} unit={isEn ? 'RH' : 'HR'} />
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="absolute inset-0 bg-gradient-to-r from-orange-400 via-emerald-400 to-blue-600 opacity-80" />
          <Marker pct={clamp(humidity)} />
        </div>
        <div className="flex justify-between text-xs font-bold text-slate-400">
          <span>{isEn ? 'Dry' : 'Seco'}</span>
          <span>{isEn ? 'Wet' : 'Húm.'}</span>
        </div>
      </div>

      <p className="text-xs font-medium leading-tight first-letter:uppercase text-slate-500">
        {description}
      </p>
    </Card>
  );
}
