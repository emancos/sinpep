import { describe, it, expect } from 'vitest';
import {
  normalizeProcedureText,
  getDoctorAuthorizedProcedureNames,
  getDoctorAuthorizedProceduresCount,
  isProcedureAuthorizedForDoctor,
} from '../doctorProcedures';
import type { Doctor } from '../../hooks/useDoctors';

const makeDoctor = (overrides: Partial<Doctor> = {}): Doctor =>
  ({
    id: 'doc-1',
    name: 'Dr. Teste',
    doctorProcedures: [],
    doctorProcedureGroups: [],
    doctorSpecialties: [],
    ...overrides,
  }) as Doctor;

describe('doctorProcedures', () => {
  describe('normalizeProcedureText', () => {
    it('normalizes accents, case, and whitespace', () => {
      expect(normalizeProcedureText()).toBe('');
      expect(normalizeProcedureText(null)).toBe('');
      expect(normalizeProcedureText('  Cardiologia Pediátrica  ')).toBe('CARDIOLOGIA PEDIATRICA');
      expect(normalizeProcedureText('Ultrassonografia — Abdômen')).toBe('ULTRASSONOGRAFIA — ABDOMEN');
    });
  });

  describe('getDoctorAuthorizedProcedureNames', () => {
    it('returns empty array for null/undefined doctor', () => {
      expect(getDoctorAuthorizedProcedureNames(null)).toEqual([]);
      expect(getDoctorAuthorizedProcedureNames(undefined)).toEqual([]);
    });

    it('collects unique trimmed names from direct procedures and groups', () => {
      const doctor = makeDoctor({
        doctorProcedures: [
          { procedure: { name: '  Eletrocardiograma ' } },
          { procedure: { name: '' } },
          { procedure: undefined },
        ] as any,
        doctorProcedureGroups: [
          {
            procedureGroup: {
              procedures: [
                { name: 'Eletrocardiograma' },
                { name: 'Ecocardiograma' },
                { name: '' },
              ],
            },
          },
          { procedureGroup: undefined },
        ] as any,
      });

      expect(getDoctorAuthorizedProcedureNames(doctor)).toEqual([
        'Eletrocardiograma',
        'Ecocardiograma',
      ]);
    });
  });

  describe('getDoctorAuthorizedProceduresCount', () => {
    it('returns 0 for null doctor', () => {
      expect(getDoctorAuthorizedProceduresCount(null)).toBe(0);
    });

    it('returns procedure count when procedures exist, otherwise falls back to specialties count', () => {
      const withProcs = makeDoctor({
        doctorProcedures: [{ procedure: { name: 'Consulta' } }] as any,
        doctorSpecialties: [{ specialty: { name: 'A' } }, { specialty: { name: 'B' } }] as any,
      });
      expect(getDoctorAuthorizedProceduresCount(withProcs)).toBe(1);

      const onlySpecs = makeDoctor({
        doctorSpecialties: [{ specialty: { name: 'Cardiologia' } }, { specialty: { name: 'Clínica' } }] as any,
      });
      expect(getDoctorAuthorizedProceduresCount(onlySpecs)).toBe(2);
    });
  });

  describe('isProcedureAuthorizedForDoctor', () => {
    it('returns false for missing doctor, empty key, or whitespace key', () => {
      expect(isProcedureAuthorizedForDoctor('Consulta', null)).toBe(false);
      expect(isProcedureAuthorizedForDoctor('', makeDoctor())).toBe(false);
      expect(isProcedureAuthorizedForDoctor('   ', makeDoctor())).toBe(false);
    });

    it('matches direct procedures (exact, substring, reverse substring)', () => {
      const doctor = makeDoctor({
        doctorProcedures: [
          { procedure: undefined },
          { procedure: { name: 'Eletrocardiograma' } },
        ] as any,
      });
      expect(isProcedureAuthorizedForDoctor('eletrocardiograma', doctor)).toBe(true);
      expect(isProcedureAuthorizedForDoctor('Exame de Eletrocardiograma em repouso', doctor)).toBe(true);
      expect(isProcedureAuthorizedForDoctor('Eletro', doctor)).toBe(true);
    });

    it('matches procedures inside procedure groups', () => {
      const doctor = makeDoctor({
        doctorProcedureGroups: [
          {
            procedureGroup: {
              procedures: [{ name: '' }, { name: 'Endoscopia Digestiva' }],
            },
          },
        ] as any,
      });
      expect(isProcedureAuthorizedForDoctor('endoscopia', doctor)).toBe(true);
    });

    it('falls back to specialties stripping MEDICO/MEDICA prefix and matching root (>=4 chars)', () => {
      const doctor = makeDoctor({
        doctorSpecialties: [
          { specialty: undefined },
          { specialty: { name: 'Médico' } },
          { specialty: { name: 'Médico Cardiologista' } },
          { specialty: { name: 'Médica Dermatologista' } },
        ] as any,
      });
      expect(isProcedureAuthorizedForDoctor('Consulta Cardiologia', doctor)).toBe(true);
      expect(isProcedureAuthorizedForDoctor('DERMATOLOGISTA', doctor)).toBe(true);
      expect(isProcedureAuthorizedForDoctor('Consulta em Dermatologia', doctor)).toBe(true);
      expect(isProcedureAuthorizedForDoctor('Oftalmologia', doctor)).toBe(false);
    });
  });
});
