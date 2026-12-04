import type { DayInfo, KeyPoint, PointKind } from '../../utils/fifteenDay';
import { formatDecimal, type FormatLang } from '../../utils/format';

type T = (key: string) => string;

const fill = (s: string, params: Record<string, string>) =>
  Object.entries(params).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, v), s);

/** "sáb 12" for a local YYYY-MM-DD. */
export function dayLabel(date: string, lang: FormatLang): string {
  return new Date(`${date}T12:00:00Z`)
    .toLocaleDateString(lang === 'en' ? 'en-GB' : 'es-ES', {
      weekday: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })
    .replace(',', '');
}

/** "L" / "M" … narrow weekday for the strip. */
export function weekdayLetter(date: string, lang: FormatLang): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-GB' : 'es-ES', {
    weekday: 'narrow',
    timeZone: 'UTC',
  });
}

function dates(p: KeyPoint, days: DayInfo[], lang: FormatLang): string {
  const a = dayLabel(days[p.start].date, lang);
  return p.end > p.start ? `${a} – ${dayLabel(days[p.end].date, lang)}` : a;
}

const int = (n: number) => String(Math.round(n));

/** One plain sentence for a key point (all words via t()). */
export function pointText(p: KeyPoint, days: DayInfo[], t: T, lang: FormatLang): string {
  const range = dates(p, days, lang);
  const one = dayLabel(days[p.peak].date, lang);
  const dec = (n: number) => formatDecimal(n, lang, n < 10 ? 1 : 0).replace(/[.,]0$/, '');
  const text: Record<PointKind, () => string> = {
    sun: () =>
      fill(t('fifteen.pt.sun'), {
        dates: range,
        h:
          Math.round(p.value) === Math.round(p.value2 ?? p.value)
            ? int(p.value)
            : `${int(p.value)}–${int(p.value2 ?? p.value)}`,
      }),
    sunavg: () =>
      fill(t('fifteen.pt.sunavg'), {
        h: dec(p.value),
        date: one,
        b: dec(p.value2 ?? p.value),
      }),
    grey: () => fill(t('fifteen.pt.grey'), { dates: range }),
    frost: () =>
      fill(t(p.value > 1 ? 'fifteen.pt.frost' : 'fifteen.pt.frost.one'), {
        n: int(p.value),
        t: int(p.value2 ?? 0).replace('-', '−'),
        date: one,
      }),
    cold: () => fill(t('fifteen.pt.cold'), { dates: range, d: int(p.value) }),
    warm: () => fill(t('fifteen.pt.warm'), { dates: range, d: int(p.value) }),
    snow: () => fill(t('fifteen.pt.snow'), { dates: range, cm: dec(Math.max(p.value, 0.5)) }),
    rain: () => fill(t('fifteen.pt.rain'), { date: one, mm: int(p.value) }),
    wet: () => fill(t('fifteen.pt.wet'), { dates: range }),
    dry: () =>
      p.fromToday
        ? fill(t('fifteen.pt.dry.until'), { date: dayLabel(days[p.end].date, lang) })
        : fill(t('fifteen.pt.dry'), { dates: range }),
    wind: () =>
      fill(t('fifteen.pt.wind'), {
        level: t(`fifteen.wind.${p.level ?? 'strong'}`),
        date: one,
        kmh: int(p.value),
      }),
  };
  return text[p.kind]();
}

/** "Lunes 7 dic" (full weekday, capitalised). */
export function fullDayLabel(date: string, lang: FormatLang): string {
  const s = new Date(`${date}T12:00:00Z`).toLocaleDateString(
    lang === 'en' ? 'en-GB' : 'es-ES',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    },
  );
  return s.charAt(0).toUpperCase() + s.slice(1).replace(',', '');
}
