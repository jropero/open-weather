import { useLanguage } from '../hooks/useLanguage';

interface SeasonalAttributionProps {
  variant: 'full' | 'compact';
  seas5Issue?: string | null;
}

const linkProps = { target: '_blank', rel: 'noopener noreferrer' } as const;

// Wording follows open-meteo.com/en/licence ("Weather data by Open-Meteo.com" + link) and the
// ECMWF Terms of Use for services created with ECMWF data (statement, source, CC BY 4.0, disclaimer, modifications).
export function SeasonalAttribution({ variant, seas5Issue }: SeasonalAttributionProps) {
  const { language, t } = useLanguage();

  if (variant === 'compact') {
    return (
      <p className="text-[10px] leading-snug text-slate-600">
        {t('seasonal.compact.source')}:{' '}
        <a
          href="https://open-meteo.com/"
          {...linkProps}
          className="font-bold underline underline-offset-2 hover:text-indigo-700"
        >
          Open-Meteo.com
        </a>
        {' · '}
        <a
          href="https://www.ecmwf.int/"
          {...linkProps}
          className="font-bold underline underline-offset-2 hover:text-indigo-700"
        >
          ECMWF
        </a>{' '}
        SEAS5
        {' · '}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          {...linkProps}
          className="underline underline-offset-2 hover:text-indigo-700"
        >
          CC BY 4.0
        </a>
      </p>
    );
  }

  const dateLocale = language === 'en' ? 'en-GB' : 'es-ES';
  const issue = seas5Issue
    ? new Date(`${seas5Issue}T00:00:00Z`).toLocaleDateString(dateLocale, {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';

  return (
    <footer className="mt-2 pt-3 border-t border-slate-200 text-[10px] leading-snug text-slate-500 flex flex-col gap-1">
      <p>
        <a
          href="https://open-meteo.com/"
          {...linkProps}
          className="font-bold text-sky-700 underline underline-offset-2 hover:text-sky-900"
        >
          {t('seasonal.attr.data')}
        </a>
        {' · '}
        {t('seasonal.attr.models').replace('{issue}', issue)}
      </p>
      <p>
        {t('seasonal.attr.ecmwf')}{' '}
        <a
          href="https://www.ecmwf.int/"
          {...linkProps}
          className="text-sky-700 underline underline-offset-2 hover:text-sky-900"
        >
          www.ecmwf.int
        </a>
        . {t('seasonal.attr.licence')}{' '}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          {...linkProps}
          className="text-sky-700 underline underline-offset-2 hover:text-sky-900"
        >
          CC BY 4.0
        </a>
        . {t('seasonal.attr.modified')} {t('seasonal.attr.disclaimer')}
      </p>
    </footer>
  );
}
