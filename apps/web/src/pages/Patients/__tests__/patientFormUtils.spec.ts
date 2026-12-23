import { describe, expect, it } from 'vitest';
import {
  buildAddressString,
  extractDateInputValue,
  normalizePatientGender,
  parseAddressString,
} from '../patientFormUtils';

describe('patientFormUtils (e-SUS compatibility & canonical parsing)', () => {
  it('parses canonical address format produced by buildAddressString', () => {
    const built = buildAddressString({
      street: 'PROJETADA',
      number: 'S/N',
      complement: 'CASA A',
      neighborhood: 'BELARMINO LUCIO',
      city: 'SÃO BENTO',
      state: 'PB',
      zipCode: '58865-000',
    });

    expect(built).toBe('PROJETADA, S/N (CASA A) - BELARMINO LUCIO - SÃO BENTO/PB - CEP: 58865-000');

    expect(parseAddressString(built)).toEqual({
      zipCode: '58865-000',
      street: 'PROJETADA',
      number: 'S/N',
      complement: 'CASA A',
      neighborhood: 'BELARMINO LUCIO',
      city: 'SÃO BENTO',
      state: 'PB',
      ibgeCode: '',
    });
  });

  it('parses legacy comma-separated e-SUS address cleanly into all form fields', () => {
    const parsed = parseAddressString(
      'PROJETADA, nº S/N, BELARMINO LUCIO, SÃO BENTO, CEP 58865000',
    );

    expect(parsed).toEqual({
      zipCode: '58865-000',
      street: 'PROJETADA',
      number: 'S/N',
      complement: '',
      neighborhood: 'BELARMINO LUCIO',
      city: 'SÃO BENTO',
      state: 'PB',
      ibgeCode: '',
    });
  });

  it('extracts YYYY-MM-DD from both ISO (T) and Postgres (space) timestamp strings', () => {
    expect(extractDateInputValue('1985-03-15T00:00:00.000Z')).toBe('1985-03-15');
    expect(extractDateInputValue('1985-03-15 00:00:00')).toBe('1985-03-15');
    expect(extractDateInputValue('15/03/1985')).toBe('1985-03-15');
    expect(extractDateInputValue(null)).toBe('');
  });

  it('normalizes legacy gender values (M/F/Masculino/Feminino) to select options', () => {
    expect(normalizePatientGender('M')).toBe('MASCULINO');
    expect(normalizePatientGender('Masculino')).toBe('MASCULINO');
    expect(normalizePatientGender('F')).toBe('FEMININO');
    expect(normalizePatientGender('Feminino')).toBe('FEMININO');
    expect(normalizePatientGender('Outro')).toBe('OUTRO');
    expect(normalizePatientGender('')).toBe('');
  });
});
