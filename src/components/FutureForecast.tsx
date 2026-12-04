import { Brain, CalendarDays, CloudRain, Droplets, Sun, Umbrella } from 'lucide-react';
import type { DailyWeather } from '../types/weather';
import { formatDecimal } from '../utils/format';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';
import { Chip } from './ui/Chip';
import {
  getWeatherInfo,
  getThomsDiscomfortIndex,
  getWindChillIndex,
  getPressureDeltaAlert,
  getMigraineRisk,
} from '../utils/weatherCodes';
import { useLanguage } from '../hooks/useLanguage';
import { useNow } from '../hooks/useNow';

interface FutureForecastProps {
  daily: DailyWeather[];
}

export function FutureForecast({ daily }: FutureForecastProps) {
  const { language, t } = useLanguage();
  const now = useNow();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const todayIndex = daily.findIndex((d) => {
    const dDate = new Date(d.date);
    dDate.setHours(0, 0, 0, 0);
    return dDate.getTime() === today.getTime();
  });

  const futureDays = todayIndex >= 0 ? daily.slice(todayIndex + 1, todayIndex + 4) : [];

  if (futureDays.length === 0) return null;

  const isEn = language === 'en';

  /* eslint-disable sonarjs/cognitive-complexity */
  return (
    <Card tint="sky">
      <CardHeader icon={CalendarDays} tint="sky" title={t('title.future_forecast')} />

      <div className="flex flex-col">
        {futureDays.map((day, idx) => {
          const date = new Date(day.date);
          const { icon: Icon, label, colorDark } = getWeatherInfo(day.weatherCode, language);

          const yesterday = daily[todayIndex + idx];
          const deltaP = yesterday ? Math.round(day.meanPressure - yesterday.meanPressure) : 0;
          const deltaAlert = getPressureDeltaAlert(deltaP, language);

          const meanTemp = (day.maxTemp + day.minTemp) / 2;
          const isWinter = meanTemp < 10;
          const thomIndex = isWinter
            ? getWindChillIndex(meanTemp, day.windSpeed, language)
            : getThomsDiscomfortIndex(meanTemp, day.humidity, language);
          const migraineRisk = getMigraineRisk(
            deltaP,
            day.meanPressure,
            day.humidity,
            day.precipitation,
            language,
          );

          const dayName = date.toLocaleDateString(isEn ? 'en-US' : 'es-ES', {
            weekday: 'long',
          });
          const winterLabel = isEn ? 'WCI' : 'POLAR';

          return (
            <div
              key={idx}
              className="flex gap-3 border-b border-slate-100 py-3 last:border-0 last:pb-0"
            >
              {/* Icon */}
              <div className="flex-shrink-0 pt-1">
                <Icon size={30} className={`${colorDark} drop-shadow-sm`} aria-label={label} />
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                {/* Day name + temp range */}
                <div className="flex items-baseline justify-between mb-1">
                  <span className="font-bold text-base capitalize text-slate-800">
                    {dayName}
                    {day.sunshineDuration > 0 && (
                      <span className="ml-2 inline-flex items-center normal-case gap-0.5 text-sm font-semibold tabular-nums text-amber-700">
                        <Sun size={13} aria-hidden="true" />
                        {formatDecimal(day.sunshineDuration / 3600, language)} h
                      </span>
                    )}
                    {day.precipitationHours > 0 && (
                      <span className="ml-1.5 inline-flex items-center normal-case gap-0.5 text-sm font-semibold tabular-nums text-sky-700">
                        <CloudRain size={13} aria-hidden="true" />
                        {day.precipitationHours} h
                      </span>
                    )}
                  </span>
                  <span className="text-sm font-black tabular-nums text-slate-800">
                    {Math.round(day.maxTemp)}°
                    <span className="mx-0.5 font-light text-slate-400">/</span>
                    <span className="text-slate-500">{Math.round(day.minTemp)}°</span>
                  </span>
                </div>

                {/* Weather label + secondary metrics */}
                <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-slate-600">
                  <span className="font-medium">{label}</span>
                  <span className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Droplets size={13} aria-hidden="true" className="text-sky-500" />
                    {Math.round(day.humidity)}%
                  </span>
                  {day.precipitationProbability > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Umbrella size={13} aria-hidden="true" className="text-indigo-500" />
                        {Math.round(day.precipitationProbability)}%
                      </span>
                    </>
                  )}
                  {day.precipitation > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CloudRain size={13} aria-hidden="true" className="text-sky-500" />
                        {formatDecimal(day.precipitation, language)}
                        <span className="text-xs font-bold text-slate-400">mm</span>
                      </span>
                    </>
                  )}
                </div>

                {/* Compact badges */}
                <div className="flex flex-wrap gap-1.5">
                  <Chip
                    colorClass={`${thomIndex.bgClass} ${thomIndex.bgClass.includes('text-white') ? '' : 'text-slate-900'}`}
                    className="px-2.5 py-1 leading-none"
                  >
                    {isWinter ? winterLabel : t('label.fatigue')}: {thomIndex.shortLabel}
                  </Chip>
                  <Chip colorClass={deltaAlert.bgClass} className="px-2.5 py-1 leading-none">
                    ΔP {deltaP > 0 ? '+' : ''}
                    {deltaP} hPa · {deltaAlert.label}
                  </Chip>
                  <Chip colorClass={migraineRisk.bgClass} className="px-2.5 py-1 leading-none">
                    <Brain size={11} aria-hidden="true" />
                    {migraineRisk.label} · {migraineRisk.score}/6
                  </Chip>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
  /* eslint-enable sonarjs/cognitive-complexity */
}
