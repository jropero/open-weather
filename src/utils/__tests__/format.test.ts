import { describe, expect, it } from 'vite-plus/test';
import { formatDecimal, localizeDecimal } from '../format';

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

describe('localizeDecimal', () => {
  it('only swaps decimal points between digits in Spanish', () => {
    expect(localizeDecimal('−0.6°', 'es')).toBe('−0,6°');
    expect(localizeDecimal('12.3 °C · 1013.2 hPa', 'es')).toBe('12,3 °C · 1013,2 hPa');
    expect(localizeDecimal('Sem. 1. Más', 'es')).toBe('Sem. 1. Más');
  });
  it('leaves English untouched', () => {
    expect(localizeDecimal('+1.2°', 'en')).toBe('+1.2°');
  });
});
