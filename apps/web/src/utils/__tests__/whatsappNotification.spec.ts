import { describe, it, expect } from 'vitest';
import {
  stripHtmlToPlainText,
  normalizeWhatsAppPhone,
  buildWhatsAppAppointmentUrl,
} from '../whatsappNotification';
import type { RegulationRequest } from '../../services/regulation';

describe('whatsappNotification', () => {
  describe('stripHtmlToPlainText', () => {
    it('returns empty string for null/undefined/empty', () => {
      expect(stripHtmlToPlainText()).toBe('');
      expect(stripHtmlToPlainText(null)).toBe('');
      expect(stripHtmlToPlainText('')).toBe('');
    });

    it('converts lists, breaks, paragraphs, and HTML entities to clean plain text', () => {
      const html =
        '<p>Jejum&nbsp;de 8h<br/>&amp; água</p><ul><li>Trazer &lt;RG&gt;</li><li>Cartão SUS</li></ul><p></p><p></p>';
      expect(stripHtmlToPlainText(html)).toBe('Jejum de 8h\n& água\n• Trazer <RG>\n• Cartão SUS');
    });
  });

  describe('normalizeWhatsAppPhone', () => {
    it('returns empty string for empty or too-short numbers', () => {
      expect(normalizeWhatsAppPhone()).toBe('');
      expect(normalizeWhatsAppPhone(null)).toBe('');
      expect(normalizeWhatsAppPhone('123456789')).toBe('');
    });

    it('prepends 55 to 10/11-digit Brazilian numbers and preserves existing 55 prefix', () => {
      expect(normalizeWhatsAppPhone('(83) 99999-1234')).toBe('5583999991234');
      expect(normalizeWhatsAppPhone('(83) 3222-1234')).toBe('558332221234');
      expect(normalizeWhatsAppPhone('+55 (83) 99999-1234')).toBe('5583999991234');
      expect(normalizeWhatsAppPhone('558332221234')).toBe('558332221234');
      expect(normalizeWhatsAppPhone('00112233445566')).toBe('00112233445566');
    });
  });

  describe('buildWhatsAppAppointmentUrl', () => {
    it('builds scheduled appointment message with phone, token, date/time, and preparation instructions', () => {
      const request = {
        protocolNumber: 'REG-2026-001',
        status: 'AGENDADA',
        confirmationToken: 'ABC123',
        scheduledDate: '2026-07-10',
        scheduledTime: '09:30',
        patient: { name: 'Maria Silva', phone: '(83) 98888-7777' },
        procedure: {
          name: 'Ultrassonografia Abdominal',
          preparationInstructions: '<p>Jejum de 8 horas</p>',
        },
        executingHealthCenter: { name: 'Policlínica Municipal' },
      } as unknown as RegulationRequest;

      const result = buildWhatsAppAppointmentUrl(request, 'SMS João Pessoa');

      expect(result.hasPhone).toBe(true);
      expect(result.url.startsWith('https://wa.me/5583988887777?text=')).toBe(true);
      expect(result.message).toContain('*SMS João Pessoa — SINPeP*');
      expect(result.message).toContain('Olá, *Maria Silva*!');
      expect(result.message).toContain('*AGENDADO*');
      expect(result.message).toContain('Ultrassonografia Abdominal');
      expect(result.message).toContain('REG-2026-001');
      expect(result.message).toContain('ABC123');
      expect(result.message).toContain('10/07/2026 às 09:30');
      expect(result.message).toContain('Policlínica Municipal');
      expect(result.message).toContain('Jejum de 8 horas');
    });

    it('builds non-scheduled summary fallback without phone or optional fields', () => {
      const request = {
        protocolNumber: 'REG-2026-002',
        status: 'PENDENTE',
        specialty: { name: 'Cardiologia' },
        requestingHealthCenter: { name: 'UBS Norte' },
        scheduledDate: '2026-08-01',
      } as unknown as RegulationRequest;

      const result = buildWhatsAppAppointmentUrl(request);

      expect(result.hasPhone).toBe(false);
      expect(result.url.startsWith('https://wa.me/?text=')).toBe(true);
      expect(result.message).toContain('Olá, *Paciente*!');
      expect(result.message).toContain('resumo da sua solicitação');
      expect(result.message).toContain('Cardiologia');
      expect(result.message).toContain('01/08/2026');
      expect(result.message).not.toContain(' às ');
      expect(result.message).toContain('UBS Norte');
      expect(result.message).not.toContain('Instruções de Preparo');
    });
  });
});
