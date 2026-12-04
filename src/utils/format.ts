export type FormatLang = 'es' | 'en';

/** Fixed-digit number with the decimal separator of the UI language (es `,` / en `.`). */
export function formatDecimal(n: number, lang: FormatLang, digits = 1): string {
  const s = n.toFixed(digits);
  return lang === 'es' ? s.replace('.', ',') : s;
}

/** Swaps the decimal point of an already formatted number string for the UI language (es `,`). */
export function localizeDecimal(text: string, lang: FormatLang): string {
  return lang === 'es' ? text.replace(/(\d)\.(\d)/g, '$1,$2') : text;
}
