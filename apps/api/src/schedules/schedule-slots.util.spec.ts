import { BadRequestException } from '@nestjs/common';
import {
  DAY_MAP,
  timeToMinutes,
  minutesToTime,
  generateConfirmationToken,
  isProcedureCompatibleWithSpecialty,
  isDoctorInCenter,
  isDoctorAllowedForProcedure,
  validateTurnCapacity,
  generateSlots,
} from './schedule-slots.util';

describe('schedule-slots.util', () => {
  describe('DAY_MAP', () => {
    it('should map all 7 days of the week', () => {
      expect(DAY_MAP[0]).toBe('DOMINGO');
      expect(DAY_MAP[1]).toBe('SEGUNDA');
      expect(DAY_MAP[2]).toBe('TERCA');
      expect(DAY_MAP[3]).toBe('QUARTA');
      expect(DAY_MAP[4]).toBe('QUINTA');
      expect(DAY_MAP[5]).toBe('SEXTA');
      expect(DAY_MAP[6]).toBe('SABADO');
    });
  });

  describe('timeToMinutes and minutesToTime', () => {
    it('should convert HH:mm strings to minutes', () => {
      expect(timeToMinutes('00:00')).toBe(0);
      expect(timeToMinutes('08:30')).toBe(510);
      expect(timeToMinutes('23:59')).toBe(1439);
    });

    it('should convert minutes to zero-padded HH:mm strings and wrap at 24h', () => {
      expect(minutesToTime(0)).toBe('00:00');
      expect(minutesToTime(65)).toBe('01:05');
      expect(minutesToTime(510)).toBe('08:30');
      expect(minutesToTime(1445)).toBe('00:05');
    });
  });

  describe('generateConfirmationToken', () => {
    it('should generate an 8-character token from allowed characters', () => {
      const token = generateConfirmationToken();
      expect(token).toHaveLength(8);
      expect(token).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    });
  });

  describe('isProcedureCompatibleWithSpecialty', () => {
    it('should match using direct CBO map', () => {
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA EM CARDIOLOGIA', 'Médico cardiologista', '225120'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA VASCULAR', 'Angiologia', '225203'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA EM DERMATOLOGIA', 'Médico dermatologista', '225135'),
      ).toBe(true);
    });

    it('should fall back to root extraction when CBO map does not match', () => {
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA EM NEFROLOGIA', 'Médico nefrologista', '999999'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('ATENDIMENTO PSICOLOGICO', 'Psicólogo clínico'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('FONOAUDIOLOGIA INFANTIL', 'Fonoaudióloga'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA PEDIATRIA', 'Atendimento Pediátrico'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA PSIQUIATRIA', 'Saúde Psiquiátrica'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('SESSAO DE FISIOTERAPIA MOTORA', 'Fisioterapia'),
      ).toBe(true);
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA EM NUTRIÇÃO', 'Nutrição'),
      ).toBe(true);
    });

    it('should return false when procedure and specialty are incompatible', () => {
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA EM DERMATOLOGIA', 'Médico cardiologista', '225120'),
      ).toBe(false);
      expect(
        isProcedureCompatibleWithSpecialty('CONSULTA EM OFTALMOLOGIA', 'Médico de em'),
      ).toBe(false);
    });
  });

  describe('isDoctorInCenter', () => {
    it('should return false for missing doctor or centerId', () => {
      expect(isDoctorInCenter(null, 'hc-1')).toBe(false);
      expect(isDoctorInCenter({ user: { healthCenterId: 'hc-1' } }, '')).toBe(false);
    });

    it('should return true when doctor primary healthCenterId matches', () => {
      expect(isDoctorInCenter({ user: { healthCenterId: 'hc-1', userHealthCenters: [] } }, 'hc-1')).toBe(true);
    });

    it('should return true when doctor userHealthCenters contains centerId', () => {
      const doctor = {
        user: {
          healthCenterId: 'hc-other',
          userHealthCenters: [{ healthCenterId: 'hc-2' }],
        },
      };
      expect(isDoctorInCenter(doctor, 'hc-2')).toBe(true);
    });

    it('should return false when doctor is not linked to the center', () => {
      const doctor = {
        user: {
          healthCenterId: 'hc-other',
          userHealthCenters: [{ healthCenterId: 'hc-3' }],
        },
      };
      expect(isDoctorInCenter(doctor, 'hc-1')).toBe(false);
    });
  });

  describe('isDoctorAllowedForProcedure', () => {
    it('should return false if doctor or procedure is missing', () => {
      expect(isDoctorAllowedForProcedure(null, { id: 'p1', name: 'X' }, 'CONSULTA')).toBe(false);
      expect(isDoctorAllowedForProcedure({}, null as any, 'CONSULTA')).toBe(false);
    });

    it('should return true for explicit doctorProcedures link', () => {
      const doctor = { doctorProcedures: [{ procedureId: 'p1' }] };
      expect(isDoctorAllowedForProcedure(doctor, { id: 'p1', name: 'Qualquer' }, 'EXAME')).toBe(true);
    });

    it('should return true for explicit doctorProcedureGroups link', () => {
      const doctor = { doctorProcedureGroups: [{ procedureGroupId: 'g1' }] };
      expect(
        isDoctorAllowedForProcedure(doctor, { id: 'p1', name: 'USG', procedureGroupId: 'g1' }, 'EXAME'),
      ).toBe(true);
    });

    it('should check specialty compatibility for CONSULTA', () => {
      const doctor = {
        doctorProcedures: [],
        doctorSpecialties: [{ specialty: { name: 'Médico cardiologista', cbo: '225120' } }],
      };
      expect(isDoctorAllowedForProcedure(doctor, { id: 'p1', name: 'CONSULTA EM CARDIOLOGIA' }, 'CONSULTA')).toBe(true);
      expect(isDoctorAllowedForProcedure(doctor, { id: 'p2', name: 'CONSULTA EM DERMATOLOGIA' }, 'CONSULTA')).toBe(false);
      expect(isDoctorAllowedForProcedure({}, { id: 'p1', name: 'CONSULTA EM CARDIOLOGIA' }, 'CONSULTA')).toBe(false);
    });

    it('should restrict EXAME/PROCEDIMENTO when doctor has explicit doctorProcedures that do not include it', () => {
      const doctor = {
        doctorProcedures: [{ procedureId: 'p-other' }],
        doctorSpecialties: [{ specialty: { name: 'Radiologista', cbo: '225320' } }],
      };
      expect(isDoctorAllowedForProcedure(doctor, { id: 'p1', name: 'RAIO-X' }, 'EXAME')).toBe(false);
    });

    it('should fall back to specialty compatibility for EXAME/PROCEDIMENTO when doctorProcedures is empty', () => {
      const doctorWithSpec = {
        doctorProcedures: [],
        doctorSpecialties: [{ specialty: { name: 'Médico cardiologista', cbo: '225120' } }],
      };
      expect(isDoctorAllowedForProcedure(doctorWithSpec, { id: 'p1', name: 'ECOCARDIOGRAMA' }, 'EXAME')).toBe(true);
      expect(isDoctorAllowedForProcedure(doctorWithSpec, { id: 'p2', name: 'ULTRASSONOGRAFIA' }, 'EXAME')).toBe(false);

      const doctorNoSpec = { doctorProcedures: [], doctorSpecialties: [] };
      expect(isDoctorAllowedForProcedure(doctorNoSpec, { id: 'p2', name: 'ULTRASSONOGRAFIA' }, 'PROCEDIMENTO')).toBe(true);
    });
  });

  describe('validateTurnCapacity', () => {
    it('should throw when endTime is not after startTime', () => {
      expect(() => validateTurnCapacity('12:00', '12:00', 1, 15, 0, 0, 0, 0)).toThrow(BadRequestException);
      expect(() => validateTurnCapacity('13:00', '12:00', 1, 15, 0, 0, 0, 0)).toThrow(
        'O horário final deve ser posterior ao horário inicial.',
      );
    });

    it('should throw when configured minutes exceed turn duration (hours + mins, exact hours, and mins only)', () => {
      // 1h 30min (90 min) > 1h (60 min)
      expect(() => validateTurnCapacity('08:00', '09:00', 3, 30, 0, 0, 0, 0)).toThrow(
        /1h 30min - 90 min.*1h - 60 min/,
      );

      // 45min > 30min (both < 1h)
      expect(() => validateTurnCapacity('08:00', '08:30', 1, 20, 1, 15, 1, 10)).toThrow(
        /45min - 45 min.*30min - 30 min/,
      );
    });

    it('should pass when configured minutes fit within turn duration', () => {
      expect(() => validateTurnCapacity('08:00', '12:00', 4, 20, 4, 15, 2, 15)).not.toThrow();
      expect(() => validateTurnCapacity('08:00', '09:00', 0, 0, 0, 0, 0, 0)).not.toThrow();
    });
  });

  describe('generateSlots', () => {
    it('should generate sequential slots with autoSlotSplit=true and skip blockedDates and non-matching days', () => {
      // 2026-12-07 is SEGUNDA, 2026-12-08 is TERCA, 2026-12-09 is QUARTA, 2026-12-14 is SEGUNDA
      const slots = generateSlots(
        'sch-1',
        '2026-12-07',
        '2026-12-14',
        '08:00',
        '12:00',
        ['SEGUNDA', 'QUARTA'],
        2,
        20,
        1,
        10,
        1,
        15,
        true,
        ['2026-12-09'],
      );

      // Matching non-blocked dates: 2026-12-07 and 2026-12-14 -> 2 days * 4 slots = 8 slots
      expect(slots).toHaveLength(8);
      const day1 = slots.filter((s) => s.date === '2026-12-07');
      expect(day1.map((s) => [s.slotType, s.time, s.status])).toEqual([
        ['PRIMEIRA_VEZ', '08:00', 'DISPONIVEL'],
        ['PRIMEIRA_VEZ', '08:20', 'DISPONIVEL'],
        ['RETORNO', '08:40', 'DISPONIVEL'],
        ['RESERVA_REGULADOR', '08:50', 'DISPONIVEL'],
      ]);
      expect(slots.some((s) => s.date === '2026-12-09')).toBe(false);
    });

    it('should use default fallback durations when autoSlotSplit=true and minutes are 0', () => {
      const slots = generateSlots(
        'sch-2',
        '2026-12-07',
        '2026-12-07',
        '08:00',
        '12:00',
        ['SEGUNDA'],
        1,
        0,
        1,
        0,
        1,
        0,
        true,
      );

      expect(slots.map((s) => s.time)).toEqual(['08:00', '08:15', '08:25']);
    });

    it('should assign startTimeStr to all slots when autoSlotSplit=false', () => {
      const slots = generateSlots(
        'sch-3',
        '2026-12-07',
        '2026-12-07',
        '09:00',
        '12:00',
        ['SEGUNDA'],
        2,
        20,
        1,
        15,
        1,
        10,
        false,
      );

      expect(slots).toHaveLength(4);
      expect(slots.every((s) => s.time === '09:00')).toBe(true);
    });
  });
});
