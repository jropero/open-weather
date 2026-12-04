import { Globe } from 'lucide-react';
import { useMemo } from 'react';
import {
  COMPARE_LOCATIONS,
  useCityComparison,
  type CityComparisonData,
} from '../hooks/useCityComparison';
import { useLanguage } from '../hooks/useLanguage';
import { useLocationContext } from '../hooks/useLocationContext';
import type { Location } from '../types/weather';
import { getTranslatedName } from '../utils/locationNames';
import { buildSunComparison } from '../utils/sunCompare';
import { buildTempComparison } from '../utils/tempCompare';
import { SunComparison } from './SunComparison';
import { TempComparison } from './TempComparison';
import { Card } from './ui/Card';
import { CardHeader } from './ui/CardHeader';

// Comparison panel: "Sun now" + "Feels like now" for all predefined cities and saved locations. Rows switch location.

interface Props {
  currentLocation: Location;
}

function Skeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-5 animate-pulse rounded-lg bg-slate-200/70" />
      ))}
    </div>
  );
}

function sunRows(data: CityComparisonData[]) {
  return data.flatMap(({ location, weather: w }) => {
    if (!w) return [];
    return [
      {
        id: location.id,
        direct: w.directRadiation,
        diffuse: w.diffuseRadiation,
        isDay: w.isDay,
        sunHours: w.sunHours,
      },
    ];
  });
}

function tempRows(data: CityComparisonData[]) {
  return data.flatMap((d) =>
    d.weather
      ? [
          {
            id: d.location.id,
            temperature: d.weather.temperature,
            humidity: d.weather.humidity,
            windSpeed: d.weather.windSpeed,
            apparent: d.weather.apparent,
          },
        ]
      : [],
  );
}

export function OtherLocations({ currentLocation }: Readonly<Props>) {
  const { language, t } = useLanguage();
  const { setCurrentLocation, customLocations } = useLocationContext();
  // Predefined cities + the user's saved locations (a saved duplicate id is skipped)
  const locations = useMemo(
    () => [
      ...COMPARE_LOCATIONS,
      ...customLocations.filter((c) => !COMPARE_LOCATIONS.some((l) => l.id === c.id)),
    ],
    [customLocations],
  );
  const { data, loading } = useCityComparison(locations);

  const select = (id: string) => {
    const loc = locations.find((l) => l.id === id);
    if (loc) setCurrentLocation(loc);
  };
  const saved = useMemo(() => new Set(customLocations.map((c) => c.id)), [customLocations]);
  const names = Object.fromEntries(
    locations.map((l) => [l.id, getTranslatedName(l, language)]),
  );
  const sun = buildSunComparison(sunRows(data), currentLocation.id);
  const temp = buildTempComparison(tempRows(data), currentLocation.id);

  let body;
  if (loading) body = <Skeleton />;
  else if (!sun && !temp) body = <p className="text-sm text-slate-500">{t('cmp.error')}</p>;
  else
    body = (
      <>
        {sun && (
          <SunComparison comparison={sun} names={names} saved={saved} onSelect={select} />
        )}
        {temp && (
          <TempComparison comparison={temp} names={names} saved={saved} onSelect={select} />
        )}
      </>
    );

  return (
    <Card tint="indigo">
      <CardHeader
        icon={Globe}
        tint="indigo"
        title={t('cmp.title')}
        subtitle={t('cmp.subtitle')}
      />
      {body}
    </Card>
  );
}
