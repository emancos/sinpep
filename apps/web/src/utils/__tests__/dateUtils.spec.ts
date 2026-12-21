import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { formatPendingTime } from '../dateUtils';

describe('dateUtils - formatPendingTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0)); // 2026-06-15 12:00
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles less than 1 day in both full and short formats', () => {
    const today = new Date(2026, 5, 15, 8, 0, 0);
    expect(formatPendingTime(today)).toBe('Menos de 1 dia');
    expect(formatPendingTime(today, true)).toBe('<1d');
  });

  it('handles days only (singular and plural) in full and short formats', () => {
    const oneDayAgo = new Date(2026, 5, 14, 10, 0, 0);
    expect(formatPendingTime(oneDayAgo)).toBe('1 dia');
    expect(formatPendingTime(oneDayAgo, true)).toBe('1d');

    const fiveDaysAgo = '2026-06-10T10:00:00';
    expect(formatPendingTime(fiveDaysAgo)).toBe('5 dias');
    expect(formatPendingTime(fiveDaysAgo, true)).toBe('5d');
  });

  it('handles months and days (singular and plural)', () => {
    const oneMonthTwoDays = new Date(2026, 4, 13, 10, 0, 0);
    expect(formatPendingTime(oneMonthTwoDays)).toBe('1 mês, 2 dias');
    expect(formatPendingTime(oneMonthTwoDays, true)).toBe('1m 2d');

    const threeMonthsZeroDays = new Date(2026, 2, 15, 10, 0, 0);
    expect(formatPendingTime(threeMonthsZeroDays)).toBe('3 mêses');
    expect(formatPendingTime(threeMonthsZeroDays, true)).toBe('3m 0d');
  });

  it('handles years, months, and days (singular and plural)', () => {
    const oneYear = new Date(2025, 5, 15, 10, 0, 0);
    expect(formatPendingTime(oneYear)).toBe('1 ano');
    expect(formatPendingTime(oneYear, true)).toBe('1a 0m');

    const twoYearsThreeMonthsFourDays = new Date(2024, 2, 11, 10, 0, 0);
    expect(formatPendingTime(twoYearsThreeMonthsFourDays)).toBe('2 anos, 3 mêses, 4 dias');
    expect(formatPendingTime(twoYearsThreeMonthsFourDays, true)).toBe('2a 3m');
  });
});
