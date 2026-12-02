import React from 'react';
import { Clock, AlertTriangle } from 'lucide-react';

interface RegulationSlaBadgeProps {
  createdAt?: string | null;
  priority?: string | null;
  status?: string | null;
}

export interface SlaInfo {
  level: 'OK' | 'WARNING' | 'CRITICAL';
  label: string;
  elapsedHours: number;
}

/**
 * Calcula o status de SLA (tempo de espera) de uma solicitação pendente.
 * - URGENCIA: Alerta > 24h, Crítico > 48h
 * - PRIORITARIO: Alerta > 4 dias, Crítico > 7 dias
 * - ELETIVO: Alerta > 30 dias, Crítico > 60 dias
 */
export function calculateRegulationSla(
  createdAt?: string | null,
  priority?: string | null,
  status?: string | null,
  nowMs: number = Date.now(),
): SlaInfo | null {
  if (!createdAt) return null;
  if (status && status !== 'PENDENTE_REGULACAO' && status !== 'PENDENTE_AGENDAMENTO') {
    return null;
  }

  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return null;

  const elapsedHours = Math.max(0, Math.floor((nowMs - createdMs) / (1000 * 60 * 60)));
  const elapsedDays = Math.floor(elapsedHours / 24);
  const timeText = elapsedDays >= 1 ? `${elapsedDays}d` : `${elapsedHours}h`;

  const p = (priority || 'ELETIVO').toUpperCase();
  if (p === 'URGENCIA') {
    if (elapsedHours >= 48) return { level: 'CRITICAL', label: `SLA +${timeText}`, elapsedHours };
    if (elapsedHours >= 24) return { level: 'WARNING', label: `SLA ${timeText}`, elapsedHours };
    return { level: 'OK', label: `${timeText}`, elapsedHours };
  }

  if (p === 'PRIORITARIO') {
    if (elapsedDays >= 7) return { level: 'CRITICAL', label: `SLA +${timeText}`, elapsedHours };
    if (elapsedDays >= 4) return { level: 'WARNING', label: `SLA ${timeText}`, elapsedHours };
    return { level: 'OK', label: `${timeText}`, elapsedHours };
  }

  // ELETIVO
  if (elapsedDays >= 60) return { level: 'CRITICAL', label: `SLA +${timeText}`, elapsedHours };
  if (elapsedDays >= 30) return { level: 'WARNING', label: `SLA ${timeText}`, elapsedHours };
  return null;
}

export const RegulationSlaBadge: React.FC<RegulationSlaBadgeProps> = ({
  createdAt,
  priority,
  status,
}) => {
  const sla = calculateRegulationSla(createdAt, priority, status);
  if (!sla || sla.level === 'OK') return null;

  if (sla.level === 'CRITICAL') {
    return (
      <span
        title="Prazo alvo de SLA excedido para esta prioridade"
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-red-100 text-red-700 border border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800 animate-pulse"
      >
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>{sla.label}</span>
      </span>
    );
  }

  return (
    <span
      title="Solicitação próxima do limite de SLA"
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
    >
      <Clock className="w-3 h-3 shrink-0" />
      <span>{sla.label}</span>
    </span>
  );
};
