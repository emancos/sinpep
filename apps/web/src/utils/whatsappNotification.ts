import type { RegulationRequest } from '../services/regulation';
import { formatDateBR } from './brazilianFormatters';

/**
 * Remove tags HTML simples das instruções de preparo para envio em texto puro no WhatsApp.
 */
export function stripHtmlToPlainText(html?: string | null): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Normaliza telefone brasileiro para formato aceito pelo wa.me (DDI 55 + DDD + número).
 */
export function normalizeWhatsAppPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return '';
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export interface WhatsAppPayload {
  url: string;
  message: string;
  hasPhone: boolean;
}

/**
 * Monta link seguro wa.me com comprovante de agendamento/solicitação e instruções de preparo.
 */
export function buildWhatsAppAppointmentUrl(
  request: RegulationRequest,
  municipalityName = 'Secretaria Municipal de Saúde',
): WhatsAppPayload {
  const patientName = request.patient?.name || 'Paciente';
  const procedureName =
    request.procedure?.name ||
    request.specialty?.name ||
    'Atendimento Especializado';
  const scheduledDate = request.scheduledDate ? formatDateBR(request.scheduledDate) : null;
  const scheduledTime = request.scheduledTime || '';
  const executingUnit =
    request.executingHealthCenter?.name ||
    request.requestingHealthCenter?.name ||
    'Unidade de Saúde';

  const rawPrep =
    (request.procedure as any)?.preparationInstructions ||
    (request as any)?.preparationInstructions ||
    '';
  const prepText = stripHtmlToPlainText(rawPrep);

  const lines: string[] = [
    `*${municipalityName} — SINPeP*`,
    '',
    `Olá, *${patientName}*!`,
  ];

  if (request.status === 'AGENDADA' || request.confirmationToken) {
    lines.push('Seu atendimento foi *AGENDADO* pela Central de Regulação:');
  } else {
    lines.push('Segue o resumo da sua solicitação na Central de Regulação:');
  }

  lines.push('');
  lines.push(`📋 *Procedimento:* ${procedureName}`);
  lines.push(`🔖 *Protocolo:* ${request.protocolNumber}`);

  if (request.confirmationToken) {
    lines.push(`🔑 *Chave de Confirmação:* ${request.confirmationToken}`);
  }
  if (scheduledDate) {
    lines.push(`📅 *Data/Hora:* ${scheduledDate}${scheduledTime ? ` às ${scheduledTime}` : ''}`);
  }
  lines.push(`🏥 *Local:* ${executingUnit}`);

  if (prepText) {
    lines.push('');
    lines.push('⚠️ *Instruções de Preparo:*');
    lines.push(prepText);
  }

  lines.push('');
  lines.push('Leve documento com foto, Cartão do SUS (CNS) e esta mensagem no dia do atendimento.');

  const message = lines.join('\n');
  const normalizedPhone = normalizeWhatsAppPhone((request.patient as any)?.phone);
  const encoded = encodeURIComponent(message);
  const url = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  return {
    url,
    message,
    hasPhone: Boolean(normalizedPhone),
  };
}
