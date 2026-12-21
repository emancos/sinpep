import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  formatDateBR,
  formatDateTimeBR,
  formatCPF,
  formatCNS,
  formatBirthDate,
  formatGender,
  formatBirthDateAndGender,
  calculateAge,
} from '../brazilianFormatters';

describe('brazilianFormatters', () => {
  describe('formatDateBR', () => {
    it('returns em-dash for empty/null/undefined/whitespace/invalid non-date values', () => {
      expect(formatDateBR()).toBe('—');
      expect(formatDateBR(null)).toBe('—');
      expect(formatDateBR('')).toBe('—');
      expect(formatDateBR('   ')).toBe('—');
      expect(formatDateBR(new Date('invalid'))).toBe('—');
    });

    it('preserves already formatted DD/MM/YYYY strings', () => {
      expect(formatDateBR('15/08/2025')).toBe('15/08/2025');
      expect(formatDateBR(' 01/01/2000 ')).toBe('01/01/2000');
    });

    it('formats YYYY-MM-DD without timezone drift', () => {
      expect(formatDateBR('2025-08-15')).toBe('15/08/2025');
      expect(formatDateBR('1990-01-05')).toBe('05/01/1990');
    });

    it('formats ISO datetime strings and Date instances', () => {
      const localDate = new Date(2025, 2, 7, 14, 30);
      expect(formatDateBR(localDate)).toBe('07/03/2025');
      expect(formatDateBR('2025-03-07T14:30:00')).toBe('07/03/2025');
    });

    it('returns trimmed string if unparseable string is passed', () => {
      expect(formatDateBR('  data-invalida  ')).toBe('data-invalida');
    });
  });

  describe('formatDateTimeBR', () => {
    it('returns em-dash for empty/null/invalid Date', () => {
      expect(formatDateTimeBR()).toBe('—');
      expect(formatDateTimeBR(null)).toBe('—');
      expect(formatDateTimeBR(new Date('invalid'))).toBe('—');
    });

    it('returns original string if invalid date string is passed', () => {
      expect(formatDateTimeBR('not-a-date')).toBe('not-a-date');
    });

    it('formats Date and ISO datetime strings with and without "às"', () => {
      const d = new Date(2025, 5, 9, 8, 5);
      expect(formatDateTimeBR(d)).toBe('09/06/2025 às 08:05');
      expect(formatDateTimeBR(d, false)).toBe('09/06/2025 08:05');
      expect(formatDateTimeBR('2025-06-09T08:05:00')).toBe('09/06/2025 às 08:05');
      expect(formatDateTimeBR('2025-06-09T08:05:00', false)).toBe('09/06/2025 08:05');
    });
  });

  describe('formatCPF', () => {
    it('returns "Não informado" for empty, SUS/TEMP placeholders, or wrong length', () => {
      expect(formatCPF()).toBe('Não informado');
      expect(formatCPF(null)).toBe('Não informado');
      expect(formatCPF('SUS12345678901')).toBe('Não informado');
      expect(formatCPF('temp99999999999')).toBe('Não informado');
      expect(formatCPF('12345')).toBe('Não informado');
    });

    it('formats 11-digit CPFs with mask', () => {
      expect(formatCPF('12345678901')).toBe('123.456.789-01');
      expect(formatCPF('123.456.789-01')).toBe('123.456.789-01');
    });
  });

  describe('formatCNS', () => {
    it('returns "Não informado" for empty values', () => {
      expect(formatCNS()).toBe('Não informado');
      expect(formatCNS(null)).toBe('Não informado');
    });

    it('returns original string when fewer than 15 digits', () => {
      expect(formatCNS('1234567')).toBe('1234567');
    });

    it('formats 15-digit CNS with spaces', () => {
      expect(formatCNS('700001234567890')).toBe('700 0012 3456 7890');
      expect(formatCNS('700-0012-3456-7890999')).toBe('700 0012 3456 7890');
    });
  });

  describe('formatBirthDate', () => {
    it('returns "Não informado" when empty or whitespace', () => {
      expect(formatBirthDate()).toBe('Não informado');
      expect(formatBirthDate(null)).toBe('Não informado');
      expect(formatBirthDate('   ')).toBe('Não informado');
    });

    it('delegates to formatDateBR for valid dates', () => {
      expect(formatBirthDate('1995-11-20')).toBe('20/11/1995');
    });
  });

  describe('formatGender', () => {
    it('formats M/MASCULINO, F/FEMININO, empty, and unknown values', () => {
      expect(formatGender()).toBe('Não informado');
      expect(formatGender(null)).toBe('Não informado');
      expect(formatGender('m')).toBe('Masculino');
      expect(formatGender(' MASCULINO ')).toBe('Masculino');
      expect(formatGender('f')).toBe('Feminino');
      expect(formatGender('Feminino')).toBe('Feminino');
      expect(formatGender('Outro')).toBe('Outro');
    });
  });

  describe('formatBirthDateAndGender', () => {
    it('combines birthDate and gender across all presence combinations', () => {
      expect(formatBirthDateAndGender(null, null)).toBe('Não informado');
      expect(formatBirthDateAndGender('1990-05-10', 'F')).toBe('10/05/1990 (Feminino)');
      expect(formatBirthDateAndGender('1990-05-10', null)).toBe('10/05/1990');
      expect(formatBirthDateAndGender(null, 'M')).toBe('Masculino');
    });
  });

  describe('calculateAge', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0)); // 2026-06-15
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('returns empty string for empty or invalid birthDate', () => {
      expect(calculateAge()).toBe('');
      expect(calculateAge(null)).toBe('');
      expect(calculateAge('invalid-date')).toBe('');
    });

    it('calculates age before and after birthday in current year', () => {
      expect(calculateAge('2000-06-14')).toBe('26 anos');
      expect(calculateAge('2000-06-15')).toBe('26 anos');
      expect(calculateAge('2000-06-16')).toBe('25 anos');
      expect(calculateAge('2000-12-01')).toBe('25 anos');
      expect(calculateAge('2000-01-10T00:00:00')).toBe('26 anos');
    });
  });
});
