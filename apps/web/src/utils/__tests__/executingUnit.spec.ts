import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_EXECUTING_CNES,
  DEFAULT_EXECUTING_UNIT,
  getActiveExecutingCnes,
  getStoredExecutingUnit,
  setStoredExecutingUnit,
  resolveExecutingUnit,
} from '../executingUnit';

describe('executingUnit', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('getActiveExecutingCnes', () => {
    it('returns active health center cnes or default', () => {
      expect(getActiveExecutingCnes({ cnes: '1234567' })).toBe('1234567');
      expect(getActiveExecutingCnes({ cnes: null })).toBe(DEFAULT_EXECUTING_CNES);
      expect(getActiveExecutingCnes(null)).toBe(DEFAULT_EXECUTING_CNES);
      expect(getActiveExecutingCnes()).toBe(DEFAULT_EXECUTING_CNES);
    });
  });

  describe('getStoredExecutingUnit & setStoredExecutingUnit', () => {
    it('returns default unit when localStorage is empty or malformed', () => {
      expect(getStoredExecutingUnit()).toEqual(DEFAULT_EXECUTING_UNIT);

      localStorage.setItem('sinpep_executing_unit', '{invalid json');
      expect(getStoredExecutingUnit()).toEqual(DEFAULT_EXECUTING_UNIT);

      localStorage.setItem('sinpep_executing_unit', JSON.stringify({}));
      expect(getStoredExecutingUnit()).toEqual(DEFAULT_EXECUTING_UNIT);
    });

    it('stores partial or full unit merging with current values', () => {
      setStoredExecutingUnit({ name: 'UBS Centro' });
      expect(getStoredExecutingUnit()).toEqual({
        name: 'UBS Centro',
        cnes: DEFAULT_EXECUTING_CNES,
      });

      setStoredExecutingUnit({ cnes: '7654321' });
      expect(getStoredExecutingUnit()).toEqual({
        name: 'UBS Centro',
        cnes: '7654321',
      });

      // Ignores null/empty updates
      setStoredExecutingUnit(null);
      setStoredExecutingUnit({});
      expect(getStoredExecutingUnit()).toEqual({
        name: 'UBS Centro',
        cnes: '7654321',
      });
    });

    it('ignores localStorage setItem errors gracefully', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceeded');
      });
      expect(() => setStoredExecutingUnit({ name: 'Unidade X', cnes: '111' })).not.toThrow();
    });
  });

  describe('resolveExecutingUnit', () => {
    it('resolves e-SUS, prontuário, nested executingUnit, and direct fields in priority order', () => {
      expect(
        resolveExecutingUnit([
          null,
          undefined,
          {},
          { noEstabelecimentoExecutante: 'Hospital A', coCnesEstabelecimentoExecutante: '100' },
          { name: 'Fallback B', cnes: '200' },
        ]),
      ).toEqual({ name: 'Hospital A', cnes: '100' });

      expect(
        resolveExecutingUnit([{ executingUnitName: 'Prontuario U', executingUnitCnes: '300' }]),
      ).toEqual({ name: 'Prontuario U', cnes: '300' });

      expect(
        resolveExecutingUnit([{ executingUnit: { name: 'Nested U', cnes: '400' } }]),
      ).toEqual({ name: 'Nested U', cnes: '400' });

      expect(resolveExecutingUnit([{ name: 'Only Name' }])).toEqual({
        name: 'Only Name',
        cnes: '',
      });

      expect(resolveExecutingUnit([{ cnes: '999' }])).toEqual({
        name: '',
        cnes: '999',
      });
    });

    it('falls back to stored executing unit when sources yield nothing', () => {
      setStoredExecutingUnit({ name: 'Armazenada', cnes: '555' });
      expect(resolveExecutingUnit()).toEqual({ name: 'Armazenada', cnes: '555' });
      expect(resolveExecutingUnit([null, {}])).toEqual({ name: 'Armazenada', cnes: '555' });
    });
  });
});
