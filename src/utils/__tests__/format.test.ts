import { describe, expect, it } from 'vite-plus/test';
import { formatDecimal } from '../format';

describe('formatDecimal', () => {
  it('uses a comma in Spanish and a dot in English', () => {
    expect(formatDecimal(3.34, 'es')).toBe('3,3');
    expect(formatDecimal(3.34, 'en')).toBe('3.3');
  });
  it('honours the digits argument and defaults to 1', () => {
    expect(formatDecimal(1.005, 'es', 2)).toBe('1,00');
    expect(formatDecimal(7, 'en', 0)).toBe('7');
    expect(formatDecimal(7, 'en')).toBe('7.0');
  });
  it('keeps the sign of negative numbers', () => {
    expect(formatDecimal(-1.74, 'es')).toBe('-1,7');
  });
});
