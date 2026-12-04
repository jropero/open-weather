export type FormatLang = 'es' | 'en';

/** Fixed-digit number with the decimal separator of the UI language (es `,` / en `.`). */
export function formatDecimal(n: number, lang: FormatLang, digits = 1): string {
  const s = n.toFixed(digits);
  return lang === 'es' ? s.replace('.', ',') : s;
}
