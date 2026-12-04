import type { Language } from '../hooks/useLanguage';
import type { Location } from '../types/weather';

const NAMES: Record<string, { es: string; en: string }> = {
  gps: { es: 'Actual (GPS)', en: 'Current (GPS)' },
  basel: { es: 'Basilea', en: 'Basel' },
  reykjavik: { es: 'Reikiavik', en: 'Reykjavik' },
  taipei: { es: 'Taipéi', en: 'Taipei' },
};

export function getTranslatedName(loc: Location, lang: Language): string {
  return NAMES[loc.id]?.[lang] ?? loc.name;
}
