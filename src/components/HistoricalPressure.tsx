import type { ReactNode } from 'react';
import { AlertTriangle, History } from 'lucide-react';
import type { HistoricalWeather } from '../types/weather';
import { getWeatherInfo } from '../utils/weatherCodes';
import { useLanguage } from '../hooks/useLanguage';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';

interface HistoricalPressureProps {
  historical: HistoricalWeather[];
  currentWeatherCode: number;
  currentTemp: number;
  currentHumidity: number;
}

export function HistoricalPressure({
  historical,
  currentWeatherCode,
  currentTemp,
  currentHumidity,
}: HistoricalPressureProps) {
  const { language, t } = useLanguage();
  const {
    icon: CurrentIcon,
    label: currentLabel,
    colorDark: currentColorDark,
  } = getWeatherInfo(currentWeatherCode, language);

  const isHistLoading = historical.length === 0;
  const hasHistError = historical.some((h) => h.error || !h.data);

  let histBody: ReactNode;
  if (isHistLoading) {
    histBody = (
      <div className="flex flex-col items-center justify-center p-6 bg-slate-50/80 rounded-xl border border-slate-100 text-center gap-2">
        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-500"></div>
        <p className="text-sm font-semibold text-slate-500">
          {language === 'en'
            ? 'Loading historical comparison...'
            : 'Cargando comparación histórica...'}
        </p>
      </div>
    );
  } else if (hasHistError) {
    histBody = (
      <div className="flex flex-col items-center justify-center p-6 bg-slate-50/80 rounded-xl border border-slate-100 text-center gap-2">
        <AlertTriangle size={22} className="text-amber-500" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-500">{t('label.info_unavailable')}</p>
      </div>
    );
  } else {
    histBody = historical.map((h) => {
      if (!h.data) return null;
      const {
        icon: HistIcon,
        label: histLabel,
        colorDark: histColorDark,
      } = getWeatherInfo(h.data.weatherCode, language);
      return (
        <div
          key={h.year}
          className="flex justify-between items-center pb-3 border-b border-slate-200/70 last:border-0 last:pb-0"
        >
          <div className="flex items-center gap-3">
            <HistIcon
              size={24}
              className={`${histColorDark} icon-glow`}
              aria-label={histLabel}
            />
            <span className="font-bold">
              {t('label.in')} {h.year}
            </span>
          </div>
          <div className="text-right flex flex-col items-end">
            <span className="text-2xl font-black tabular-nums text-slate-900">
              {Math.round(h.data.maxTemp)}°C
            </span>
            <div className="mt-1 flex gap-2 text-xs font-medium text-slate-500">
              <span>
                {t('label.humidity')}: {Math.round(h.data.humidity)}%
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1 capitalize">{histLabel}</p>
          </div>
        </div>
      );
    });
  }

  return (
    <Card tint="slate">
      <CardHeader icon={History} tint="slate" title={t('title.historical')} />

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
          <div className="flex items-center gap-3">
            <CurrentIcon
              size={24}
              className={`${currentColorDark} icon-glow`}
              aria-label={currentLabel}
            />
            <span className="font-bold">{t('label.today')}</span>
          </div>
          <div className="text-right flex flex-col items-end">
            <span className="text-2xl font-black tabular-nums text-slate-900">
              {Math.round(currentTemp)}°C
            </span>
            <div className="mt-1 flex gap-2 text-xs font-medium text-slate-500">
              <span>
                {t('label.humidity')}: {Math.round(currentHumidity)}%
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-500 mt-1 capitalize">
              {currentLabel}
            </p>
          </div>
        </div>

        {histBody}
      </div>
    </Card>
  );
}
