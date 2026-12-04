import React, { useEffect, useState } from 'react';
import { useLocationContext } from '../hooks/useLocationContext';
import { PREDEFINED_LOCATIONS } from '../constants/locations';
import type { Location } from '../types/weather';
import {
  calculateWormholeWindSpeed,
  generateWormholeExplanation,
} from '../utils/otherLocations';
//import type { LocationData } from '../utils/otherLocations';
import { useLanguage, type Language } from '../hooks/useLanguage';
import {
  AlertTriangle,
  CalendarRange,
  Check,
  CloudSun,
  Droplets,
  Gauge,
  Globe,
  Thermometer,
  TreePalm,
} from 'lucide-react';
import {
  getWeatherInfo,
  getThomsDiscomfortIndex,
  getWindChillIndex,
} from '../utils/weatherCodes';
import { useSeasonalTrends, type SeasonalTrend } from '../hooks/useSeasonalTrends';
import { classifyAnomaly, getAnomalyClass, getSeasonName } from '../utils/seasonal';
import { LocationLux } from './LocationLux';
import { SunComparison } from './SunComparison';
import { buildSunComparison, SUN_COMPARE_IDS } from '../utils/sunCompare';
import { SeasonalAttribution } from './SeasonalAttribution';
import { formatDecimal } from '../utils/format';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';
import { PILL_BUTTON } from './ui/tints';

// All 12 predefined cities — the trend cache covers the active one too, so switching location needs no request
const TREND_LOCATIONS = PREDEFINED_LOCATIONS.filter((loc) => loc.id !== 'gps');

const CONFIDENCE_DOTS = { high: '●●●', medium: '●●○', low: '●○○' } as const;

interface OtherLocationsProps {
  currentLocation: Location;
  currentWeatherData: {
    temperature: number;
    surfacePressure: number;
    elevation: number;
  };
}

interface OtherLocationData {
  location: Location;
  weather: {
    temperature: number;
    surfacePressure: number;
    elevation: number;
    humidity: number;
    weatherCode: number;
    windSpeed: number;
    directRadiation?: number | null;
    diffuseRadiation?: number | null;
    isDay?: boolean | null;
    sunHours?: number | null;
  } | null;
  error?: boolean;
}

// eslint-disable-next-line sonarjs/cognitive-complexity
const getTranslatedName = (loc: Location, lang: Language) => {
  if (loc.id === 'gps') return lang === 'en' ? 'Current (GPS)' : 'Actual (GPS)';
  if (loc.id === 'basel') return lang === 'en' ? 'Basel' : 'Basilea';
  if (loc.id === 'reykjavik') return lang === 'en' ? 'Reykjavik' : 'Reikiavik';
  if (loc.id === 'taipei') return lang === 'en' ? 'Taipei' : 'Taipéi';
  return loc.name;
};

// eslint-disable-next-line sonarjs/cognitive-complexity
const getPressureLevelLabel = (pressure: number, lang: Language) => {
  const isEn = lang === 'en';
  if (pressure > 1022) return isEn ? 'high' : 'alta';
  if (pressure < 1000) return isEn ? 'low' : 'baja';
  return isEn ? 'medium' : 'media';
};

// eslint-disable-next-line sonarjs/cognitive-complexity
export function OtherLocations({ currentLocation }: OtherLocationsProps) {
  const [otherLocationsData, setOtherLocationsData] = useState<OtherLocationData[]>([]);
  const [allData, setAllData] = useState<OtherLocationData[]>([]);
  const [loading, setLoading] = useState(true);
  const { language, t } = useLanguage();
  const { setCurrentLocation } = useLocationContext();
  const { trends, load: loadTrends } = useSeasonalTrends(TREND_LOCATIONS);

  // Keep references to wormhole helper functions to prevent compilation/lint errors while commented out
  if (false as boolean) {
    console.log(calculateWormholeWindSpeed, generateWormholeExplanation);
  }

  useEffect(() => {
    // Aborted when the active location changes again before the 13 requests finish
    const controller = new AbortController();
    const isMounted = () => !controller.signal.aborted;
    const CACHE_KEY = 'other_locations_cache_v3';
    const CACHE_TTL = 60 * 60 * 1000; // 1 hour

    // eslint-disable-next-line sonarjs/cognitive-complexity
    const fetchOtherLocations = async () => {
      setLoading(true);

      // Try cache first (all locations, filter by current after)
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const { timestamp, data } = JSON.parse(raw);
          if (Date.now() - timestamp < CACHE_TTL) {
            const filtered = (data as OtherLocationData[]).filter(
              (d) => d.location.id !== currentLocation.id,
            );
            if (isMounted()) {
              setAllData(data as OtherLocationData[]);
              setOtherLocationsData(filtered);
              setLoading(false);
            }
            return;
          }
        }
      } catch {
        /* corrupt cache — fall through to fetch */
      }

      const allLocs = PREDEFINED_LOCATIONS.filter((loc) => loc.id !== 'gps');
      const promises = allLocs.map(async (loc) => {
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,pressure_msl,wind_speed_10m,direct_radiation,diffuse_radiation,is_day&daily=sunshine_duration&forecast_days=1&timezone=auto`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) throw new Error('Failed to fetch');
          const data = await res.json();
          return {
            location: loc,
            weather: {
              temperature: data.current.temperature_2m,
              surfacePressure: data.current.pressure_msl,
              elevation: data.elevation,
              humidity: data.current.relative_humidity_2m,
              weatherCode: data.current.weather_code,
              windSpeed: data.current.wind_speed_10m ?? 0,
              directRadiation: data.current.direct_radiation ?? null,
              diffuseRadiation: data.current.diffuse_radiation ?? null,
              isDay: data.current.is_day == null ? null : data.current.is_day === 1,
              sunHours:
                data.daily?.sunshine_duration?.[0] == null
                  ? null
                  : data.daily.sunshine_duration[0] / 3600,
            },
          };
        } catch {
          return { location: loc, weather: null, error: true };
        }
      });

      const all = (await Promise.all(promises)).sort(
        (a, b) => (a.weather?.temperature ?? Infinity) - (b.weather?.temperature ?? Infinity),
      );
      // Aborted requests show up as `error` rows — never render or cache them
      if (!isMounted()) return;
      // Cache only complete results, so one failed city isn't stuck as an error for an hour
      if (all.every((d) => d.weather)) {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), data: all }));
        } catch {
          /* storage full */
        }
      }

      const filtered = all.filter((d) => d.location.id !== currentLocation.id);
      setAllData(all);
      setOtherLocationsData(filtered);
      setLoading(false);
    };

    void fetchOtherLocations();
    return () => controller.abort();
  }, [currentLocation.id]);

  if (loading) {
    return (
      <Card tint="indigo">
        <CardHeader
          icon={Globe}
          tint="indigo"
          title={language === 'en' ? 'Other Locations' : 'Otras Ubicaciones'}
        />
        <p className="text-sm text-slate-500">
          {language === 'en'
            ? 'Fetching current weather data...'
            : 'Obteniendo datos del clima...'}
        </p>
      </Card>
    );
  }

  // ==========================================
  // ORIGINAL WORMHOLE WIND SPEED RENDERING (COMMENTED OUT TO BE RETAINED)
  // ==========================================
  /*
  const locA: LocationData = {
    name: currentLocation.name,
    P_msl: currentWeatherData.surfacePressure,
    T_c: currentWeatherData.temperature,
    z: currentWeatherData.elevation,
  };

  if (loading) {
    return (
      <section className="bg-white/95 backdrop-blur-md rounded-3xl p-4 sm:p-5 shadow-lg text-slate-800 mt-6">
        <h3 className="text-sm uppercase tracking-wider mb-2 opacity-70 font-semibold">
          <Wind className="inline-block mr-2" size={16} />
          {language === 'en' ? 'Wormhole Wind Speeds' : 'Velocidades de Viento de Agujero de Gusano'}
        </h3>
        <p className="text-sm text-slate-500">{language === 'en' ? 'Calculating inter-spatial wind streams...' : 'Calculando corrientes de viento interespaciales...'}</p>
      </section>
    );
  }

  return (
    <section className="bg-white/95 backdrop-blur-md rounded-3xl p-4 sm:p-5 shadow-lg text-slate-800 mt-6">
      <h3 className="text-sm uppercase tracking-wider mb-4 opacity-70 font-semibold flex items-center">
        <Wind className="inline-block mr-2 text-indigo-500" size={18} />
        {language === 'en' ? 'Wormhole Wind Speeds' : 'Velocidades de Viento de Agujero de Gusano'}
      </h3>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {otherLocationsData.map(({ location, weather, error }) => {
          if (error || !weather) return null;

          const locB: LocationData = {
            name: location.name,
            P_msl: weather.surfacePressure,
            T_c: weather.temperature,
            z: weather.elevation,
          };

          const result = calculateWormholeWindSpeed(locA, locB, 'km/h', language);
          const explanation = generateWormholeExplanation(result.windSpeed, locA, locB, language);

          return (
            <div key={location.id} className="bg-slate-50 border border-slate-100 rounded-2xl p-3 flex flex-col shadow-sm">
              <span className="font-bold text-slate-700 text-sm mb-1">{location.name}</span>
              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-2xl font-black text-indigo-600">{Math.round(result.windSpeed)}</span>
                <span className="text-xs font-bold text-slate-400">km/h</span>
              </div>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold" title={result.flowDirection}>
                {result.flowDirection}
              </p>
              <p className="text-[11px] text-slate-600 mt-2 leading-tight italic">
                {explanation}
              </p>
              {result.isChokedFlow && (
                <span className="mt-1 text-[10px] font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full inline-block self-start">
                  {language === 'en' ? 'CHOKED FLOW (MACH 1)' : 'FLUJO AHOGADO (MACH 1)'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
  */

  // ==========================================
  // SEASONAL TREND (on demand, same data model as LongRangeOutlook)
  // ==========================================
  const trendStates = TREND_LOCATIONS.map((loc) => trends[loc.id]?.status);
  const trendsLoading = trendStates.includes('loading');
  const trendErrors = trendStates.filter((s) => s === 'error').length;
  const trendsIdle = trendStates.filter((s) => s === undefined).length;
  const locale = language === 'en' ? 'en-GB' : 'es-ES';

  const renderTrend = (trend: SeasonalTrend | undefined) => {
    if (!trend) return null;
    if (trend.status === 'loading') {
      return (
        <div
          className="h-5 w-48 max-w-full rounded-full bg-slate-200 animate-pulse"
          aria-label={t('seasonal.compact.loading')}
        />
      );
    }
    if (trend.status === 'error') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800">
          <AlertTriangle size={11} aria-hidden="true" />
          {t('seasonal.compact.error')}
        </span>
      );
    }
    const { season: period, zone } = trend;
    const season = period.season!;
    const name = getSeasonName(season.key, zone);
    const fmtMonth = (d: string) =>
      new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, {
        month: 'short',
        timeZone: 'UTC',
      });
    const seasonLabel = name
      ? t(`seasonal.season.${name}`)
      : `${fmtMonth(period.start)}–${fmtMonth(period.end)}`;
    const partial = season.months.length < season.monthsExpected;
    const chips = (['temperature', 'precipitation'] as const).map((variable) => {
      const d = classifyAnomaly(variable, period.values[variable], period.days);
      if (!d) return null;
      const anomalyDirection = d.level > 0 ? 'above' : 'below';
      const word =
        d.level === 0
          ? t('seasonal.word.normal')
          : t(`seasonal.word.${variable}.${anomalyDirection}`);
      return (
        <span
          key={variable}
          className={`px-2 py-0.5 rounded-full font-bold leading-tight ${getAnomalyClass(variable, d.level, 'light')}`}
        >
          {variable === 'temperature' ? (
            <Thermometer size={10} className="mr-0.5 inline" aria-hidden="true" />
          ) : (
            <Droplets size={10} className="mr-0.5 inline" aria-hidden="true" />
          )}
          <span className="sr-only">{t(`seasonal.var.${variable}`)}: </span>
          {language === 'es' ? d.value.replace('.', ',') : d.value}
          {d.unit} {word}
        </span>
      );
    });
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="font-bold text-slate-700 capitalize">{seasonLabel}</span>
        <span
          className="text-slate-600"
          title={`${t('seasonal.confidence')}: ${t('seasonal.confidence.' + period.confidence)}`}
        >
          <span aria-hidden="true">{CONFIDENCE_DOTS[period.confidence]}</span>
          <span className="sr-only">
            {t('seasonal.confidence')}: {t(`seasonal.confidence.${period.confidence}`)}
          </span>
        </span>
        {partial && (
          <span
            className="inline-flex items-center gap-0.5 font-bold text-amber-800"
            title={t('seasonal.coverage_partial')}
          >
            <AlertTriangle size={10} aria-hidden="true" />
            {t('seasonal.coverage')
              .replace('{n}', String(season.months.length))
              .replace('{m}', String(season.monthsExpected))}
          </span>
        )}
        {chips}
      </div>
    );
  };

  // ==========================================
  // NEW COMPACT OTHER LOCATIONS WEATHER VIEW
  // ==========================================
  const trendButtonLabel = trendsIdle === 0 ? t('seasonal.retry') : t('seasonal.compact.load');
  let trendControl: React.ReactNode;
  if (trendsLoading) {
    trendControl = (
      <output className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-700">
        <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-indigo-600" />
        {t('seasonal.compact.loading')}
      </output>
    );
  } else if (trendsIdle > 0 || trendErrors > 0) {
    trendControl = (
      <button
        type="button"
        onClick={loadTrends}
        className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${PILL_BUTTON.indigo}`}
      >
        {trendButtonLabel}
      </button>
    );
  } else {
    trendControl = (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
        <Check size={11} aria-hidden="true" className="text-emerald-600" />
        {t('seasonal.compact.cached')}
      </span>
    );
  }

  const sunRows = SUN_COMPARE_IDS.map((id) =>
    allData.find((d) => d.location.id === id),
  ).flatMap((d) =>
    d?.weather
      ? [
          {
            id: d.location.id,
            direct: d.weather.directRadiation,
            diffuse: d.weather.diffuseRadiation,
            isDay: d.weather.isDay,
            sunHours: d.weather.sunHours,
          },
        ]
      : [],
  );
  const sunComparison = buildSunComparison(sunRows, currentLocation.id);
  const sunNames = Object.fromEntries(
    PREDEFINED_LOCATIONS.map((l) => [l.id, getTranslatedName(l, language)]),
  );

  /* eslint-disable sonarjs/cognitive-complexity */
  return (
    <Card tint="indigo">
      <CardHeader
        icon={Globe}
        tint="indigo"
        title={
          language === 'en' ? 'Weather in Other Locations' : 'El Clima en Otras Ubicaciones'
        }
      />

      {sunComparison && <SunComparison comparison={sunComparison} names={sunNames} />}

      {/* Seasonal trend control — no request until the user clicks */}
      <div className="flex flex-col gap-1.5 rounded-xl border border-slate-100 bg-white/70 p-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <CalendarRange size={14} className="shrink-0 text-indigo-500" />
              {t('seasonal.compact.title')}
            </span>
            <span className="block text-[10px] font-medium text-slate-500">
              {t('seasonal.compact.hint')}
            </span>
          </div>
          {trendControl}
        </div>
        <SeasonalAttribution variant="compact" />
      </div>

      <div className="flex flex-col gap-2">
        {otherLocationsData.map(({ location, weather, error }) => {
          if (error || !weather) return null;

          const translatedName = getTranslatedName(location, language);
          const {
            icon: WeatherIcon,
            label: weatherLabel,
            colorDark: weatherColor,
          } = getWeatherInfo(weather.weatherCode, language);
          const thom = getThomsDiscomfortIndex(weather.temperature, weather.humidity, language);
          const isCold = weather.temperature < 10;
          const windChill = getWindChillIndex(weather.temperature, weather.windSpeed, language);
          let activePenguins: number;
          if (windChill.value > 0) activePenguins = 1;
          else if (windChill.value > -10) activePenguins = 2;
          else if (windChill.value > -25) activePenguins = 3;
          else activePenguins = 4;

          const activeGambas = Math.min(4, Math.floor(Math.max(0, thom.value - 15) / 3));
          let thermalWidget: React.ReactNode;
          if (isCold) {
            thermalWidget = (
              <div
                className="flex items-center gap-0.5"
                title={language === 'en' ? 'Wind Chill Index' : 'Índice Polar'}
              >
                <span className="mr-1 text-sm font-bold tabular-nums text-slate-600">
                  {formatDecimal(windChill.value, language)}°
                </span>
                {Array.from({ length: 4 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`text-xl leading-none transition-all duration-300 ${idx < activePenguins ? 'opacity-100 scale-100' : 'opacity-20 scale-90'}`}
                  >
                    🐧
                  </span>
                ))}
              </div>
            );
          } else if (activeGambas === 0) {
            const ComfortIcon = weather.temperature >= 20 ? TreePalm : CloudSun;
            thermalWidget = (
              <div
                className="flex items-center gap-1"
                title={language === 'en' ? 'Comfortable weather' : 'Clima agradable'}
              >
                <ComfortIcon size={18} className="text-amber-500" aria-hidden="true" />
                <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                  {formatDecimal(thom.value, language)}
                </span>
              </div>
            );
          } else {
            const thomTitle =
              language === 'en' ? "Thom's Discomfort Index" : 'Índice de Incomodidad de Thom';
            thermalWidget = (
              <div className="flex items-center gap-0.5" title={thomTitle}>
                <span className="mr-1 text-sm font-bold tabular-nums text-slate-600">
                  {formatDecimal(thom.value, language)}
                </span>
                {Array.from({ length: 4 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`text-xl leading-none transition-all duration-300 ${idx < activeGambas ? 'opacity-100 scale-100' : 'opacity-20 scale-90'}`}
                  >
                    🦐
                  </span>
                ))}
              </div>
            );
          }

          return (
            <div
              key={location.id}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- card contains block content; button semantics/layout preserved
              role="button"
              tabIndex={0}
              className="flex cursor-pointer flex-col justify-between gap-2 rounded-xl border border-slate-100 bg-white/70 p-3 transition-colors duration-300 hover:border-indigo-100 hover:bg-white sm:flex-row sm:flex-wrap sm:items-center"
              onClick={() => setCurrentLocation(location)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setCurrentLocation(location);
              }}
            >
              {/* Line 1: Location details & Current conditions */}
              <div className="flex items-center justify-between sm:justify-start gap-4 w-full sm:w-auto">
                <div className="flex items-center gap-2">
                  <div className="bg-slate-100 rounded-lg p-1 flex items-center justify-center">
                    <WeatherIcon size={20} className={weatherColor} strokeWidth={1.5} />
                  </div>
                  <div
                    className="font-bold text-slate-700 text-sm truncate"
                    title={`${translatedName} (${Math.round(weather.elevation)}m)`}
                  >
                    {translatedName}{' '}
                    <span className="text-[10px] text-slate-500 font-normal">
                      ({Math.round(weather.elevation)}m)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm font-black tabular-nums text-slate-800">
                    {Math.round(weather.temperature)}°
                  </span>
                  <span
                    className="text-[10px] text-slate-400 font-bold uppercase tracking-wider hidden sm:inline"
                    title={weatherLabel}
                  >
                    • {weatherLabel}
                  </span>
                </div>
              </div>

              {/* Line 2 / Right Column: Pressure and Humidity metrics */}
              <div className="flex items-center gap-x-4 text-[11px] text-slate-500 border-t sm:border-t-0 border-slate-100 pt-2 sm:pt-0 flex-wrap gap-y-1">
                <div
                  className="flex items-center gap-1.5"
                  title={language === 'en' ? 'Pressure' : 'Presión'}
                >
                  <Gauge size={12} className="text-indigo-400" aria-hidden="true" />
                  <span className="font-bold tabular-nums text-slate-600">
                    {Math.round(weather.surfacePressure)}{' '}
                    <span className="text-[10px] font-bold text-slate-400">hPa</span>{' '}
                    <span className="text-[10px] font-medium text-slate-400">
                      ({getPressureLevelLabel(weather.surfacePressure, language)})
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className="flex items-center gap-1.5"
                    title={language === 'en' ? 'Humidity' : 'Humedad'}
                  >
                    <Droplets size={12} className="text-sky-400" aria-hidden="true" />
                    <span className="font-bold text-slate-600">
                      {Math.round(weather.humidity)}%
                    </span>
                  </div>
                  <LocationLux
                    direct={weather.directRadiation}
                    diffuse={weather.diffuseRadiation}
                    isDay={weather.isDay}
                  />
                  {thermalWidget}
                </div>
              </div>

              {/* Line 3: Seasonal trend (only after the user loaded it) */}
              {trends[location.id] && (
                <div className="w-full border-t border-slate-100 pt-2">
                  {renderTrend(trends[location.id])}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
  /* eslint-enable sonarjs/cognitive-complexity */
}
