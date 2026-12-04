import { useRef, useEffect } from 'react';
import { Flower, Flower2, Leaf, Sprout, TreeDeciduous, Wheat, Wind } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ResponsiveContainer } from 'recharts';
import type { AirQualityData } from '../types/weather';
import { useLanguage } from '../hooks/useLanguage';
import { formatDecimal } from '../utils/format';
import { DialogHeader } from './ui/DialogHeader';
import { getAqiInfo, getPollenLevel } from '../utils/weatherCodes';

interface Props {
  aq: AirQualityData;
  timezone: string | null;
  onClose: () => void;
}

function aqiBarColor(aqi: number): string {
  if (aqi <= 20) return '#10b981';
  if (aqi <= 40) return '#facc15';
  if (aqi <= 60) return '#f97316';
  if (aqi <= 80) return '#ef4444';
  if (aqi <= 100) return '#9333ea';
  return '#9f1239';
}

// eslint-disable-next-line sonarjs/cognitive-complexity
export function AirQualityDetail({ aq, timezone, onClose }: Props) {
  const { language, t } = useLanguage();
  const isEn = language === 'en';
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    el.showModal();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const tz = timezone ?? 'UTC';
  const chartData = aq.hourlyTime.map((t, idx) => {
    const date = new Date(t + 'Z');
    const label = date.toLocaleTimeString(isEn ? 'en-GB' : 'es-ES', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return { label, aqi: aq.hourlyAqi[idx] ?? 0 };
  });

  const pollutants = [
    {
      name: 'PM2.5',
      value: aq.aqiPm25,
      raw: aq.currentPm25,
      unit: 'μg/m³',
      health: isEn
        ? 'fine particles · penetrate deep into lungs'
        : 'partículas finas · penetran en los pulmones',
    },
    {
      name: 'PM10',
      value: aq.aqiPm10,
      raw: aq.currentPm10,
      unit: 'μg/m³',
      health: isEn
        ? 'coarse particles · irritate nose, throat & lungs'
        : 'partículas gruesas · irritan nariz, garganta y pulmones',
    },
    {
      name: 'NO₂',
      value: aq.aqiNo2,
      raw: null,
      unit: null,
      health: isEn
        ? 'nitrogen dioxide · irritates airways, worsens asthma'
        : 'dióxido de nitrógeno · irrita bronquios, agrava el asma',
    },
    {
      name: 'O₃',
      value: aq.aqiO3,
      raw: null,
      unit: null,
      health: isEn
        ? 'ground-level ozone · damages lung tissue on exposure'
        : 'ozono troposférico · daña tejido pulmonar en exposición prolongada',
    },
    {
      name: 'SO₂',
      value: aq.aqiSo2,
      raw: null,
      unit: null,
      health: isEn
        ? 'sulphur dioxide · aggravates respiratory conditions'
        : 'dióxido de azufre · agrava afecciones respiratorias',
    },
  ].filter((p) => p.value !== null);

  const pollens = [
    { Icon: Sprout, name: isEn ? 'Grass' : 'Gramíneas', value: aq.grassPollen },
    { Icon: TreeDeciduous, name: isEn ? 'Birch' : 'Abedul', value: aq.birchPollen },
    { Icon: Flower2, name: isEn ? 'Alder' : 'Aliso', value: aq.alderPollen },
    { Icon: Wheat, name: isEn ? 'Mugwort' : 'Artemisa', value: aq.mugwortPollen },
    { Icon: Leaf, name: isEn ? 'Olive' : 'Olivo', value: aq.olivePollen },
    { Icon: Flower, name: isEn ? 'Ragweed' : 'Ambrosía', value: aq.ragweedPollen },
  ].filter((p) => p.value !== null && p.value > 0);

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <dialog
      ref={dialogRef}
      className="m-0 mt-auto w-full max-w-lg mx-auto rounded-t-3xl bg-white text-left text-slate-800 shadow-2xl p-0 backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      style={{ border: 'none' }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <DialogHeader
        icon={Wind}
        tint="emerald"
        title={isEn ? 'Air Quality Detail' : 'Detalle — Calidad del Aire'}
        subtitle="CAMS · Open-Meteo"
        onClose={onClose}
        closeLabel={t('summary.close')}
      />

      <div className="px-4 py-3 flex flex-col gap-5 overflow-y-auto max-h-[80vh]">
        {chartData.length > 0 && (
          <section>
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
              {isEn ? '24h AQI trend' : 'Tendencia AQI 24h'}
            </h3>
            <ResponsiveContainer width="100%" height={100}>
              <BarChart
                data={chartData}
                barSize={10}
                margin={{ top: 2, right: 0, bottom: 0, left: -24 }}
              >
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 9, fill: '#64748b' }}
                  interval={3}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis hide domain={[0, 'auto']} />
                <Tooltip
                  contentStyle={{
                    fontSize: 11,
                    borderRadius: 8,
                    border: 'none',
                    boxShadow: '0 2px 8px rgba(0,0,0,.12)',
                  }}
                  formatter={(v) => {
                    const num = typeof v === 'number' ? v : Number(v ?? 0);
                    const { label } = getAqiInfo(num, language);
                    return [`AQI ${num} — ${label}`, ''];
                  }}
                  labelFormatter={(l) => l}
                />
                <Bar dataKey="aqi" radius={[2, 2, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={aqiBarColor(entry.aqi)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </section>
        )}

        {pollutants.length > 0 && (
          <section>
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
              {isEn ? 'Pollutants' : 'Contaminantes'}
            </h3>
            <div className="flex flex-col gap-1.5">
              {pollutants.map((p) => {
                const pct = Math.min(100, (p.value! / 100) * 100);
                const color = aqiBarColor(p.value!);
                const levelInfo = getAqiInfo(p.value!, language);
                return (
                  <div key={p.name} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-xs text-slate-600 font-medium">
                      <span className="flex flex-col gap-0">
                        <span>{p.name}</span>
                        <span className="text-[10px] text-slate-500 font-normal leading-tight">
                          {p.health}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-xs font-bold ${levelInfo.bgClass}`}
                        >
                          {levelInfo.label}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-slate-500 font-normal tabular-nums">
                          {p.value}
                          {p.raw !== null && p.unit
                            ? ` · ${formatDecimal(p.raw!, language)} ${p.unit}`
                            : ''}
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, background: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {pollens.length > 0 && (
          <section>
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2">
              {isEn ? 'Pollen' : 'Polen'}
            </h3>
            <div className="flex flex-col gap-1">
              {pollens.map((p) => {
                const level = getPollenLevel(p.value!, language);
                if (!level) return null;
                return (
                  <div key={p.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"
                        aria-hidden="true"
                      >
                        <p.Icon size={12} />
                      </span>
                      {p.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 tabular-nums">
                        {Math.round(p.value!)} gr/m³
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-xs ${level.bgClass}`}
                      >
                        {level.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <p className="text-xs text-slate-500 text-center pb-1">
          {isEn
            ? 'CAMS European Air Quality · Open-Meteo'
            : 'CAMS Calidad del Aire Europea · Open-Meteo'}
        </p>
      </div>
    </dialog>
  );
}
